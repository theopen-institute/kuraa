// Several people signed in at once (0479, step 4): a window for each person signed in beside the window's person
// (`person-<tag>`), on their own hub's address and access code, and the lists of everyone signed in in the menu bar's
// Accounts menu and the menu bar icon's menu. The main window stays the window's person's: the app's address, whoever is
// in it (step 2). The host says who is signed in as it changes (its `people` event, from DeviceHub): a window is opened
// out of sight for each person beside, shown when they are chosen, hidden when closed (they stay signed in, syncing),
// and closed when they sign out. Notifications and links that say whose they are (step 3) go to their person's window.
// The host says each person ready-made (0613 §4.9; this derived them before): the tag the system is told whose a thing
// is by, their window's label, and the page their window loads; this only checks that they are what a window may take.
use crate::shell::{self, Page, Shared};
use crate::strings::people as S;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::{LazyLock, Mutex};
use tauri::menu::{CheckMenuItem, IconMenuItem, IsMenuItem, MenuItem, NativeIcon, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Manager, Url, WebviewUrl, Wry};

/// What a person's window is called by, before their tag.
pub const PREFIX: &str = "person-";
/// The menus' items: a person's window brought forward, someone signed in beside the others, and Sign Out.
const SHOW: &str = "people-show:";
const ALSO: &str = "people-also:";
const NEW: &str = "people-new";
const SIGN_OUT: &str = "people-sign-out";

/// Someone kept on this device, as the host says them: their folder (`""` the first person's), their name, whose a thing
/// is said to be by (step 3, `personTag`), and their window's label (`person-<tag>`).
#[derive(Clone, Debug, PartialEq, Default)]
pub struct Person {
    pub folder: String,
    pub name: String,
    pub tag: String,
    pub label: String,
}

/// A person's hub while it runs: its address, and the page their window loads (the hub's, told how to connect).
#[derive(Clone, Debug, PartialEq)]
pub struct Hub {
    pub url: String,
    pub page: String,
}

/// Someone signed in beside the window's person, with their hub while it runs.
#[derive(Clone, Debug, PartialEq)]
pub struct Beside {
    pub person: Person,
    pub hub: Option<Hub>,
    /// Someone new who has not said who they are yet (step 5): signed out without being asked how.
    pub new: bool,
}

/// Who is signed in, as the host says it: none where the device keeps one person alone.
#[derive(Clone, Debug, PartialEq, Default)]
pub struct SignedIn {
    pub window: Option<Person>,
    pub beside: Vec<Beside>,
    /// Those kept here who may sign in beside the others: their keys here, not signed in.
    pub kept: Vec<Person>,
}

/// A person's window: its hub's origin (all it may show, and answer as the hub's), and what its page is told once loaded.
/// Its `url` is empty while their hub is closed (memory short): its page is loaded again once the hub is back.
struct Window {
    origin: url::Origin,
    url: String,
    loaded: bool,
    pending: Vec<String>,
}

#[derive(Default)]
struct State {
    signed_in: SignedIn,
    windows: HashMap<String, Window>,
    /// The Kuraa window last in front: what the Accounts menu ticks, and Sign Out is for.
    front: Option<String>,
    /// The host has said who is signed in before: those beside the window's person then were there as the app started.
    told: bool,
    /// Each Kuraa window's own title, as its page last set it: said again with whose it is as names change.
    titles: HashMap<String, String>,
}

static STATE: LazyLock<Mutex<State>> = LazyLock::new(Default::default);
/// One window made at a time: the host's word and the menu's choice may both make the same person's.
static MAKING: Mutex<()> = Mutex::new(());

fn state() -> std::sync::MutexGuard<'static, State> {
    STATE.lock().unwrap_or_else(|e| e.into_inner())
}

