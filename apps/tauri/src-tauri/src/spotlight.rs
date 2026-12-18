// The system's search (0391, step 3: the platform's `searchIndex`, the host's side): on a Mac, CoreSpotlight's index
// of the app's own, each document given by the host (its title, a line under it, its words), known by its
// `kuraa://open` link and kept with its workspace (its domain), so that a workspace's are taken out together. A result
// chosen in Spotlight opens the app with an NSUserActivity, which the app's delegate (tao's) passes over unless it is
// the web's: so its two methods for one are replaced here as the app starts, a search result's link followed as
// another app's would be (links.rs), any other passed on to tao's own. Offered only from the app as it is bundled: the
// index is the bundle's. Elsewhere none (Windows' own search finds the files themselves). On a computer several people
// are signed in on at once (0479), each document is its person's: kept in their domain (`<person>.<workspace>`), its
// link saying whose it is, so that one person's are taken out alone.
use serde_json::Value;

/// Whether the app gives the system's search: a Mac's, run from its bundle.
pub fn offered() -> bool {
    #[cfg(target_os = "macos")]
    {
        crate::notifications::offered() && unsafe { objc2_core_spotlight::CSSearchableIndex::isIndexingAvailable() }
    }
    #[cfg(not(target_os = "macos"))]
    false
}

/// Bytes a link's words keep as they are: the rest percent-encoded (`+` too, which a page reads as a space).
fn unreserved(b: u8) -> bool {
    b.is_ascii_alphanumeric() || matches!(b, b'-' | b'.' | b'_' | b'~')
}

fn encoded(s: &str) -> String {
    s.bytes().map(|b| if unreserved(b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}

/// What a document is known by in the index: the link that opens it, and whose it is where it is someone's (0479).
pub fn id(workspace: &str, path: &str, person: Option<&str>) -> String {
    let whose = person.map(|p| format!("&person={}", encoded(p))).unwrap_or_default();
    format!("kuraa://open?workspace={}&path={}{whose}", encoded(workspace), encoded(path))
}

/// The domain a workspace's documents are kept in: their person's within it, where they are someone's (0479), so that
/// all of one person's are taken out by theirs.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn domain(workspace: &str, person: Option<&str>) -> String {
    person.map_or_else(|| workspace.to_string(), |p| format!("{p}.{workspace}"))
}

/// Whose, as the host says it: a word of letters and digits, never empty.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn person_of(v: Option<&Value>) -> Option<&str> {
    v.and_then(Value::as_str).filter(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_alphanumeric()))
}

/// The host's call: `put`, `remove`, `forget`, `clear`; answered once the index has it.
pub async fn call(method: &str, args: Vec<Value>) -> Result<Value, String> {
    if !offered() {
        return Err("The app gives its host no searchIndex.".into());
    }
    #[cfg(target_os = "macos")]
    {
        let (tx, rx) = tokio::sync::oneshot::channel();
        mac::call(method, args, tx)?;
        rx.await.map_err(|_| "The system's search did not answer.".to_string())?.map(|()| Value::Null)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (method, args);
        Err("The app gives its host no searchIndex.".into())
    }
}

