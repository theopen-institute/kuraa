// Files dragged out of the page into other apps (0469): the Finder, the desktop, a mail being written. The page's drag
// stays the page's (a row moved in the tree, dropped on a pane), and WebKit's: the page says which files it is of
// (`carry`, as it starts) and when it is over (`end`), and once the drag is over another app, or out of every window
// of this one, the files are added to what it carries, as file URLs, beside the page's own data. Not sooner: within
// the page a drag with files in it would be taken for files from the computer (an image dropped in the editor,
// imported again).
//
// WebKit lets another app take a drag that left the page only as a copy (its operations outside the app are Copy
// alone), so a file dragged out is copied there, never moved out of its workspace.
//
// Only files within the workspaces' folders (0613 §4.10): any script in the page may say which files a drag is of, so
// the host is asked for the folders of the workspaces of every hub running here as the drag starts (bridge.rs), and the
// files are given to another app only once it has said they are within them (`allow`).
//
// On a Mac only: WKWebView, the drag's source, is given two methods of NSDraggingSource's at the start (`install`),
// on wry's class for it: where the drag moved (which WKWebView has not), and what it allows (WebKit's, kept and asked
// first). WebKit writes its own data a moment after the drag begins, clearing what was there; the files are written
// again whenever the pasteboard has changed since they were.
use std::sync::Mutex;

/// The files of the drag under way, as the page said, and the drag and pasteboard they were given to.
struct Carried {
    paths: Vec<String>,
    /// The drag they are of (its sequence number), the first one heard of once they were said.
    session: Option<isize>,
    /// The pasteboard's change count once they were written to it.
    written: Option<isize>,
    /// Which drag's files these are, as the page said them: the host's word is taken for them alone.
    id: u64,
    /// The host has said they are within the workspaces' folders: given to another app only then.
    allowed: bool,
}

static CARRIED: Mutex<Option<Carried>> = Mutex::new(None);

fn carried() -> std::sync::MutexGuard<'static, Option<Carried>> {
    CARRIED.lock().unwrap_or_else(|e| e.into_inner())
}

/// The most files one drag carries out: a page saying more is wrong.
const MOST: usize = 10_000;

/// Whether the app takes files dragged out of the page to other apps: a Mac's.
pub fn offered() -> bool {
    cfg!(target_os = "macos")
}

/// The drag under way is of these files: each an absolute path to something there (none, if any is not). Not given to
/// another app until `allow` says they may be: the drag's own number, for that.
pub fn carry(paths: Vec<String>) -> Result<u64, String> {
    static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);
    if paths.is_empty() || paths.len() > MOST || !paths.iter().all(|p| std::path::Path::new(p).is_absolute() && std::path::Path::new(p).exists()) {
        *carried() = None;
        return Err("No such files.".into());
    }
    let id = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    *carried() = Some(Carried { paths, session: None, written: None, id, allowed: false });
    Ok(id)
}

/// The host's word on a drag's files (`within`): given to another app from now on, or never. A drag over meanwhile, or
/// another begun, is not touched.
pub fn allow(id: u64, ok: bool) {
    let mut carried = carried();
    if carried.as_ref().is_some_and(|c| c.id == id) {
        if ok {
            carried.as_mut().unwrap().allowed = true;
        } else {
            *carried = None;
        }
    }
}

/// Whether every file is within one of the folders (not one of them itself), each read as the system has it, links
/// followed: a path given with `..`, or through a link out of a workspace, is not within it.
pub fn within(paths: &[String], folders: &[String]) -> bool {
    let real = |p: &str| std::fs::canonicalize(p).ok();
    let folders: Vec<std::path::PathBuf> = folders.iter().filter_map(|f| real(f)).collect();
    !paths.is_empty() && paths.iter().all(|p| real(p).is_some_and(|p| folders.iter().any(|f| p != *f && p.starts_with(f))))
}

/// The drag is over.
pub fn end() {
    *carried() = None;
}