/// A tag, or what follows a window's label's prefix, as the host gives it: what a menu item's id and a window's label may
/// carry.
fn plain(said: &str) -> bool {
    !said.is_empty() && said.len() <= 64 && said.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// Whether a window is a person's (beside the window's person).
pub fn is_window(label: &str) -> bool {
    label.starts_with(PREFIX)
}

/// Someone as the host says them: none where what they are said by is not what a window may take.
fn person(v: &Value) -> Option<Person> {
    let folder = v.get("folder")?.as_str()?;
    let tag = v.get("tag")?.as_str().filter(|t| plain(t))?;
    let label = v.get("window")?.as_str().filter(|l| l.strip_prefix(PREFIX).is_some_and(plain))?;
    let name = v.get("name").and_then(Value::as_str).map(str::trim).filter(|n| !n.is_empty()).unwrap_or(S::SOMEONE);
    Some(Person { folder: folder.into(), name: name.into(), tag: tag.into(), label: label.into() })
}

/// A person's hub as the host says it: only one on this computer, its page at its own address.
fn hub(v: &Value) -> Option<Hub> {
    let url = v.get("url")?.as_str().filter(|u| u.starts_with("http://127.0.0.1:"))?;
    let page = Url::parse(v.get("page")?.as_str()?).ok()?;
    (page.origin() == Url::parse(url).ok()?.origin()).then(|| Hub { url: url.into(), page: page.into() })
}

/// Who is signed in, as the host's `people` event (and op) says it: only what can be shown, a hub only on this computer.
pub fn read(message: &Value) -> SignedIn {
    let list = |k: &str| message.get(k).and_then(Value::as_array).cloned().unwrap_or_default();
    let beside = list("beside").iter().filter_map(|b| Some(Beside { person: person(b)?, hub: hub(b), new: b.get("new").and_then(Value::as_bool).unwrap_or(false) })).collect();
    SignedIn { window: message.get("window").and_then(person), beside, kept: list("kept").iter().filter_map(person).collect() }
}

/// The host said who is signed in: windows closed for those who signed out, opened for those beside the window's person
/// (pointed anew where their hub moved), and the menus' lists made again. Someone signed in since is shown; those
/// signed in as the app starts, as the main window is (out of sight, started at login in the menu bar).
pub fn told(app: &AppHandle, message: &Value) {
    let now = read(message);
    let main_shown = app.get_webview_window("main").is_some_and(|w| w.is_visible().unwrap_or(false));
    let (gone, open, new) = {
        let mut s = state();
        let before: HashSet<String> = s.signed_in.beside.iter().map(|b| b.person.folder.clone()).collect();
        let first = !std::mem::replace(&mut s.told, true);
        let new: HashSet<String> = now.beside.iter().map(|b| b.person.folder.clone()).filter(|f| if first { main_shown } else { !before.contains(f) }).collect();
        let labels: HashSet<String> = now.beside.iter().map(|b| b.person.label.clone()).collect();
        let gone: Vec<String> = s.windows.keys().filter(|l| !labels.contains(*l)).cloned().collect();
        for l in &gone {
            s.windows.remove(l);
        }
        // Their hub closed (memory short): their page can reach nothing, so it is loaded again once the hub is back, and
        // what it is told waits for that.
        for b in now.beside.iter().filter(|b| b.hub.is_none()) {
            if let Some(w) = s.windows.get_mut(&b.person.label) {
                w.url.clear();
                w.loaded = false;
            }
        }
        let open: Vec<Beside> = now.beside.iter().filter(|b| b.hub.as_ref().is_some_and(|h| s.windows.get(&b.person.label).is_none_or(|w| w.url != h.url))).cloned().collect();
        s.signed_in = now;
        (gone, open, new)
    };
    for l in gone {
        if let Some(w) = app.get_webview_window(&l) {
            let _ = w.destroy();
        }
        state().titles.remove(&l);
        crate::menu::clear_kuraa(app, &l);
        crate::own_windows::close_of(app, &l, None);
    }
    for b in open {
        if let Some(hub) = &b.hub {
            if let Err(e) = open_window(app, &b.person, hub, new.contains(&b.person.folder)) {
                shell::log(app, format!("[tauri] {}’s window: {e}", b.person.name));
            }
        }
    }
    retitle(app);
    refresh_menus(app);
}

/// Each Kuraa window's title said again: who is signed in, or their names, changed.
fn retitle(app: &AppHandle) {
    let titles: Vec<(String, String)> = state().titles.iter().map(|(l, t)| (l.clone(), t.clone())).collect();
    for (l, page) in titles {
        if let Some(w) = app.get_webview_window(&l) {
            let _ = w.set_title(&title(&l, &page));
            crate::window_buttons::place(&w);
        }
    }
}

/// The menu bar's and the icon's menus made again: who is signed in, or which window is in front, changed.
pub fn refresh_menus(app: &AppHandle) {
    if let Ok(menu) = crate::menu::build(app) {
        let _ = app.set_menu(menu);
    }
    crate::tray::refresh(app);
}

/// A Kuraa window came in front: the Accounts menu ticks its person, and the host is told whose it is (their hub kept while
/// memory is short, and started again where it was closed).
pub fn fronted(app: &AppHandle, label: &str) {
    let own = crate::own_windows::is_window(label);
    if label != "main" && !is_window(label) && !own {
        return;
    }
    // One of its own (1016) is its opener's person's; the menu bar's items are its page's.
    let of = crate::own_windows::of(label);
    let (changed, down, people) = {
        let mut s = state();
        let was = s.front.replace(label.to_string());
        let down = s.windows.get(&of).is_some_and(|w| w.url.is_empty());
        if s.signed_in.window.is_none() && was.as_deref() != Some(label) && (own || was.as_deref().is_some_and(crate::own_windows::is_window)) {
            drop(s);
            return refresh_menus(app);
        }
        (was.as_deref() != Some(label), down, s.signed_in.window.is_some())
    };
    if !people {
        return;
    }
    if changed || down {
        let app = app.clone();
        let label = of;
        tauri::async_runtime::spawn(async move {
            if let Err(e) = bring_back(&app, &label).await {
                shell::log(&app, format!("[tauri] the window in front: {e}"));
            }
        });
    }
    if changed {
        refresh_menus(app);
    }
}

/// A window of its own (1016) closed: the one it was of taken as in front, until another is.
pub fn unfronted(app: &AppHandle, label: &str, of: String) {
    {
        let mut s = state();
        s.titles.remove(label);
        if s.front.as_deref() != Some(label) {
            return;
        }
        s.front = Some(of);
    }
    refresh_menus(app);
}

/// Whose a Kuraa window is: the window's person's for the main one, else whoever it is beside them.
fn folder_at(label: &str) -> Option<String> {
    let s = state();
    if label == "main" {
        return s.signed_in.window.as_ref().map(|p| p.folder.clone());
    }
    s.signed_in.beside.iter().find(|b| b.person.label == label).map(|b| b.person.folder.clone())
}

/// The host told whose window is in front: their hub kept while memory is short, and started again where it was closed,
/// their page loaded again at it.
async fn bring_back(app: &AppHandle, label: &str) -> Result<(), String> {
    let folder = folder_at(label).ok_or("No one’s window.")?;
    let host = app.state::<Shared>().inner().clone().host()?;
    let answer = host.ask("front", json!({ "folder": folder })).await?;
    let Some(hub) = self::hub(&answer) else { return Ok(()) };
    let person = state().signed_in.beside.iter().find(|b| b.person.folder == folder).map(|b| b.person.clone());
    match person {
        Some(p) if is_window(label) => open_window(app, &p, &hub, false),
        _ => Ok(()),
    }
}

/// A person's window closed (0479): hidden, they staying signed in and syncing. Someone new who has not said who they are
/// yet (0675) is signed out too, as there is nothing of theirs to keep, their window closed as the host says they are
/// gone; where they were made meanwhile the host refuses, and their window stays hidden, as anyone's.
pub fn closed(app: &AppHandle, label: &str) {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.hide();
    }
    let Some(folder) = state().signed_in.beside.iter().find(|b| b.new && b.person.label == label).map(|b| b.person.folder.clone()) else { return };
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let asked = match app.state::<Shared>().inner().clone().host() {
            Ok(host) => host.ask("signOutNew", json!({ "folder": folder })).await.map(|_| ()),
            Err(e) => Err(e),
        };
        if let Err(e) = asked {
            shell::log(&app, format!("[tauri] someone new’s window closed, not signed out: {e}"));
        }
    });
}

