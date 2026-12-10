// Links to Kuraa other apps open (0391, step 2: the platform's `links`): `kuraa://open?workspace=…&path=…`, and `new`,
// `add`, `command`, from Shortcuts, a launcher, a script, a web page. The scheme is registered with the system by the
// deep-link plugin (on a Mac, in the app's Info.plist as it is bundled; on Windows and Linux, by the installer), and a
// link that starts the app again reaches this one through the single-instance plugin. Each is kept until the app's own
// page takes it (`links_take`), the page told there are some (`links`' `waiting`) and the window shown: a link that
// started the app waits for the page to come. The page does what it says.
//
// Kept for the window whose they are (0613 L12): one saying whose it is (`&person=`, 0479) for that person's window, where
// they are signed in beside the window's person; every other for the main window. Each window's page takes its own.
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

/// The most kept at once for a window: links come one at a time, from a person or their automation.
const MOST: usize = 20;

/// The links waiting, by the label of the window they are for.
static WAITING: Mutex<Option<HashMap<String, Vec<String>>>> = Mutex::new(None);

/// The window a link is for: the window of the person it says, where they are signed in beside the window's, else the
/// main one.
fn window_for(link: &str, beside: impl Fn(&str) -> Option<String>) -> String {
    person_in(link).as_deref().and_then(beside).unwrap_or_else(|| "main".into())
}

/// Links kept for their windows, at most MOST each: the windows given links.
fn keep(urls: Vec<String>, beside: impl Fn(&str) -> Option<String>) -> Vec<String> {
    let mut given = Vec::new();
    let mut waiting = WAITING.lock().unwrap_or_else(|e| e.into_inner());
    let waiting = waiting.get_or_insert_with(HashMap::new);
    for u in urls {
        let label = window_for(&u, &beside);
        let theirs = waiting.entry(label.clone()).or_default();
        if theirs.len() < MOST {
            theirs.push(u);
        }
        if !given.contains(&label) {
            given.push(label);
        }
    }
    given
}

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
    let waiting = json!({ "service": "links", "event": "waiting", "value": Value::Null });
    for label in keep(urls, crate::people::for_tag) {
        // Saying whose (a search result's, 0479): that person's window, where they are signed in beside the window's.
        if label != "main" {
            crate::people::show_label(app, &label);
            crate::people::emit_to(app, &label, "platform", waiting.clone());
            continue;
        }
        crate::tray::show_window(app);
        if let Some(shell) = app.try_state::<crate::shell::Shared>() {
            shell.emit(app, "platform", waiting.clone());
        }
    }
}

/// Whose a link says it is (`&person=`, a search result's: 0479), if it says.
fn person_in(link: &str) -> Option<String> {
    let url = tauri::Url::parse(link).ok()?;
    let person = url.query_pairs().find(|(k, _)| k == "person").map(|(_, v)| v.to_string());
    person
}

/// The links waiting for a window (its label), taken: each told once, to the page of the window it is for.
pub fn take(label: &str) -> Vec<String> {
    WAITING.lock().unwrap_or_else(|e| e.into_inner()).as_mut().and_then(|w| w.remove(label)).unwrap_or_default()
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

    #[test]
    fn each_window_takes_its_own() {
        // Ada signed in beside the window's person: hers for her window; another's, or one saying no one, the main one's.
        let beside = |tag: &str| (tag == "ada").then(|| "person-ada".to_string());
        let given = keep(
            vec!["kuraa://open?workspace=w&person=ada".into(), "kuraa://open?workspace=v".into(), "kuraa://open?workspace=u&person=bo".into()],
            beside,
        );
        assert_eq!(given, vec!["person-ada".to_string(), "main".into()]);
        assert_eq!(take("person-ada"), vec!["kuraa://open?workspace=w&person=ada".to_string()]);
        assert_eq!(take("person-ada"), Vec::<String>::new());
        assert_eq!(take("main"), vec!["kuraa://open?workspace=v".to_string(), "kuraa://open?workspace=u&person=bo".into()]);
    }
}