#[cfg(target_os = "macos")]
mod mac {
    use super::carried;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyClass, AnyObject, Bool, Imp, Sel};
    use objc2::{class, msg_send, sel};
    use objc2_foundation::{NSArray, NSPoint, NSString};
    use std::ffi::c_void;
    use std::sync::{Once, OnceLock};

    /// NSDraggingContextOutsideApplication.
    const OUTSIDE: isize = 0;

    type MovedFn = unsafe extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject, NSPoint);
    type MaskFn = unsafe extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject, isize) -> usize;

    /// The methods the class had, kept: WebKit's mask; a moved, should a WebKit to come have one.
    static MOVED: OnceLock<usize> = OnceLock::new();
    static MASK: OnceLock<usize> = OnceLock::new();

    /// The files written to the drag's pasteboard, where they are of this drag and are not on it now.
    unsafe fn give(session: &AnyObject) {
        let mut carried = carried();
        let Some(c) = carried.as_mut().filter(|c| c.allowed) else { return };
        let seq: isize = unsafe { msg_send![session, draggingSequenceNumber] };
        match c.session {
            None => c.session = Some(seq),
            // Said for a drag that is gone (its end lost): not this one's.
            Some(s) if s != seq => {
                *carried = None;
                return;
            }
            Some(_) => {}
        }
        let pasteboard: *mut AnyObject = unsafe { msg_send![session, draggingPasteboard] };
        let Some(pasteboard) = (unsafe { pasteboard.as_ref() }) else { return };
        let count: isize = unsafe { msg_send![pasteboard, changeCount] };
        if c.written == Some(count) {
            return;
        }
        // The files as the Finder has always read them; the system gives each as a file URL too.
        let kind = NSString::from_str("NSFilenamesPboardType");
        let kinds = NSArray::from_retained_slice(&[kind.clone()]);
        let paths: Vec<Retained<NSString>> = c.paths.iter().map(|p| NSString::from_str(p)).collect();
        let paths = NSArray::from_retained_slice(&paths);
        unsafe {
            let _: isize = msg_send![pasteboard, addTypes: &*kinds, owner: std::ptr::null_mut::<AnyObject>()];
            let _: Bool = msg_send![pasteboard, setPropertyList: &*paths, forType: &*kind];
        }
        c.written = Some(unsafe { msg_send![pasteboard, changeCount] });
    }

    /// Whether a point of the screen is in a window of this app's.
    unsafe fn in_a_window(at: NSPoint) -> bool {
        let app: *mut AnyObject = unsafe { msg_send![class!(NSApplication), sharedApplication] };
        let windows: *mut AnyObject = unsafe { msg_send![app, windows] };
        let Some(windows) = (unsafe { windows.as_ref() }) else { return false };
        let count: usize = unsafe { msg_send![windows, count] };
        (0..count).any(|i| {
            let w: *mut AnyObject = unsafe { msg_send![windows, objectAtIndex: i] };
            let Some(w) = (unsafe { w.as_ref() }) else { return false };
            let visible: Bool = unsafe { msg_send![w, isVisible] };
            let frame: objc2_foundation::NSRect = unsafe { msg_send![w, frame] };
            visible.as_bool() && at.x >= frame.origin.x && at.x <= frame.origin.x + frame.size.width && at.y >= frame.origin.y && at.y <= frame.origin.y + frame.size.height
        })
    }

    /// `draggingSession:movedToPoint:`: out of every window of the app's, the files given.
    unsafe extern "C-unwind" fn moved(this: *mut AnyObject, sel: Sel, session: *mut AnyObject, at: NSPoint) {
        if let Some(&f) = MOVED.get() {
            unsafe { std::mem::transmute::<usize, MovedFn>(f)(this, sel, session, at) };
        }
        if let Some(session) = unsafe { session.as_ref() } {
            if !unsafe { in_a_window(at) } {
                unsafe { give(session) };
            }
        }
    }

    /// `draggingSession:sourceOperationMaskForDraggingContext:`: WebKit's answer; asked for another app's, the files given.
    unsafe extern "C-unwind" fn mask(this: *mut AnyObject, sel: Sel, session: *mut AnyObject, context: isize) -> usize {
        let allowed = match MASK.get() {
            Some(&f) => unsafe { std::mem::transmute::<usize, MaskFn>(f)(this, sel, session, context) },
            None => 0,
        };
        if context == OUTSIDE {
            if let Some(session) = unsafe { session.as_ref() } {
                unsafe { give(session) };
            }
        }
        allowed
    }

    /// A method of the class's put in place, the one it answered with before (its own or its superclass's) kept.
    unsafe fn replace(cls: &AnyClass, sel: Sel, with: Imp, types: &std::ffi::CStr, kept: &OnceLock<usize>) {
        let method = unsafe { objc2::ffi::class_getInstanceMethod(cls, sel) };
        let types = if method.is_null() { types.as_ptr() } else { unsafe { objc2::ffi::method_getTypeEncoding(method) } };
        if !method.is_null() {
            if let Some(was) = unsafe { objc2::ffi::method_getImplementation(method) } {
                let _ = kept.set(was as usize);
            }
        }
        unsafe { objc2::ffi::class_replaceMethod(cls as *const AnyClass as *mut AnyClass, sel, with, types) };
    }

    /// The window's webview (its WKWebView) made to give the files a drag is of: once, for its class.
    pub fn install(webview: *mut c_void) {
        static ONCE: Once = Once::new();
        let Some(view) = (unsafe { (webview as *mut AnyObject).as_ref() }) else { return };
        let cls = view.class();
        // Without WebKit's mask there is nothing to ask first: the drag left as it is.
        if unsafe { objc2::ffi::class_getInstanceMethod(cls, sel!(draggingSession:sourceOperationMaskForDraggingContext:)) }.is_null() {
            return;
        }
        ONCE.call_once(|| unsafe {
            replace(cls, sel!(draggingSession:movedToPoint:), std::mem::transmute::<MovedFn, Imp>(moved), c"v@:@{CGPoint=dd}", &MOVED);
            replace(cls, sel!(draggingSession:sourceOperationMaskForDraggingContext:), std::mem::transmute::<MaskFn, Imp>(mask), c"Q@:@q", &MASK);
        });
    }
}