/// The Kuraa window last in front: the main one, or a person's.
pub fn front() -> String {
    state().front.clone().unwrap_or_else(|| "main".into())
}

/// A person's window, made where there is none (out of sight unless `show`), or pointed at their hub where it moved.
fn open_window(app: &AppHandle, person: &Person, hub: &Hub, show: bool) -> Result<(), String> {
    let label = person.label.clone();
    let url = hub.url.as_str();
    let at = Url::parse(&hub.page).map_err(|e| e.to_string())?;
    let _one = MAKING.lock().unwrap_or_else(|e| e.into_inner());
    let window = app.get_webview_window(&label);
    let moved = {
        let mut s = state();
        let had = s.windows.remove(&label);
        let moved = had.as_ref().is_some_and(|w| w.url != url);
        // A page loaded where it is not loaded again: what it is told goes on reaching it.
        let loaded = !moved && window.is_some() && had.as_ref().is_some_and(|w| w.loaded);
        let pending = had.map(|w| w.pending).unwrap_or_default();
        s.windows.insert(label.clone(), Window { origin: at.origin(), url: url.to_string(), loaded, pending });
        moved
    };
    match window {
        Some(w) if moved => w.navigate(at).map_err(|e| e.to_string())?,
        Some(_) => {}
        None => {
            let shell = app.state::<Shared>().inner().clone();
            crate::desktop::kuraa_window(app, &label, WebviewUrl::External(at), show && !shell.hidden).map_err(|e| e.to_string())?;
        }
    }
    if show {
        show_label(app, &label);
    }
    Ok(())
}

