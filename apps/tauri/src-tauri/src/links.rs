// Links to Kuraa other apps open (0391, step 2: the platform's `links`): `kuraa://open?workspace=…&path=…`, and `new`,
// `add`, `command`, from Shortcuts, a launcher, a script, a web page. The scheme is registered with the system by the
// deep-link plugin (on a Mac, in the app's Info.plist as it is bundled; on Windows and Linux, by the installer), and a
// link that starts the app again reaches this one through the single-instance plugin. Each is kept until the app's own
// page takes it (`links_take`), the page told there are some (`links`' `waiting`) and the window shown: a link that
// started the app waits for the page to come. The page does what it says.
use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

/// The most kept at once: links come one at a time, from a person or their automation.
const MOST: usize = 20;

static WAITING: Mutex<Vec<String>> = Mutex::new(Vec::new());

/// Kuraa's own links of those given, and not too long.
fn ours(urls: impl IntoIterator<Item = String>) -> Vec<String> {
    urls.into_iter().filter(|u| u.len() <= 1_000_000 && u.get(..6).is_some_and(|s| s.eq_ignore_ascii_case("kuraa:"))).collect()
}

/// Links opened: kept, the window shown and the page told.
pub fn arrived(app: &AppHandle, urls: Vec<String>) {
    let urls = ours(urls);
    if urls.is_empty() {
        return;
    }
    let whose = urls.first().and_then(|u| person_in(u));
    {
        let mut waiting = WAITING.lock().unwrap_or_else(|e| e.into_inner());
        for u in urls {
            if waiting.len() < MOST {
                waiting.push(u);
            }
        }
    }
    // Saying whose (a search result's, 0479): that person's window, where they are signed in beside the window's.
    let label = whose.as_deref().and_then(crate::people::for_tag);
    if let Some(label) = label {
        crate::people::show_label(app, &label);
        return crate::people::emit_to(app, &label, "platform", json!({ "service": "links", "event": "waiting", "value": Value::Null }));
    }
    crate::tray::show_window(app);
    if let Some(shell) = app.try_state::<crate::shell::Shared>() {
        shell.emit(app, "platform", json!({ "service": "links", "event": "waiting", "value": Value::Null }));
    }
}

/// Whose a link says it is (`&person=`, a search result's: 0479), if it says.
fn person_in(link: &str) -> Option<String> {
    let url = tauri::Url::parse(link).ok()?;
    let person = url.query_pairs().find(|(k, _)| k == "person").map(|(_, v)| v.to_string());
    person
}

/// The links waiting, taken: each told once.
pub fn take() -> Vec<String> {
    std::mem::take(&mut *WAITING.lock().unwrap_or_else(|e| e.into_inner()))
}

/// Told of links from the system as they come, and of one that started the app.
pub fn listen(app: &AppHandle) {
    use tauri_plugin_deep_link::DeepLinkExt;
    let handle = app.clone();
    app.deep_link().on_open_url(move |event| arrived(&handle, event.urls().into_iter().map(|u| u.to_string()).collect()));
    if let Ok(Some(urls)) = app.deep_link().get_current() {
        arrived(app, urls.into_iter().map(|u| u.to_string()).collect());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_only_kuraas_own() {
        let given = vec!["kuraa://open?workspace=w".to_string(), "KUraa:add?path=a.md".into(), "https://example.org".into(), "kura".into()];
        assert_eq!(ours(given), vec!["kuraa://open?workspace=w".to_string(), "KUraa:add?path=a.md".into()]);
    }
}
