// The device's touch feedback (0369, step 4: `haptics`): on a Mac, the Force Touch trackpad's
// (NSHapticFeedbackManager), felt only while a finger is on it, as AppKit's own alignment guides are; elsewhere none
// (a computer has nothing else to feel). A tap is said and forgotten: nothing comes back.

/// Whether the app offers touch feedback to the page: a Mac's.
pub fn offered() -> bool {
    cfg!(target_os = "macos")
}

/// A tap of the kind the page names (`impact`, `selection`, `notice`), as the trackpad's nearest: a generic tap, an
/// alignment's, a level's change. On the main thread.
#[cfg(target_os = "macos")]
pub fn tap(kind: &str) {
    use objc2_app_kit::{NSHapticFeedbackManager, NSHapticFeedbackPattern, NSHapticFeedbackPerformanceTime, NSHapticFeedbackPerformer};
    let pattern = match kind {
        "selection" => NSHapticFeedbackPattern::Alignment,
        "notice" => NSHapticFeedbackPattern::LevelChange,
        _ => NSHapticFeedbackPattern::Generic,
    };
    NSHapticFeedbackManager::defaultPerformer().performFeedbackPattern_performanceTime(pattern, NSHapticFeedbackPerformanceTime::Now);
}

#[cfg(not(target_os = "macos"))]
pub fn tap(_kind: &str) {}