/// A window shown and in front; on a Mac, the app back in the Dock.
pub fn show_label(app: &AppHandle, label: &str) {
    if label == "main" {
        return crate::tray::show_window(app);
    }
    let shell = app.state::<Shared>().inner().clone();
    if shell.hidden {
        return;
    }
    #[cfg(target_os = "macos")]
    let _ = app.set_activation_policy(tauri::ActivationPolicy::Regular);
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Whether a person's window is in sight: the app stays in the Dock while one is, the main one hidden.
pub fn any_shown(app: &AppHandle) -> bool {
    app.webview_windows().iter().any(|(l, w)| is_window(l) && w.is_visible().unwrap_or(false))
}

/// The window of someone signed in beside the window's person, by whose a thing says it is (step 3): None where it is
/// the window's person's, or no one's beside them.
pub fn for_tag(tag_said: &str) -> Option<String> {
    let s = state();
    let b = s.signed_in.beside.iter().find(|b| b.person.tag == tag_said)?;
    s.windows.contains_key(&b.person.label).then(|| b.person.label.clone())
}

/// Whose a Kuraa window is, by the tag the system is told whose a thing is by: None for the main one where the device
/// keeps one person alone; refused for a window of no one signed in.
pub fn tag_at(label: &str) -> Result<Option<String>, String> {
    let label = crate::own_windows::of(label);
    let s = state();
    if label == "main" {
        return Ok(s.signed_in.window.as_ref().map(|p| p.tag.clone()));
    }
    s.signed_in.beside.iter().find(|b| b.person.label == label).map(|b| Some(b.person.tag.clone())).ok_or_else(|| "No one’s window.".into())
}

/// Someone's window, shown: the main one where they are in it, else theirs (made where their hub runs and it is not).
pub fn show(app: &AppHandle, folder: &str) {
    let (window, beside) = {
        let s = state();
        (s.signed_in.window.clone(), s.signed_in.beside.iter().find(|b| b.person.folder == folder).cloned())
    };
    if window.is_some_and(|w| w.folder == folder) {
        return crate::tray::show_window(app);
    }
    let Some(b) = beside else { return };
    if app.get_webview_window(&b.person.label).is_some() {
        return show_label(app, &b.person.label);
    }
    if let Some(hub) = &b.hub {
        if let Err(e) = open_window(app, &b.person, hub, true) {
            shell::log(app, format!("[tauri] {}’s window: {e}", b.person.name));
        }
    }
}

/// Tell a window's page something (bridge.ts's handlers): the main one's as the shell does, a person's once loaded.
pub fn emit_to(app: &AppHandle, label: &str, event: &str, value: Value) {
    if crate::own_windows::is_window(label) {
        return crate::own_windows::emit_to(app, label, event, &value);
    }
    if !is_window(label) {
        return app.state::<Shared>().emit(app, event, value);
    }
    let call = format!("window.__kuraaShell&&window.__kuraaShell.emit({},{})", json!(event), value);
    let flush = {
        let mut s = state();
        let Some(w) = s.windows.get_mut(label) else { return };
        w.pending.push(call);
        w.loaded
    };
    if flush {
        flush_to(app, label);
    }
}

/// Tell every window's page something: the device's facts, an update.
pub fn emit_all(app: &AppHandle, event: &str, value: Value) {
    app.state::<Shared>().emit(app, event, value.clone());
    crate::own_windows::emit_all(app, event, &value);
    let labels: Vec<String> = state().windows.keys().cloned().collect();
    for l in labels {
        emit_to(app, &l, event, value.clone());
    }
}

fn flush_to(app: &AppHandle, label: &str) {
    let calls = state().windows.get_mut(label).map(|w| std::mem::take(&mut w.pending)).unwrap_or_default();
    if let Some(w) = app.get_webview_window(label) {
        for c in calls {
            let _ = w.eval(c);
        }
    }
}

/// A person's window's page loading, and loaded: what it is told waits until then.
pub fn loading(label: &str) {
    if let Some(w) = state().windows.get_mut(label) {
        w.loaded = false;
    }
}

pub fn loaded(app: &AppHandle, label: &str) {
    if let Some(w) = state().windows.get_mut(label) {
        w.loaded = true;
    }
    flush_to(app, label);
}

/// Which page an address is in a person's window: the app's own, or their hub's (at its origin alone); nothing else.
pub fn page_of(label: &str, url: &Url) -> Page {
    if shell::is_app_url(url) {
        return Page::App;
    }
    match state().windows.get(label) {
        Some(w) if w.origin == url.origin() => Page::Hub,
        _ => Page::Other,
    }
}

/// Whether a person's window (or a frame in it) may go to an address: their hub's pages, the app's, files their page made.
pub fn may_show(label: &str, url: &Url) -> bool {
    match url.scheme() {
        "about" => true,
        "blob" => Url::parse(url.path()).map(|inner| page_of(label, &inner) != Page::Other).unwrap_or(false),
        _ => page_of(label, url) != Page::Other,
    }
}

/// A person's window's page again, as it was first shown (its page asking how to connect again: `home`).
pub fn again(app: &AppHandle, label: &str) -> Result<(), String> {
    let b = state().signed_in.beside.iter().find(|b| b.person.label == label).cloned().ok_or("They are not signed in.")?;
    let hub = b.hub.ok_or("Their hub is not running.")?;
    let at = Url::parse(&hub.page).map_err(|e| e.to_string())?;
    app.get_webview_window(label).ok_or("No such window.")?.navigate(at).map_err(|e| e.to_string())
}

/// The window's title: the page's, and whose it is where more than one person is signed in.
pub fn title(label: &str, page: &str) -> String {
    let page = if page.is_empty() { "Kuraa" } else { page };
    let mut s = state();
    s.titles.insert(label.to_string(), page.to_string());
    if s.signed_in.beside.is_empty() {
        return page.to_string();
    }
    let of = crate::own_windows::of(label);
    let whose = if is_window(&of) {
        s.signed_in.beside.iter().find(|b| b.person.label == of).map(|b| b.person.name.clone())
    } else {
        s.signed_in.window.as_ref().map(|p| p.name.clone())
    };
    match whose {
        Some(name) => format!("{page} — {name}"),
        None => page.to_string(),
    }
}

/// Everyone signed in, the window's person first, each with their window's label: the menus' lists.
fn everyone() -> Vec<(Person, String)> {
    let s = state();
    let mut out: Vec<(Person, String)> = s.signed_in.window.iter().map(|p| (p.clone(), "main".to_string())).collect();
    out.extend(s.signed_in.beside.iter().map(|b| (b.person.clone(), b.person.label.clone())));
    out
}

/// The Accounts menu (0479): everyone signed in, the person of the window in front ticked, each bringing their window
/// forward; New Window As, with those kept here who may sign in beside them; Sign Out for the window in front. None
/// where the device keeps one person alone.
pub fn submenu(app: &AppHandle) -> tauri::Result<Option<Submenu<Wry>>> {
    let (kept, keeps_people) = {
        let s = state();
        (s.signed_in.kept.clone(), s.signed_in.window.is_some())
    };
    if !keeps_people {
        return Ok(None);
    }
    let front = crate::own_windows::of(&front());
    let mut items: Vec<Box<dyn IsMenuItem<Wry>>> = Vec::new();
    for (p, l) in everyone() {
        items.push(Box::new(CheckMenuItem::with_id(app, format!("{SHOW}{}", p.tag), &p.name, true, l == front, None::<&str>)?));
    }
    items.push(Box::new(PredefinedMenuItem::separator(app)?));
    // Those kept here, then someone new (the welcome's other two ways, in their window).
    let mut also: Vec<Box<dyn IsMenuItem<Wry>>> = Vec::new();
    for p in &kept {
        also.push(Box::new(MenuItem::with_id(app, format!("{ALSO}{}", p.tag), &p.name, true, None::<&str>)?));
    }
    if !also.is_empty() {
        also.push(Box::new(PredefinedMenuItem::separator(app)?));
    }
    // Marked with the system's + so that it does not read as someone named so. Not in the accent colour, as the
    // add-a-workspace row is in the page: a Mac's menu keeps a coloured title's colour on the highlighted row, itself
    // the accent colour, where a template image turns white with the words.
    also.push(Box::new(IconMenuItem::with_id_and_native_icon(app, NEW, S::SOMEONE_NEW, true, Some(NativeIcon::Add), None::<&str>)?));
    let refs: Vec<&dyn IsMenuItem<Wry>> = also.iter().map(|i| i.as_ref()).collect();
    items.push(Box::new(Submenu::with_items(app, S::NEW_WINDOW_AS, true, &refs)?));
    items.push(Box::new(MenuItem::with_id(app, SIGN_OUT, S::SIGN_OUT, true, None::<&str>)?));
    let refs: Vec<&dyn IsMenuItem<Wry>> = items.iter().map(|i| i.as_ref()).collect();
    Ok(Some(Submenu::with_items(app, S::MENU, true, &refs)?))
}

/// The menu bar icon's list: everyone signed in, each opening their window; none where one person is.
pub fn tray_items(app: &AppHandle) -> tauri::Result<Vec<MenuItem<Wry>>> {
    let everyone = everyone();
    if everyone.len() < 2 {
        return Ok(Vec::new());
    }
    everyone.iter().map(|(p, _)| MenuItem::with_id(app, format!("{SHOW}{}", p.tag), &p.name, true, None::<&str>)).collect()
}

/// An item of the Accounts menu (or the icon's list) chosen: true if it was one.
pub fn chose(app: &AppHandle, id: &str) -> bool {
    if let Some(folder) = id.strip_prefix(SHOW).and_then(|t| everyone().into_iter().find(|(p, _)| p.tag == t)).map(|(p, _)| p.folder) {
        show(app, &folder);
        return true;
    }
    if let Some(folder) = id.strip_prefix(ALSO).and_then(|t| state().signed_in.kept.iter().find(|p| p.tag == t).map(|p| p.folder.clone())) {
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            if let Err(e) = sign_in_beside(&app, &folder).await {
                shell::error_box(&app, S::SIGN_IN_FAILED, &e).await;
            }
        });
        return true;
    }
    if id == NEW {
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            if let Err(e) = sign_in_new(&app).await {
                shell::error_box(&app, S::SIGN_IN_FAILED, &e).await;
            }
        });
        return true;
    }
    if id == SIGN_OUT {
        let front = crate::own_windows::of(&front());
        show_label(app, &front);
        // Its page says so meanwhile (saving and syncing every workspace may take a while): covered with Signing out…
        // until it is loaded again for whoever is next, or its window closes; uncovered where it failed.
        emit_to(app, &front, "signing-out", json!(true));
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            if let Err(e) = sign_out(&app, &front).await {
                emit_to(&app, &front, "signing-out", json!(false));
                shell::error_box(&app, S::SIGN_OUT_FAILED, &e).await;
            }
        });
        return true;
    }
    false
}

