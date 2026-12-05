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

/// What a click opens, as the page is told it: `{ workspace, path? }`; none where it says nothing that can be opened.
pub fn opened(said: &Value) -> Option<Value> {
    let workspace = said.get("workspace")?.as_str().filter(|w| !w.is_empty())?;
    let mut out = json!({ "workspace": workspace });
    if let Some(path) = said.get("path").and_then(Value::as_str).filter(|p| !p.is_empty()) {
        out["path"] = json!(path);
    }
    Some(out)
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
/// A notification's words, each kept to a length the centre shows (it cuts them itself; these only bound what is sent).
fn bounded(s: &str, most: usize) -> String {
    s.chars().take(most).collect()
}

/// A click, told: the window shown and in front, and the page told what it opens.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn clicked(app: &tauri::AppHandle, open: Option<Value>) {
    crate::tray::show_window(app);
    if let (Some(open), Some(shell)) = (open, tauri::Manager::try_state::<crate::shell::Shared>(app)) {
        shell.emit(app, "platform", json!({ "service": "notify", "event": "open", "value": open }));
    }
}

#[cfg(target_os = "macos")]
mod mac {
    use super::{bounded, clicked, opened};
    use block2::RcBlock;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyObject, Bool, NSObject, NSObjectProtocol, ProtocolObject};
    use objc2::{define_class, msg_send, AllocAnyThread};
    use objc2_foundation::{NSDictionary, NSError, NSString};
    use objc2_user_notifications::{
        UNAuthorizationOptions, UNMutableNotificationContent, UNNotificationRequest, UNNotificationResponse, UNUserNotificationCenter,
        UNUserNotificationCenterDelegate,
    };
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

    /// Every one of Kuraa's taken away: those shown and those waiting (0402: someone signing out).
    pub fn clear() {
        let center = UNUserNotificationCenter::currentNotificationCenter();
        center.removeAllDeliveredNotifications();
        center.removeAllPendingNotificationRequests();
    }

    /// Whether the person allows them, asked the first time.
    pub fn allow(tx: tokio::sync::oneshot::Sender<bool>) {
        let tx = Mutex::new(Some(tx));
        let allowed = RcBlock::new(move |granted: Bool, _error: *mut NSError| {
            if let Some(tx) = tx.lock().unwrap_or_else(|e| e.into_inner()).take() {
                let _ = tx.send(granted.as_bool());
            }
        });
        UNUserNotificationCenter::currentNotificationCenter().requestAuthorizationWithOptions_completionHandler(UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound, &allowed);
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
            // A tag's takes the last one's place; any other is its own.
            let id = match n["tag"].as_str() {
                Some(tag) => format!("kuraa-tag:{tag}"),
                None => format!("kuraa:{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0)),
            };
            let request = UNNotificationRequest::requestWithIdentifier_content_trigger(&NSString::from_str(&id), &content, None);
            let answer = answer.clone();
            let added = RcBlock::new(move |error: *mut NSError| answer(error.is_null()));
            UNUserNotificationCenter::currentNotificationCenter().addNotificationRequest_withCompletionHandler(&request, Some(&added));
        });
        center.requestAuthorizationWithOptions_completionHandler(UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound, &allowed);
    }
}

#[cfg(target_os = "macos")]
pub use mac::listen;

/// Every one of Kuraa's taken away, those shown and those waiting (0402: someone signing out of the computer, whose
/// they were); nothing where the app shows none.
pub fn clear() {
    #[cfg(target_os = "macos")]
    if offered() {
        mac::clear();
    }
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
    if let Some(w) = tauri::Manager::get_webview_window(app, "main") {
        if w.is_visible().unwrap_or(false) && w.is_focused().unwrap_or(false) {
            return false;
        }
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

    #[test]
    fn opens_only_a_workspace_named() {
        assert_eq!(opened(&json!({ "workspace": "w1", "path": "a/b.md" })), Some(json!({ "workspace": "w1", "path": "a/b.md" })));
        assert_eq!(opened(&json!({ "workspace": "w1", "path": "" })), Some(json!({ "workspace": "w1" })));
        assert_eq!(opened(&json!({ "workspace": "" })), None);
        assert_eq!(opened(&json!({ "path": "a.md" })), None);
        assert_eq!(opened(&Value::Null), None);
    }
}
