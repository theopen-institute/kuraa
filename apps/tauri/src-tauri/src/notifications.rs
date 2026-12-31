// The system's notifications (0391, step 1: the platform's `notify`): on a Mac, the Notification Centre's
// (UNUserNotificationCenter), the person asked the first time one would be shown, shown only while Kuraa is not in
// front (the system's own rule: the centre shows none for the app in front, as its delegate asks for none). What a
// click opens goes with the notification (its userInfo), so a click after the app has quit and started again still
// opens it: the window shown and the page told (`notify`'s `open`). Offered only from the app as it is bundled: the
// centre needs the app's bundle, and stops a program run without one. Elsewhere none yet (Windows' toasts, Linux's
// notification daemon: for later, where they can be built and tried); the page's own (`Notification`) stands in where
// its web view has one.
use serde_json::{json, Value};

/// Whether the app shows the system's notifications: a Mac's, run from its bundle (`Kuraa.app/Contents/MacOS/…`).
pub fn offered() -> bool {
    cfg!(target_os = "macos") && std::env::current_exe().map(|p| p.to_string_lossy().contains(".app/Contents/MacOS/")).unwrap_or(false)
}

/// What a click opens, as the page is told it: `{ workspace, path?, person? }` (whose, 0479); none where it says nothing
/// that can be opened.
pub fn opened(said: &Value) -> Option<Value> {
    let workspace = said.get("workspace")?.as_str().filter(|w| !w.is_empty())?;
    let mut out = json!({ "workspace": workspace });
    if let Some(path) = said.get("path").and_then(Value::as_str).filter(|p| !p.is_empty()) {
        out["path"] = json!(path);
    }
    if let Some(person) = crate::spotlight::person_of(said.get("person")) {
        out["person"] = json!(person);
    }
    Some(out)
}

/// What a notification is known by in the centre: a tag's takes the last one's place, any other is its own; each its
/// person's where it is someone's (0479), so that a tag is theirs alone and theirs are taken away alone.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn request_id(tag: Option<&str>, person: Option<&str>, now: u128) -> String {
    let whose = person.map(|p| format!("{p}:")).unwrap_or_default();
    match tag {
        Some(tag) => format!("kuraa-tag:{whose}{tag}"),
        None => format!("kuraa:{whose}{now}"),
    }
}

/// Whether a notification, by what it is known by, is this person's (request_id).
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn persons(id: &str, person: &str) -> bool {
    id.strip_prefix("kuraa-tag:").or_else(|| id.strip_prefix("kuraa:")).is_some_and(|rest| rest.strip_prefix(person).is_some_and(|r| r.starts_with(':')))
}

/// Whose the notifications a page shows, or asks to be taken away, are: its own person's (`page`), said or not, as the
/// host gives each its hub's person's; refused where it says someone else's. What it says, on a device that keeps one
/// person alone (no `page`).
pub fn of_page(page: Option<&str>, said: Option<&str>) -> Result<Option<String>, ()> {
    match (page, said) {
        (Some(page), Some(said)) if page != said => Err(()),
        _ => Ok(page.or(said).map(String::from)),
    }
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
/// A notification's words, each kept to a length the centre shows (it cuts them itself; these only bound what is sent).
fn bounded(s: &str, most: usize) -> String {
    s.chars().take(most).collect()
}

/// A click, told: the window shown and in front, and the page told what it opens.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn clicked(app: &tauri::AppHandle, open: Option<Value>) {
    // Someone's signed in beside the window's person (0479): their window, told.
    if let Some(label) = open.as_ref().and_then(|o| o.get("person")).and_then(Value::as_str).and_then(crate::people::for_tag) {
        crate::people::show_label(app, &label);
        if let Some(open) = open {
            crate::people::emit_to(app, &label, "platform", json!({ "service": "notify", "event": "open", "value": open }));
        }
        return;
    }
    crate::tray::show_window(app);
    if let (Some(open), Some(shell)) = (open, tauri::Manager::try_state::<crate::shell::Shared>(app)) {
        shell.emit(app, "platform", json!({ "service": "notify", "event": "open", "value": open }));
    }
}