/// Sign Out for the window in front: its person signed out at once, their workspaces and keys kept (Settings › You's
/// Sign out… asks whether to remove them, 0402). Someone beside the others has their window closed as the host says
/// they are signed out; the window's person, theirs then shows the app's page for whoever uses it next (its welcome).
async fn sign_out(app: &AppHandle, front: &str) -> Result<(), String> {
    let shell = app.state::<Shared>().inner().clone();
    if is_window(front) {
        let folder = folder_at(front).ok_or("No one’s window.")?;
        shell.host()?.ask("signOut", json!({ "folder": folder })).await?;
        return Ok(());
    }
    shell.host()?.ask("signOut", json!({})).await?;
    shell.show_workspaces(app, None, None).await
}

/// Someone kept here signed in beside the others: their hub started, and their window shown.
async fn sign_in_beside(app: &AppHandle, folder: &str) -> Result<(), String> {
    let shell = app.state::<Shared>().inner().clone();
    let host = shell.host()?;
    let started = host.ask("signInAlso", json!({ "folder": folder })).await?;
    let hub = hub(&started).ok_or("The host gave no address.")?;
    let mut person = person(&started).ok_or("The host gave no window.")?;
    if let Some(kept) = state().signed_in.kept.iter().find(|p| p.folder == folder) {
        person.name = kept.name.clone();
    }
    open_window(app, &person, &hub, true)
}

