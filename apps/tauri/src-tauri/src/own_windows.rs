// A document in a window of its own (1016: *Open in a new window*): one of Kuraa's pages opens another at its own hub, told
// in its address what to show (bridge.ts, `windowPage`). Such a window (`window-<n>`) is its opener's person's, and may
// show, ask and be told what that person's window may: each is kept here by the window it is of (`main`, or a person's,
// 0479). Closed, it is gone; closed too as its hub goes elsewhere or its person signs out, as its page could reach
// nothing then.
use crate::shell::Page;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::sync::{LazyLock, Mutex};
use tauri::{AppHandle, Manager, Url, WebviewUrl};

/// What such a window's label starts with (capabilities/hub.json gives `window-*` what the hub's page has).
pub const PREFIX: &str = "window-";
/// The most at once: a page asking for more is refused, as no one has asked for so many.
const MOST: usize = 24;

struct Own {
    /// The window it is of: `main`, or a person's.
    of: String,
    origin: url::Origin,
}

#[derive(Default)]
struct State {
    windows: BTreeMap<String, Own>,
    made: u64,
}

static STATE: LazyLock<Mutex<State>> = LazyLock::new(Default::default);

fn state() -> std::sync::MutexGuard<'static, State> {
    STATE.lock().unwrap_or_else(|e| e.into_inner())
}

/// Whether a window is one of these.
pub fn is_window(label: &str) -> bool {
    label.starts_with(PREFIX)
}

/// The window one is of: itself, but for one of these.
pub fn of(label: &str) -> String {
    if !is_window(label) {
        return label.into();
    }
    // One no longer kept is no one's: never taken for the main window.
    state().windows.get(label).map(|w| w.of.clone()).unwrap_or_else(|| label.into())
}

/// A window of its own opened from `from`'s page, at the same hub: refused at any other address.
pub fn open(app: &AppHandle, from: &str, page: &str) -> Result<(), String> {
    let page = Url::parse(page).map_err(|e| e.to_string())?;
    let of = of(from);
    if crate::bridge::page_at(app, &of, &page) != Page::Hub {
        return Err(crate::strings::errors::NOT_ALLOWED.into());
    }
    let label = {
        let mut s = state();
        if s.windows.len() >= MOST {
            return Err("Too many windows are open.".into());
        }
        s.made += 1;
        let label = format!("{PREFIX}{}", s.made);
        s.windows.insert(label.clone(), Own { of, origin: page.origin() });
        label
    };
    let hidden = app.state::<crate::shell::Shared>().hidden;
    match crate::desktop::kuraa_window(app, &label, WebviewUrl::External(page), !hidden) {
        Ok(w) => {
            if !hidden {
                let _ = w.set_focus();
            }
            Ok(())
        }
        Err(e) => {
            state().windows.remove(&label);
            Err(e.to_string())
        }
    }
}

/// One closed: its items gone from the menu bar, and what was in front of it the one it was of.
pub fn gone(app: &AppHandle, label: &str) {
    let was = state().windows.remove(label);
    crate::menu::clear_kuraa(app, label);
    crate::people::unfronted(app, label, was.map(|w| w.of).unwrap_or_else(|| "main".into()));
    crate::tray::settle(app);
}

/// Those of a window closed: all of them, or those at another hub than the one its page is at now.
pub fn close_of(app: &AppHandle, of: &str, but_at: Option<&url::Origin>) {
    let labels: Vec<String> = state().windows.iter().filter(|(_, w)| w.of == of && but_at != Some(&w.origin)).map(|(l, _)| l.clone()).collect();
    for l in labels {
        if let Some(w) = app.get_webview_window(&l) {
            let _ = w.destroy();
        }
    }
}

/// Whether one is in sight.
pub fn any_shown(app: &AppHandle) -> bool {
    app.webview_windows().iter().any(|(l, w)| is_window(l) && w.is_visible().unwrap_or(false))
}

/// Tell one's page something (bridge.ts's handlers): a page still loading asks for what it needs as it starts.
pub fn emit_to(app: &AppHandle, label: &str, event: &str, value: &Value) {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.eval(format!("window.__kuraaShell&&window.__kuraaShell.emit({},{})", json!(event), value));
    }
}

/// Tell every one's page something.
pub fn emit_all(app: &AppHandle, event: &str, value: &Value) {
    let labels: Vec<String> = state().windows.keys().cloned().collect();
    for l in labels {
        emit_to(app, &l, event, value);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_window_is_its_openers_or_no_ones() {
        assert_eq!(of("main"), "main");
        assert_eq!(of("person-ada"), "person-ada");
        // One not kept is never the main window's.
        assert_eq!(of("window-none"), "window-none");
        let origin = Url::parse("http://127.0.0.1:4000/").unwrap().origin();
        state().windows.insert("window-test".into(), Own { of: "person-ada".into(), origin });
        assert_eq!(of("window-test"), "person-ada");
        state().windows.remove("window-test");
    }
}
