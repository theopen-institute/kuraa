// A document in a window of its own (1016: *Open in a new window*): one of Kuraa's pages opens another at its own hub, told
// in its address what to show (bridge.ts, `windowPage`). Such a window (`window-<n>`) is its opener's person's, and may
// show, ask and be told what that person's window may: each is kept here by the window it is of (`main`, or a person's,
// 0479). Closed, it is gone; closed too as its hub goes elsewhere or its person signs out, as its page could reach
// nothing then. Those open as the app quits are opened again as it next starts (1137): what each shows, as its page
// says it, and where it is are kept in the app's data (`windows.json`), and given once to the page of the window they
// are of, which opens them.
use crate::shell::Page;
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap};
use std::path::PathBuf;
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
    /// What it shows, as its page says it (`{ id, workspace, shows }`): what it is opened with again.
    opens: Value,
    /// Where it is put as it is made, where it is one opened again.
    place: Option<Place>,
}

/// Where a window is and its size, in the screen's points.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Place {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

/// A window as it is kept while the app is closed: the window it is of, what it shows, and where it was.
#[derive(Clone, Debug, PartialEq)]
struct Kept {
    of: String,
    opens: Value,
    place: Option<Place>,
}

#[derive(Default)]
struct State {
    windows: BTreeMap<String, Own>,
    made: u64,
    /// Those of the last run not yet given to their page; None until the file is read.
    before: Option<Vec<Kept>>,
    /// Where those given were, by what their page names them (`id`), until it opens them.
    places: HashMap<String, Place>,
    /// The app is quitting: what is kept stays as it is while the windows go.
    leaving: bool,
}

/// The file they are kept in, with the app's data (code::data_folder).
const FILE: &str = "windows.json";
/// The most one may say it shows: a document's path and workspace, no more.
const MOST_SAID: usize = 16 * 1024;

fn file() -> Option<PathBuf> {
    crate::code::data_folder().map(|d| d.join(FILE))
}

/// What a page says a window shows, where it is that: an id, and small.
fn said(opens: Value) -> Option<Value> {
    (opens.get("id").is_some_and(Value::is_string) && opens.get("shows").is_some() && opens.to_string().len() <= MOST_SAID).then_some(opens)
}

/// The file read: what is not a window as it is written passed over.
fn read(text: Option<&str>) -> Vec<Kept> {
    let list = text.and_then(|t| serde_json::from_str::<Value>(t).ok()).and_then(|v| v.as_array().cloned()).unwrap_or_default();
    let place = |v: &Value| {
        let n = |k: &str| v.get(k).and_then(Value::as_f64).filter(|n| n.is_finite());
        Some(Place { x: n("x")?, y: n("y")?, w: n("w")?, h: n("h")? })
    };
    let one = |v: &Value| Some(Kept { of: v.get("of")?.as_str()?.into(), opens: said(v.get("opens")?.clone())?, place: v.get("at").and_then(place) });
    list.iter().filter_map(one).take(MOST).collect()
}

fn written(kept: &[Kept]) -> String {
    let one = |k: &Kept| json!({ "of": k.of, "opens": k.opens, "at": k.place.map(|p| json!({ "x": p.x, "y": p.y, "w": p.w, "h": p.h })) });
    format!("{}\n", Value::Array(kept.iter().map(one).collect()))
}

/// Where a window is now.
fn place_now(app: &AppHandle, label: &str) -> Option<Place> {
    let w = app.get_webview_window(label)?;
    let scale = w.scale_factor().ok()?;
    let at = w.outer_position().ok()?.to_logical::<f64>(scale);
    let size = w.inner_size().ok()?.to_logical::<f64>(scale);
    Some(Place { x: at.x, y: at.y, w: size.width, h: size.height })
}

/// Whether a window put there would have its top line on a screen there is now.
fn on_a_screen(app: &AppHandle, p: &Place) -> bool {
    let (x, y) = (p.x + p.w / 2.0, p.y + 10.0);
    app.available_monitors().unwrap_or_default().iter().any(|m| {
        let scale = m.scale_factor();
        let (at, size) = (m.position().to_logical::<f64>(scale), m.size().to_logical::<f64>(scale));
        x >= at.x && x < at.x + size.width && y >= at.y && y < at.y + size.height
    })
}