#[cfg(target_os = "macos")]
mod mac {
    use super::{domain, id, person_of};
    use block2::RcBlock;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyClass, AnyObject, Bool, Imp, Sel};
    use objc2::{class, msg_send, sel, AllocAnyThread};
    use objc2_core_spotlight::{CSSearchableIndex, CSSearchableItem, CSSearchableItemActionType, CSSearchableItemActivityIdentifier, CSSearchableItemAttributeSet};
    use objc2_foundation::{NSArray, NSError, NSString, NSUserActivity};
    use objc2_uniform_type_identifiers::UTTypeText;
    use serde_json::Value;
    use std::ffi::c_void;
    use std::sync::{Mutex, OnceLock};
    use tauri::AppHandle;

    type Answer = tokio::sync::oneshot::Sender<Result<(), String>>;

    /// A completion handler that answers once: Ok, or the error's words.
    fn answered(tx: Answer) -> RcBlock<dyn Fn(*mut NSError)> {
        let tx = Mutex::new(Some(tx));
        RcBlock::new(move |error: *mut NSError| {
            if let Some(tx) = tx.lock().unwrap_or_else(|e| e.into_inner()).take() {
                let said = unsafe { error.as_ref() }.map(|e| e.localizedDescription().to_string());
                let _ = tx.send(said.map_or(Ok(()), Err));
            }
        })
    }

    fn strings(xs: &[String]) -> Retained<NSArray<NSString>> {
        let xs: Vec<Retained<NSString>> = xs.iter().map(|s| NSString::from_str(s)).collect();
        NSArray::from_retained_slice(&xs)
    }

    /// A document given by the host, as an item of the index: none where it lacks what it is known by.
    fn item(i: &Value) -> Option<Retained<CSSearchableItem>> {
        let (ws, path, title) = (i["workspace"].as_str()?, i["path"].as_str()?, i["title"].as_str()?);
        let person = person_of(i.get("person"));
        let set = unsafe { CSSearchableItemAttributeSet::initWithContentType(CSSearchableItemAttributeSet::alloc(), UTTypeText) };
        let title = NSString::from_str(title);
        unsafe {
            set.setTitle(Some(&title));
            set.setDisplayName(Some(&title));
            if let Some(d) = i["description"].as_str() {
                set.setContentDescription(Some(&NSString::from_str(d)));
            }
            if let Some(t) = i["text"].as_str() {
                set.setTextContent(Some(&NSString::from_str(t)));
            }
        }
        Some(unsafe {
            CSSearchableItem::initWithUniqueIdentifier_domainIdentifier_attributeSet(
                CSSearchableItem::alloc(),
                Some(&NSString::from_str(&id(ws, path, person))),
                Some(&NSString::from_str(&domain(ws, person))),
                &set,
            )
        })
    }

    pub fn call(method: &str, args: Vec<Value>, tx: Answer) -> Result<(), String> {
        let index = unsafe { CSSearchableIndex::defaultSearchableIndex() };
        let first = args.first().cloned().unwrap_or(Value::Null);
        match method {
            "put" => {
                let items: Vec<Retained<CSSearchableItem>> = first.as_array().map(|xs| xs.iter().filter_map(item).collect()).unwrap_or_default();
                unsafe { index.indexSearchableItems_completionHandler(&NSArray::from_retained_slice(&items), Some(&answered(tx))) };
            }
            "remove" => {
                let ws = first.as_str().unwrap_or_default();
                let person = person_of(args.get(2));
                let ids: Vec<String> = args.get(1).and_then(Value::as_array).map(|ps| ps.iter().filter_map(Value::as_str).map(|p| id(ws, p, person)).collect()).unwrap_or_default();
                unsafe { index.deleteSearchableItemsWithIdentifiers_completionHandler(&strings(&ids), Some(&answered(tx))) };
            }
            "forget" => {
                let ws = domain(first.as_str().unwrap_or_default(), person_of(args.get(1)));
                unsafe { index.deleteSearchableItemsWithDomainIdentifiers_completionHandler(&strings(&[ws]), Some(&answered(tx))) };
            }
            // One person's (0479): their domain, and every workspace's within it; else all of Kuraa's.
            "clear" => match person_of(args.first()) {
                Some(p) => unsafe { index.deleteSearchableItemsWithDomainIdentifiers_completionHandler(&strings(&[p.to_string()]), Some(&answered(tx))) },
                None => unsafe { index.deleteAllSearchableItemsWithCompletionHandler(Some(&answered(tx))) },
            },
            _ => return Err(format!("The app gives its host no searchIndex.{method}.")),
        }
        Ok(())
    }

    /// The app, for a result chosen to be followed.
    static APP: OnceLock<AppHandle> = OnceLock::new();
    /// tao's own methods, for what is not a search result's.
    static WILL: OnceLock<usize> = OnceLock::new();
    static CONTINUE: OnceLock<usize> = OnceLock::new();

    type WillFn = unsafe extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject, *mut NSString) -> Bool;
    type ContinueFn = unsafe extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject, *mut NSUserActivity, *mut c_void) -> Bool;

    fn is_result(kind: &NSString) -> bool {
        kind.isEqualToString(unsafe { CSSearchableItemActionType })
    }

    /// `application:willContinueUserActivityWithType:`: a search result's, taken; else as tao says.
    unsafe extern "C-unwind" fn will_continue(this: *mut AnyObject, sel: Sel, app: *mut AnyObject, kind: *mut NSString) -> Bool {
        if unsafe { kind.as_ref() }.is_some_and(is_result) {
            return Bool::YES;
        }
        match WILL.get() {
            Some(&f) => unsafe { std::mem::transmute::<usize, WillFn>(f)(this, sel, app, kind) },
            None => Bool::NO,
        }
    }

    /// `application:continueUserActivity:restorationHandler:`: a search result's link followed; else as tao does.
    unsafe extern "C-unwind" fn continue_activity(this: *mut AnyObject, sel: Sel, app: *mut AnyObject, activity: *mut NSUserActivity, handler: *mut c_void) -> Bool {
        if let Some(a) = unsafe { activity.as_ref() } {
            if is_result(&a.activityType()) {
                let link = a
                    .userInfo()
                    .and_then(|info| info.objectForKey(unsafe { CSSearchableItemActivityIdentifier } as &AnyObject))
                    .and_then(|o| o.downcast::<NSString>().ok())
                    .map(|s| s.to_string());
                if let (Some(link), Some(app)) = (link, APP.get()) {
                    crate::links::arrived(app, vec![link]);
                }
                return Bool::YES;
            }
        }
        match CONTINUE.get() {
            Some(&f) => unsafe { std::mem::transmute::<usize, ContinueFn>(f)(this, sel, app, activity, handler) },
            None => Bool::NO,
        }
    }

    /// A method of the delegate's class replaced, the one it had kept.
    unsafe fn replace(cls: &AnyClass, sel: Sel, with: Imp, kept: &OnceLock<usize>) {
        let method = unsafe { objc2::ffi::class_getInstanceMethod(cls, sel) };
        if method.is_null() {
            return;
        }
        let types = unsafe { objc2::ffi::method_getTypeEncoding(method) };
        let was = unsafe { objc2::ffi::class_replaceMethod(cls as *const AnyClass as *mut AnyClass, sel, with, types) };
        if let Some(was) = was {
            let _ = kept.set(was as usize);
        }
    }

    /// The app's delegate told of search results, on the main thread as the app starts (its delegate set by then).
    pub fn listen(app: &AppHandle) {
        if !super::offered() || APP.set(app.clone()).is_err() {
            return;
        }
        let ns_app: *mut AnyObject = unsafe { msg_send![class!(NSApplication), sharedApplication] };
        let delegate: *mut AnyObject = unsafe { msg_send![ns_app, delegate] };
        let Some(delegate) = (unsafe { delegate.as_ref() }) else { return };
        let cls = delegate.class();
        unsafe {
            replace(cls, sel!(application:willContinueUserActivityWithType:), std::mem::transmute::<WillFn, Imp>(will_continue), &WILL);
            replace(cls, sel!(application:continueUserActivity:restorationHandler:), std::mem::transmute::<ContinueFn, Imp>(continue_activity), &CONTINUE);
        }
    }
}

