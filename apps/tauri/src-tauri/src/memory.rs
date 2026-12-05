// Memory short on the device (decision 0401): on a Mac, the system's memory-pressure source (Grand Central Dispatch's,
// *warning* and *critical*), told to the app's own host (its `memory` request), which lets go of what it can make
// again. What is free on a Mac says little (the system keeps memory full of caches), so the host does not look itself
// there, as it does on Windows and Linux (packages/host/src/memory.ts): elsewhere this app says nothing.
use serde_json::json;
use tauri::AppHandle;

/// The level the host is told, from the source's data: none for anything but a warning or worse.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn level(data: usize, warn: usize, critical: usize) -> Option<&'static str> {
    if data & critical != 0 {
        Some("critical")
    } else if data & warn != 0 {
        Some("low")
    } else {
        None
    }
}

/// Told to the app's host, where it has started.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn tell(app: &AppHandle, level: &str) {
    use tauri::Manager;
    if let Some(host) = app.try_state::<crate::shell::Shared>().and_then(|s| s.host.get().cloned()) {
        host.tell("memory", json!({ "level": level }));
    }
}

/// Begin listening to the system, for as long as the app runs.
#[cfg(target_os = "macos")]
pub fn watch(app: &AppHandle) {
    use block2::RcBlock;
    use dispatch2::{
        dispatch_source_memorypressure_flags_t as Flags, dispatch_source_type_t, DispatchObject, DispatchQoS, DispatchQueue, DispatchSource,
        GlobalQueueIdentifier,
    };
    let warn = Flags::DISPATCH_MEMORYPRESSURE_WARN.0 as usize;
    let critical = Flags::DISPATCH_MEMORYPRESSURE_CRITICAL.0 as usize;
    let queue = DispatchQueue::global_queue(GlobalQueueIdentifier::QualityOfService(DispatchQoS::Utility));
    // SAFETY: the memory-pressure source's own type, with no handle (none is asked) and a mask of its own flags.
    let source = unsafe {
        DispatchSource::new(
            &raw const dispatch2::_dispatch_source_type_memorypressure as dispatch_source_type_t,
            0,
            warn | critical,
            Some(&queue),
        )
    };
    // The source, for its handler to read what it says: it is never let go of (below), so the address stays good.
    let at = &*source as *const DispatchSource as usize;
    let app = app.clone();
    let handler: RcBlock<dyn Fn()> = RcBlock::new(move || {
        // SAFETY: the source lives as long as the app (forgotten below), and only its handler reads it here.
        let data = unsafe { &*(at as *const DispatchSource) }.data();
        if let Some(level) = level(data, warn, critical) {
            tell(&app, level);
        }
    });
    // SAFETY: the system copies the block; the handler reads nothing that does not outlive it.
    unsafe { source.set_event_handler_with_block(RcBlock::as_ptr(&handler)) };
    source.activate();
    // Kept for as long as the app runs.
    std::mem::forget(source);
}

#[cfg(not(target_os = "macos"))]
pub fn watch(_app: &AppHandle) {}

#[cfg(test)]
mod tests {
    use super::level;

    #[test]
    fn levels_from_the_source() {
        assert_eq!(level(0x4, 0x2, 0x4), Some("critical"));
        assert_eq!(level(0x6, 0x2, 0x4), Some("critical"));
        assert_eq!(level(0x2, 0x2, 0x4), Some("low"));
        assert_eq!(level(0x1, 0x2, 0x4), None);
    }
}
