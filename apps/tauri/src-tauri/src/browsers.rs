// A browser other than the system's own engine, for Kuraa's page where that engine is too old for it (0846): on a Mac
// the window draws with the system's WebKit, which is Safari's, so Safari is no way out; another browser on the same Mac
// (Chrome, Firefox, Edge…) brings an engine of its own, kept up to date by itself. Elsewhere the default browser is it:
// on Windows the window's engine (WebView2) updates itself, on Linux the default browser is seldom WebKitGTK's.

/// Browsers other than Safari, by their bundle identifiers, in the order one is chosen where the default is Safari.
#[cfg(target_os = "macos")]
const OTHERS: &[&str] = &[
    "com.google.Chrome",
    "org.mozilla.firefox",
    "com.microsoft.edgemac",
    "com.brave.Browser",
    "company.thebrowser.Browser",
    "com.vivaldi.Vivaldi",
    "com.operasoftware.Opera",
    "org.chromium.Chromium",
    "org.mozilla.firefoxdeveloperedition",
    "com.google.Chrome.canary",
];

/// Whether an app, by its folder's name, is Safari (its Technology Preview too: the same engine, if newer, seldom there).
#[cfg(any(target_os = "macos", test))]
fn is_safari(app: &str) -> bool {
    let name = app.trim_end_matches('/').rsplit('/').next().unwrap_or_default();
    name.starts_with("Safari")
}

/// The browser to open Kuraa in, where the window's engine is too old: on a Mac, the default browser unless it is Safari,
/// else the first of the others there, by its path (`Ok(Some)`), or none at all (`Err`: the person is told to install
/// one). Elsewhere `Ok(None)`: the default browser.
#[cfg(target_os = "macos")]
pub fn not_the_system_engine() -> Result<Option<String>, ()> {
    use objc2_app_kit::NSWorkspace;
    use objc2_foundation::{NSString, NSURL};
    let workspace = NSWorkspace::sharedWorkspace();
    let path = |url: &NSURL| url.path().map(|p| p.to_string());
    if let Some(web) = NSURL::URLWithString(&NSString::from_str("http://127.0.0.1/")) {
        if let Some(default) = workspace.URLForApplicationToOpenURL(&web).as_deref().and_then(path) {
            if !is_safari(&default) {
                return Ok(Some(default));
            }
        }
    }
    OTHERS
        .iter()
        .find_map(|id| workspace.URLForApplicationWithBundleIdentifier(&NSString::from_str(id)).as_deref().and_then(path))
        .map(Some)
        .ok_or(())
}

#[cfg(not(target_os = "macos"))]
pub fn not_the_system_engine() -> Result<Option<String>, ()> {
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::is_safari;

    #[test]
    fn safari_is_known_by_its_folder() {
        assert!(is_safari("/Applications/Safari.app"));
        assert!(is_safari("/System/Volumes/Preboot/Cryptexes/App/System/Applications/Safari.app/"));
        assert!(is_safari("/Applications/Safari Technology Preview.app"));
        assert!(!is_safari("/Applications/Google Chrome.app"));
        assert!(!is_safari("/Applications/Firefox.app"));
    }
}