/// Those open now kept, with those of the last run not yet given to their page.
fn keep(app: &AppHandle) {
    let (mut kept, open) = {
        let mut s = state();
        if s.leaving {
            return;
        }
        let open: Vec<(String, String, Value)> = s.windows.iter().map(|(l, w)| (l.clone(), w.of.clone(), w.opens.clone())).collect();
        (last_run(&mut s).clone(), open)
    };
    kept.extend(open.into_iter().map(|(label, of, opens)| Kept { of, opens, place: place_now(app, &label) }));
    let Some(file) = file() else { return };
    if let Err(e) = std::fs::write(&file, written(&kept)) {
        crate::shell::log(app, format!("[tauri] the windows open could not be kept: {e}"));
    }
}

/// Those of the last run not yet given, the file read the first time.
fn last_run(s: &mut State) -> &mut Vec<Kept> {
    s.before.get_or_insert_with(|| read(file().and_then(|f| std::fs::read_to_string(f).ok()).as_deref()))
}

/// The app quitting: those open kept as they are now, and nothing kept after, as they close.
pub fn leaving(app: &AppHandle) {
    keep(app);
    state().leaving = true;
}

/// Those a window had of its own as the app last quit, for its page to open again: once, and to a window in sight (the
/// tests' never is).
pub fn before(app: &AppHandle, label: &str) -> Vec<Value> {
    let seen = app.state::<crate::shell::Shared>().hidden || app.get_webview_window(label).is_some_and(|w| w.is_visible().unwrap_or(false));
    if is_window(label) || !seen {
        return Vec::new();
    }
    let mut s = state();
    let (given, left): (Vec<Kept>, Vec<Kept>) = std::mem::take(last_run(&mut s)).into_iter().partition(|k| k.of == label);
    s.before = Some(left);
    for k in &given {
        if let (Some(id), Some(p)) = (k.opens["id"].as_str(), k.place) {
            s.places.insert(id.into(), p);
        }
    }
    given.into_iter().map(|k| k.opens).collect()
}

/// What a window of its own shows now, said by its page.
pub fn shows(app: &AppHandle, label: &str, opens: Value) {
    let Some(opens) = said(opens) else { return };
    let changed = state().windows.get_mut(label).is_some_and(|w| std::mem::replace(&mut w.opens, opens.clone()) != opens);
    if changed {
        keep(app);
    }
}

/// Where a window is put as it is made: none for one not opened again.
pub fn place(label: &str) -> Option<Place> {
    state().windows.get(label).and_then(|w| w.place)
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
pub fn open(app: &AppHandle, from: &str, page: &str, opens: Value) -> Result<(), String> {
    let opens = said(opens).ok_or(crate::strings::errors::NOT_ALLOWED)?;
    let page = Url::parse(page).map_err(|e| e.to_string())?;
    let of = of(from);
    if crate::bridge::page_at(app, &of, &page) != Page::Hub {
        return Err(crate::strings::errors::NOT_ALLOWED.into());
    }
    let again = opens["id"].as_str().and_then(|id| state().places.remove(id));
    let place = again.filter(|p| on_a_screen(app, p));
    let label = {
        let mut s = state();
        if s.windows.len() >= MOST {
            return Err("Too many windows are open.".into());
        }
        s.made += 1;
        let label = format!("{PREFIX}{}", s.made);
        s.windows.insert(label.clone(), Own { of, origin: page.origin(), opens, place });
        label
    };
    let hidden = app.state::<crate::shell::Shared>().hidden;
    match crate::desktop::kuraa_window(app, &label, WebviewUrl::External(page), !hidden) {
        Ok(w) => {
            if !hidden && again.is_none() {
                let _ = w.set_focus();
            }
            keep(app);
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
    keep(app);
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
        state().windows.insert("window-test".into(), Own { of: "person-ada".into(), origin, opens: Value::Null, place: None });
        assert_eq!(of("window-test"), "person-ada");
        state().windows.remove("window-test");
    }

    #[test]
    fn those_kept_are_read_as_written_and_what_is_not_one_passed_over() {
        let one = Kept { of: "main".into(), opens: json!({ "id": "w1", "workspace": "a", "shows": { "kind": "file", "path": "notes.md" } }), place: Some(Place { x: 10.0, y: 20.5, w: 960.0, h: 820.0 }) };
        let other = Kept { of: "person-ada".into(), opens: json!({ "id": "w2", "shows": { "kind": "file", "path": "b.md" } }), place: None };
        assert_eq!(read(Some(&written(&[one.clone(), other.clone()]))), vec![one, other]);
        assert_eq!(read(None), vec![]);
        assert_eq!(read(Some("not json")), vec![]);
        assert_eq!(read(Some(r#"[{"of":"main"},{"of":"main","opens":{"shows":1}},{"opens":{"id":"x","shows":1}}]"#)), vec![]);
    }
}
