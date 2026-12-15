// What the device says of its power and its network (0389, step 1: the platform's `device`): the facts the core makes
// its budget from (save battery, save data). On a Mac: Low Power Mode (NSProcessInfo, told when it changes) and the
// network's path (Network.framework's path monitor: offline, a costly network such as an iPhone's hotspot, Low Data
// Mode). Told to the page as they change (`device`'s `change`), and asked by it (`device_facts`); told to the app's own
// host too (step 3: its `device` request), as they change and once it has started (`tell_host`). Elsewhere none yet:
// Windows' battery saver and metered connections, Linux's power profile and NetworkManager's, are for later, where they
// can be built and tried; the page's own (`navigator.onLine`) stands in there.
use serde_json::{json, Map, Value};
use std::sync::Mutex;
use tauri::AppHandle;

/// The facts as last told, each only once the system has said it.
#[derive(Default, Clone, PartialEq)]
struct Facts {
    low_power: Option<bool>,
    online: Option<bool>,
    expensive: Option<bool>,
    constrained: Option<bool>,
}

static FACTS: Mutex<Facts> = Mutex::new(Facts { low_power: None, online: None, expensive: None, constrained: None });

/// Whether the app tells the page the device's facts: a Mac's.
pub fn offered() -> bool {
    cfg!(target_os = "macos")
}

/// The facts as the contract names them (`DeviceFacts`): `{ lowPower, online, expensive, constrained }`, each where said.
pub fn facts() -> Value {
    let f = FACTS.lock().unwrap().clone();
    let mut out = Map::new();
    for (k, v) in [("lowPower", f.low_power), ("online", f.online), ("expensive", f.expensive), ("constrained", f.constrained)] {
        if let Some(v) = v {
            out.insert(k.into(), json!(v));
        }
    }
    Value::Object(out)
}

/// Change the facts; where they changed, the page is told.
fn update(app: &AppHandle, change: impl FnOnce(&mut Facts)) {
    let changed = {
        let mut f = FACTS.lock().unwrap();
        let before = f.clone();
        change(&mut f);
        *f != before
    };
    if changed {
        use tauri::Manager;
        if let Some(shell) = app.try_state::<crate::shell::Shared>() {
            // Every window's page (0479: each person's too).
            crate::people::emit_all(app, "platform", json!({ "service": "device", "event": "change", "value": facts() }));
            if let Some(host) = shell.host.get() {
                tell_host(&host);
            }
        }
    }
}

/// The facts, to the app's own host (0389, step 3), which makes its budget from them.
pub fn tell_host(host: &crate::host::Host) {
    host.tell("device", json!({ "facts": facts() }));
}

/// Begin listening to the system, for as long as the app runs.
#[cfg(target_os = "macos")]
pub fn watch(app: &AppHandle) {
    low_power::watch(app.clone());
    network::watch(app.clone());
}

#[cfg(not(target_os = "macos"))]
pub fn watch(_app: &AppHandle) {}

#[cfg(target_os = "macos")]
mod low_power {
    use block2::RcBlock;
    use objc2_foundation::{NSNotification, NSNotificationCenter, NSProcessInfo, NSProcessInfoPowerStateDidChangeNotification};
    use std::ptr::NonNull;
    use tauri::AppHandle;

    fn read() -> bool {
        NSProcessInfo::processInfo().isLowPowerModeEnabled()
    }

    pub fn watch(app: AppHandle) {
        super::update(&app, |f| f.low_power = Some(read()));
        let block = RcBlock::new(move |_: NonNull<NSNotification>| super::update(&app, |f| f.low_power = Some(read())));
        // The observer is kept for as long as the app runs.
        let observer = unsafe {
            NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(Some(NSProcessInfoPowerStateDidChangeNotification), None, None, &block)
        };
        std::mem::forget(observer);
    }
}

#[cfg(target_os = "macos")]
mod network {
    // Network.framework's path monitor, through its C interface (no binding of it among the app's crates): told at once
    // of the path as it is, then of each change, on a queue of its own.
    use block2::RcBlock;
    use std::ffi::{c_char, c_void};
    use tauri::AppHandle;

    type Object = *mut c_void;

    #[link(name = "Network", kind = "framework")]
    extern "C" {
        fn nw_path_monitor_create() -> Object;
        fn nw_path_monitor_set_queue(monitor: Object, queue: Object);
        fn nw_path_monitor_set_update_handler(monitor: Object, handler: &block2::DynBlock<dyn Fn(Object)>);
        fn nw_path_monitor_start(monitor: Object);
        fn nw_path_get_status(path: Object) -> i32;
        fn nw_path_is_expensive(path: Object) -> bool;
        fn nw_path_is_constrained(path: Object) -> bool;
    }

    extern "C" {
        fn dispatch_queue_create(label: *const c_char, attr: *const c_void) -> Object;
    }

    /// `nw_path_status_satisfied`: the path can be used.
    const SATISFIED: i32 = 1;

    pub fn watch(app: AppHandle) {
        let handler = RcBlock::new(move |path: Object| {
            let (status, expensive, constrained) = unsafe { (nw_path_get_status(path), nw_path_is_expensive(path), nw_path_is_constrained(path)) };
            super::update(&app, |f| {
                f.online = Some(status == SATISFIED);
                f.expensive = Some(expensive);
                f.constrained = Some(constrained);
            });
        });
        unsafe {
            let monitor = nw_path_monitor_create();
            let queue = dispatch_queue_create(c"org.kuraa.device.network".as_ptr(), std::ptr::null());
            nw_path_monitor_set_queue(monitor, queue);
            // The handler is copied by the monitor; the monitor and its queue are kept for as long as the app runs.
            nw_path_monitor_set_update_handler(monitor, &handler);
            nw_path_monitor_start(monitor);
        }
    }
}