#[cfg(target_os = "macos")]
mod mac {
    use super::{bounded, clicked, opened, persons, request_id};
    use block2::RcBlock;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyObject, Bool, NSObject, NSObjectProtocol, ProtocolObject};
    use objc2::{define_class, msg_send, AllocAnyThread};
    use objc2_foundation::{NSArray, NSDictionary, NSError, NSString};
    use objc2_user_notifications::{
        UNAuthorizationOptions, UNMutableNotificationContent, UNNotification, UNNotificationRequest, UNNotificationResponse, UNUserNotificationCenter,
        UNUserNotificationCenterDelegate,
    };
    use std::ptr::NonNull;
    use serde_json::Value;
    use std::sync::{Mutex, OnceLock};
    use tauri::AppHandle;

    /// The app, for the delegate to show its window and tell its page.
    static APP: OnceLock<AppHandle> = OnceLock::new();
    /// The key in a notification's userInfo for what it opens (its JSON).
    const OPEN: &str = "kuraaOpen";

    define_class!(
        // Told when the person clicks one of Kuraa's notifications (or one of its actions).
        #[unsafe(super(NSObject))]
        #[name = "KuraaNotificationClicks"]
        struct Clicks;

        unsafe impl NSObjectProtocol for Clicks {}

        unsafe impl UNUserNotificationCenterDelegate for Clicks {
            #[unsafe(method(userNotificationCenter:didReceiveNotificationResponse:withCompletionHandler:))]
            fn did_receive(&self, _center: &UNUserNotificationCenter, response: &UNNotificationResponse, done: &block2::DynBlock<dyn Fn()>) {
                let info = response.notification().request().content().userInfo();
                let said = info
                    .objectForKey(&*NSString::from_str(OPEN) as &AnyObject)
                    .and_then(|o| o.downcast::<NSString>().ok())
                    .and_then(|s| serde_json::from_str::<Value>(&s.to_string()).ok());
                if let Some(app) = APP.get() {
                    clicked(app, said.as_ref().and_then(opened));
                }
                done.call(());
            }
        }
    );

    impl Clicks {
        fn new() -> Retained<Self> {
            let this = Self::alloc().set_ivars(());
            unsafe { msg_send![super(this), init] }
        }
    }

    /// The delegate set, before the app has finished starting, so that a click that starts it is told too.
    pub fn listen(app: &AppHandle) {
        if !super::offered() || APP.set(app.clone()).is_err() {
            return;
        }
        let clicks = Clicks::new();
        UNUserNotificationCenter::currentNotificationCenter().setDelegate(Some(ProtocolObject::from_ref(&*clicks)));
        // The centre holds its delegate weakly: kept for as long as the app runs.
        std::mem::forget(clicks);
    }

    /// The one shown with this tag taken away, and one waiting (0651: sync trouble that has ended); a person's (0479).
    pub fn withdraw(tag: &str, person: Option<&str>) {
        let center = UNUserNotificationCenter::currentNotificationCenter();
        let id = NSString::from_str(&request_id(Some(tag), person, 0));
        let ids = NSArray::from_retained_slice(&[id]);
        center.removeDeliveredNotificationsWithIdentifiers(&ids);
        center.removePendingNotificationRequestsWithIdentifiers(&ids);
    }

    /// The number on the app's icon in the Dock (1114 §7): 0, none. Where the system has it (macOS 13), and shown
    /// only where the person allows Kuraa's badge.
    pub fn badge(count: u64) {
        let center = UNUserNotificationCenter::currentNotificationCenter();
        if center.respondsToSelector(objc2::sel!(setBadgeCount:withCompletionHandler:)) {
            center.setBadgeCount_withCompletionHandler(count.min(99_999) as isize, None);
        }
    }

    /// Every one of Kuraa's taken away: those shown and those waiting (0402: someone signing out); `person`, theirs
    /// alone (0479), as the centre lists them.
    pub fn clear(person: Option<String>) {
        let center = UNUserNotificationCenter::currentNotificationCenter();
        let Some(person) = person else {
            center.removeAllDeliveredNotifications();
            center.removeAllPendingNotificationRequests();
            return;
        };
        let ids = |ids: Vec<String>| {
            let ids: Vec<Retained<NSString>> = ids.iter().map(|s| NSString::from_str(s)).collect();
            NSArray::from_retained_slice(&ids)
        };
        let who = person.clone();
        let delivered = RcBlock::new(move |list: NonNull<NSArray<UNNotification>>| {
            let list = unsafe { list.as_ref() };
            let theirs: Vec<String> = list.iter().map(|n| n.request().identifier().to_string()).filter(|id| persons(id, &who)).collect();
            if !theirs.is_empty() {
                UNUserNotificationCenter::currentNotificationCenter().removeDeliveredNotificationsWithIdentifiers(&ids(theirs));
            }
        });
        center.getDeliveredNotificationsWithCompletionHandler(&delivered);
        let pending = RcBlock::new(move |list: NonNull<NSArray<UNNotificationRequest>>| {
            let list = unsafe { list.as_ref() };
            let theirs: Vec<String> = list.iter().map(|r| r.identifier().to_string()).filter(|id| persons(id, &person)).collect();
            if !theirs.is_empty() {
                UNUserNotificationCenter::currentNotificationCenter().removePendingNotificationRequestsWithIdentifiers(&ids(theirs));
            }
        });
        center.getPendingNotificationRequestsWithCompletionHandler(&pending);
    }

    /// Whether the person allows them, asked the first time.
    pub fn allow(tx: tokio::sync::oneshot::Sender<bool>) {
        let tx = Mutex::new(Some(tx));
        let allowed = RcBlock::new(move |granted: Bool, _error: *mut NSError| {
            if let Some(tx) = tx.lock().unwrap_or_else(|e| e.into_inner()).take() {
                let _ = tx.send(granted.as_bool());
            }
        });
        UNUserNotificationCenter::currentNotificationCenter().requestAuthorizationWithOptions_completionHandler(UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound | UNAuthorizationOptions::Badge, &allowed);
    }

    /// Shown, once the person has allowed them (asked the first time): whether it was.
    pub fn show(n: &Value, tx: tokio::sync::oneshot::Sender<bool>) {
        let center = UNUserNotificationCenter::currentNotificationCenter();
        let n = n.clone();
        let tx = Mutex::new(Some(tx));
        let answer = move |shown: bool| {
            if let Some(tx) = tx.lock().unwrap_or_else(|e| e.into_inner()).take() {
                let _ = tx.send(shown);
            }
        };
        let answer = std::sync::Arc::new(answer);
        let allowed = RcBlock::new(move |granted: Bool, _error: *mut NSError| {
            if !granted.as_bool() {
                return answer(false);
            }
            let content = UNMutableNotificationContent::new();
            content.setTitle(&NSString::from_str(&bounded(n["title"].as_str().unwrap_or("Kuraa"), 200)));
            if let Some(body) = n["body"].as_str() {
                content.setBody(&NSString::from_str(&bounded(body, 1000)));
            }
            if let Some(tag) = n["tag"].as_str() {
                content.setThreadIdentifier(&NSString::from_str(tag));
            }
            if let Some(open) = n.get("open").and_then(opened) {
                let info = NSDictionary::from_slices(&[&*NSString::from_str(OPEN)], &[&*NSString::from_str(&open.to_string())]);
                // An NSDictionary of strings is one of objects.
                let info: Retained<NSDictionary> = unsafe { Retained::cast_unchecked(info) };
                unsafe { content.setUserInfo(&info) };
            }
            // A tag's takes the last one's place; any other is its own; each its person's (0479).
            let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
            let id = request_id(n["tag"].as_str(), crate::spotlight::person_of(n.get("person")), now);
            let request = UNNotificationRequest::requestWithIdentifier_content_trigger(&NSString::from_str(&id), &content, None);
            let answer = answer.clone();
            let added = RcBlock::new(move |error: *mut NSError| answer(error.is_null()));
            UNUserNotificationCenter::currentNotificationCenter().addNotificationRequest_withCompletionHandler(&request, Some(&added));
        });
        center.requestAuthorizationWithOptions_completionHandler(UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound | UNAuthorizationOptions::Badge, &allowed);
    }
}