/// Someone new signed in beside the others: their hub started on a folder of its own, and their window shown at its
/// welcome.
async fn sign_in_new(app: &AppHandle) -> Result<(), String> {
    let shell = app.state::<Shared>().inner().clone();
    let host = shell.host()?;
    let started = host.ask("signInNew", json!({})).await?;
    let hub = hub(&started).ok_or("The host gave no address.")?;
    let person = person(&started).ok_or("The host gave no window.")?;
    open_window(app, &person, &hub, true)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Someone as the host says them (person-windows.ts): their tag and window's label ready-made.
    fn said(folder: &str, tag: &str, name: Option<&str>) -> Value {
        json!({ "folder": folder, "name": name, "tag": tag, "window": format!("{PREFIX}{tag}") })
    }

    #[test]
    fn reads_who_is_signed_in_as_the_host_says_it() {
        let page = "http://127.0.0.1:4100/?kuraa-shell=1#kuraa-config=e30";
        let with = |mut v: Value, extra: Value| {
            v.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
            v
        };
        let read_now = read(&json!({
            "window": said("", "first", Some("Ada")),
            "beside": [
                with(said("0123456789abcdef", "0123456789abcdef", Some("Grace")), json!({ "url": "http://127.0.0.1:4100", "page": page })),
                with(said("fedcba9876543210", "fedcba9876543210", None), json!({ "new": true })),
                // What a window's label or a menu's item cannot carry: not shown.
                said("../x", "../x", Some("Eve")),
                json!({ "folder": "00000000000000ab", "name": "Odd", "tag": "00000000000000ab", "window": "main" }),
                with(said("00000000000000aa", "00000000000000aa", Some("Far")), json!({ "url": "https://elsewhere.example", "page": "https://elsewhere.example/" })),
                // A page that is not its hub's: no window for it.
                with(said("00000000000000ac", "00000000000000ac", Some("Moved")), json!({ "url": "http://127.0.0.1:4100", "page": "http://127.0.0.1:4200/" }))
            ],
            "kept": [said("1111111111111111", "1111111111111111", Some("Bo")), { "name": "No folder" }]
        }));
        assert_eq!(read_now.window, Some(Person { folder: "".into(), name: "Ada".into(), tag: "first".into(), label: "person-first".into() }));
        assert_eq!(read_now.beside.len(), 4);
        assert_eq!(read_now.beside[0].hub, Some(Hub { url: "http://127.0.0.1:4100".into(), page: page.into() }));
        assert_eq!(read_now.beside[0].person.label, "person-0123456789abcdef");
        assert_eq!(read_now.beside[1].person.name, S::SOMEONE);
        assert_eq!(read_now.beside[1].hub, None);
        assert!(read_now.beside[1].new && !read_now.beside[0].new);
        // A hub elsewhere is not shown in a window of the app's.
        assert_eq!(read_now.beside[2].hub, None);
        assert_eq!(read_now.beside[3].hub, None);
        assert_eq!(read_now.kept.iter().map(|p| p.tag.as_str()).collect::<Vec<_>>(), vec!["1111111111111111"]);
        assert_eq!(read(&json!(null)), SignedIn::default());
    }

    #[test]
    fn a_persons_window_is_one_of_theirs() {
        assert!(is_window("person-first"));
        assert!(!is_window("main"));
        assert!(plain("first") && plain("0123456789abcdef"));
        assert!(!plain("") && !plain("../x") && !plain("a b") && !plain("é") && !plain(&"a".repeat(65)));
    }

    #[test]
    fn a_persons_page_is_their_hubs_alone() {
        let url = "http://127.0.0.1:4100";
        let at = Url::parse("http://127.0.0.1:4100/?kuraa-shell=1#kuraa-config=e30").unwrap();
        state().windows.insert("person-test".into(), Window { origin: at.origin(), url: url.into(), loaded: false, pending: vec![] });
        assert_eq!(page_of("person-test", &Url::parse("http://127.0.0.1:4100/w/notes").unwrap()), Page::Hub);
        assert_eq!(page_of("person-test", &Url::parse("http://127.0.0.1:4101/").unwrap()), Page::Other);
        assert_eq!(page_of("person-other", &Url::parse("http://127.0.0.1:4100/").unwrap()), Page::Other);
        assert!(may_show("person-test", &Url::parse("about:blank").unwrap()));
        assert!(!may_show("person-test", &Url::parse("https://example.com/").unwrap()));
        state().windows.remove("person-test");
    }
}