#[cfg(target_os = "macos")]
pub use mac::install;

#[cfg(test)]
mod tests {
    use super::*;

    /// One test touches what is carried at a time: they share it.
    static ONE: std::sync::Mutex<()> = std::sync::Mutex::new(());

    #[test]
    fn a_drag_carries_only_files_that_are_there() {
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        let here = std::env::current_dir().unwrap().to_string_lossy().into_owned();
        assert!(carry(vec![here.clone()]).is_ok());
        assert!(carried().as_ref().is_some_and(|c| c.paths == vec![here.clone()]));
        assert!(carry(vec!["relative/path".into()]).is_err());
        assert!(carried().is_none(), "a wrong list carries nothing, not the one before");
        assert!(carry(vec![format!("{here}/no-such-file-here")]).is_err());
        assert!(carry(vec![]).is_err());
        assert!(carry(vec![here]).is_ok());
        end();
        assert!(carried().is_none());
    }

    #[test]
    fn a_drags_files_are_given_only_once_the_host_says_they_are_in_a_workspace() {
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        let here = std::env::current_dir().unwrap().to_string_lossy().into_owned();
        let first = carry(vec![here.clone()]).unwrap();
        assert!(carried().as_ref().is_some_and(|c| !c.allowed), "not given before the host has said");
        allow(first, true);
        assert!(carried().as_ref().is_some_and(|c| c.allowed));
        // The host's word on a drag that is over is not taken for the next.
        let second = carry(vec![here.clone()]).unwrap();
        allow(first, true);
        assert!(carried().as_ref().is_some_and(|c| c.id == second && !c.allowed));
        allow(second, false);
        assert!(carried().is_none(), "files outside the workspaces are not carried");
        end();
    }

    #[test]
    fn only_files_within_the_workspaces_folders_are_within_them() {
        let root = std::env::temp_dir().join(format!("kuraa-drag-out-{}", std::process::id()));
        let workspace = root.join("Notes");
        let outside = root.join("secret.txt");
        std::fs::create_dir_all(workspace.join("chapters")).unwrap();
        std::fs::write(workspace.join("chapters/one.md"), "one").unwrap();
        std::fs::write(&outside, "no").unwrap();
        let s = |p: &std::path::Path| p.to_string_lossy().into_owned();
        let folders = vec![s(&workspace)];
        assert!(within(&[s(&workspace.join("chapters/one.md"))], &folders));
        assert!(within(&[s(&workspace.join("chapters"))], &folders));
        // Not the workspace whole, nor anything beside it, however it is said.
        assert!(!within(&[s(&workspace)], &folders));
        assert!(!within(&[s(&outside)], &folders));
        assert!(!within(&[format!("{}/../secret.txt", s(&workspace))], &folders));
        assert!(!within(&[s(&workspace.join("chapters/one.md")), s(&outside)], &folders));
        assert!(!within(&[], &folders));
        assert!(!within(&[s(&workspace.join("chapters/one.md"))], &[]));
        // A folder beside it whose name begins as its does: not within it.
        std::fs::create_dir_all(root.join("Notes2")).unwrap();
        std::fs::write(root.join("Notes2/x.md"), "x").unwrap();
        assert!(!within(&[s(&root.join("Notes2/x.md"))], &folders));
        #[cfg(unix)]
        {
            // A link in the workspace to a file outside it: not within it.
            std::os::unix::fs::symlink(&outside, workspace.join("link.txt")).unwrap();
            assert!(!within(&[s(&workspace.join("link.txt"))], &folders));
        }
        std::fs::remove_dir_all(&root).unwrap();
    }
}