#[cfg(target_os = "macos")]
pub use mac::listen;

/// Every one of Kuraa's taken away, those shown and those waiting (0402: someone signing out of the computer, whose
/// they were); `person`, theirs alone (0479); nothing where the app shows none.
pub fn clear(person: Option<String>) {
    #[cfg(target_os = "macos")]
    if offered() {
        mac::clear(person);
    }
    #[cfg(not(target_os = "macos"))]
    let _ = person;
}

/// The number on the app's icon (1114 §7); nothing where the app shows no notifications.
pub fn badge(count: u64) {
    #[cfg(target_os = "macos")]
    if offered() {
        mac::badge(count);
    }
    #[cfg(not(target_os = "macos"))]
    let _ = count;
}

/// The system's settings of Kuraa's notifications opened (1123): whether they were. By the pane's name from before macOS
/// 13, which the systems since know it by too.
pub fn open_settings(app: &tauri::AppHandle) -> bool {
    if !cfg!(target_os = "macos") || !offered() {
        return false;
    }
    use tauri_plugin_opener::OpenerExt;
    let pane = format!("x-apple.systempreferences:com.apple.preference.notifications?id={}", app.config().identifier);
    match app.opener().open_url(&pane, None::<&str>) {
        Ok(()) => true,
        Err(e) => {
            crate::shell::log(app, format!("[tauri] could not open the system's notification settings: {e}"));
            false
        }
    }
}