#[cfg(target_os = "macos")]
pub use mac::listen;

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
    fn documents_are_known_as_on_the_iphone() {
        let f = apple_ids();
        for c in f["searchId"].as_array().unwrap() {
            assert_eq!(id(c["workspace"].as_str().unwrap(), c["path"].as_str().unwrap(), c["person"].as_str()), c["id"].as_str().unwrap(), "{c}");
        }
        for c in f["searchDomain"].as_array().unwrap() {
            assert_eq!(domain(c["workspace"].as_str().unwrap(), c["person"].as_str()), c["domain"].as_str().unwrap(), "{c}");
        }
        for c in f["personOf"].as_array().unwrap() {
            assert_eq!(person_of(Some(&c["said"])), c["person"].as_str(), "{c}");
        }
    }

    #[test]
    fn a_document_is_known_by_the_link_that_opens_it() {
        assert_eq!(id("w1", "a/b c+d.md", None), "kuraa://open?workspace=w1&path=a%2Fb%20c%2Bd.md");
        assert_eq!(id("w-1", "é.md", None), "kuraa://open?workspace=w-1&path=%C3%A9.md");
        assert_eq!(id("w1", "a.md", Some("0123456789abcdef")), "kuraa://open?workspace=w1&path=a.md&person=0123456789abcdef");
    }

    #[test]
    fn a_persons_documents_are_kept_in_their_domain() {
        assert_eq!(domain("w1", None), "w1");
        assert_eq!(domain("w1", Some("first")), "first.w1");
        assert_eq!(person_of(Some(&serde_json::json!("0123456789abcdef"))), Some("0123456789abcdef"));
        assert_eq!(person_of(Some(&serde_json::json!("a.b"))), None);
        assert_eq!(person_of(Some(&serde_json::json!(""))), None);
        assert_eq!(person_of(None), None);
    }
}