/// The one shown with this tag taken away, if it is still there (0651); `person`, theirs (0479); nothing where the app
/// shows none.
pub fn withdraw(tag: &str, person: Option<&str>) {
    #[cfg(target_os = "macos")]
    if offered() && !tag.is_empty() {
        mac::withdraw(tag, person);
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (tag, person);
}

/// Whether the person allows them, asked the first time: false where the app shows none.
pub async fn allow() -> bool {
    if !offered() {
        return false;
    }
    #[cfg(target_os = "macos")]
    {
        let (tx, rx) = tokio::sync::oneshot::channel();
        mac::allow(tx);
        rx.await.unwrap_or(false)
    }
    #[cfg(not(target_os = "macos"))]
    false
}

/// Shown, where the app shows them and Kuraa is not in front: whether it was.
pub async fn show(app: &tauri::AppHandle, n: Value) -> bool {
    if !offered() || n["title"].as_str().is_none_or(str::is_empty) {
        return false;
    }
    // Kuraa in front: the person is looking at it already (the centre would show nothing, and keep nothing).
    // Any of its windows, the main one or a person's (0479).
    if tauri::Manager::webview_windows(app).iter().any(|(l, w)| (l == "main" || crate::people::is_window(l) || crate::own_windows::is_window(l)) && w.is_visible().unwrap_or(false) && w.is_focused().unwrap_or(false)) {
        return false;
    }
    #[cfg(target_os = "macos")]
    {
        let (tx, rx) = tokio::sync::oneshot::channel();
        mac::show(&n, tx);
        rx.await.unwrap_or(false)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = n;
        false
    }
}

#[cfg(not(target_os = "macos"))]
pub fn listen(_app: &tauri::AppHandle) {}

#[cfg(test)]
mod tests {
    use super::*;
    /// The scheme's strings (0613 2G): one fixture, which the host's and the iPhone app's tests read too.
    fn apple_ids() -> serde_json::Value {
        serde_json::from_str(include_str!("../../../../dev/tests/fixtures/platform/apple-ids.json")).unwrap()
    }

    #[test]
    fn notifications_are_known_as_on_the_iphone() {
        let f = apple_ids();
        for c in f["notificationId"].as_array().unwrap() {
            let unique: u128 = c["unique"].as_str().unwrap().parse().unwrap();
            assert_eq!(request_id(c["tag"].as_str(), c["person"].as_str(), unique), c["id"].as_str().unwrap(), "{c}");
        }
        for c in f["notificationIsTheirs"].as_array().unwrap() {
            assert_eq!(persons(c["id"].as_str().unwrap(), c["person"].as_str().unwrap()), c["theirs"].as_bool().unwrap(), "{c}");
        }
        for c in f["pagesPerson"].as_array().unwrap() {
            let person = if c["refused"] == json!(true) { Err(()) } else { Ok(c["person"].as_str().map(String::from)) };
            assert_eq!(of_page(c["page"].as_str(), c["said"].as_str()), person, "{c}");
        }
    }

    #[test]
    fn opens_only_a_workspace_named() {
        assert_eq!(opened(&json!({ "workspace": "w1", "path": "a/b.md" })), Some(json!({ "workspace": "w1", "path": "a/b.md" })));
        assert_eq!(opened(&json!({ "workspace": "w1", "path": "" })), Some(json!({ "workspace": "w1" })));
        assert_eq!(opened(&json!({ "workspace": "" })), None);
        assert_eq!(opened(&json!({ "path": "a.md" })), None);
        assert_eq!(opened(&Value::Null), None);
        assert_eq!(opened(&json!({ "workspace": "w1", "person": "first" })), Some(json!({ "workspace": "w1", "person": "first" })));
        assert_eq!(opened(&json!({ "workspace": "w1", "person": "../x" })), Some(json!({ "workspace": "w1" })));
    }

    #[test]
    fn each_persons_own_are_known_as_theirs() {
        assert_eq!(request_id(Some("sync:w1"), None, 5), "kuraa-tag:sync:w1");
        assert_eq!(request_id(Some("sync:w1"), Some("first"), 5), "kuraa-tag:first:sync:w1");
        assert_eq!(request_id(None, Some("0123456789abcdef"), 5), "kuraa:0123456789abcdef:5");
        assert!(persons("kuraa-tag:first:sync:w1", "first"));
        assert!(persons("kuraa:first:5", "first"));
        assert!(!persons("kuraa-tag:sync:w1", "first"));
        assert!(!persons("kuraa-tag:firstly:x", "first"));
        assert!(!persons("kuraa-tag:0123456789abcdef:sync:w1", "first"));
    }
}
