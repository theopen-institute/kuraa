// Several people signed in at once (0479, step 4): a window for each person signed in beside the window's person
// (`person-<tag>`), on their own hub's address and access code, and the lists of everyone signed in in the menu bar's
// Accounts menu and the menu bar icon's menu. The main window stays the window's person's: the app's address, whoever is
// in it (step 2). The host says who is signed in as it changes (its `people` event, from DeviceHub): a window is opened
// out of sight for each person beside, shown when they are chosen, hidden when closed (they stay signed in, syncing),
// and closed when they sign out. Notifications and links that say whose they are (step 3) go to their person's window.
use crate::shell::{self, Page, Shared};
use crate::strings::people as S;
use base64::Engine;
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

/// Someone kept on this device: their folder (`""` the first person's) and their name.
#[derive(Clone, Debug, PartialEq, Default)]
pub struct Person {
    pub folder: String,
    pub name: String,
}

/// Someone signed in beside the window's person, with their hub's address and access code while it runs.
#[derive(Clone, Debug, PartialEq)]
pub struct Beside {
    pub person: Person,
    pub hub: Option<(String, String)>,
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

/// A person's folder as the host gives it: the first person's (`""`), or sixteen hexadecimal digits.
fn folder_ok(folder: &str) -> bool {
    folder.is_empty() || (folder.len() == 16 && folder.bytes().all(|b| b.is_ascii_hexdigit()))
}

/// Whose a thing is, as the system is told (step 3, `personTag`): the folder, the first person's `first`.
pub fn tag(folder: &str) -> &str {
    if folder.is_empty() {
        "first"
    } else {
        folder
    }
}

/// A folder by its tag.
fn folder_of(tag: &str) -> Option<String> {
    match tag {
        "first" => Some(String::new()),
        t if folder_ok(t) => Some(t.to_string()),
        _ => None,
    }
}

/// A person's window's label.
pub fn label(folder: &str) -> String {
    format!("{PREFIX}{}", tag(folder))
}

/// Whether a window is a person's (beside the window's person).
pub fn is_window(label: &str) -> bool {
    label.starts_with(PREFIX)
}

fn person(v: &Value) -> Option<Person> {
    let folder = v.get("folder")?.as_str()?;
    if !folder_ok(folder) {
        return None;
    }
    let name = v.get("name").and_then(Value::as_str).map(str::trim).filter(|n| !n.is_empty()).unwrap_or(S::SOMEONE);
    Some(Person { folder: folder.into(), name: name.into() })
}

/// Who is signed in, as the host's `people` event (and op) says it: only what can be shown, a hub only on this computer.
pub fn read(message: &Value) -> SignedIn {
    let list = |k: &str| message.get(k).and_then(Value::as_array).cloned().unwrap_or_default();
    let beside = list("beside")
        .iter()
        .filter_map(|b| {
            let person = person(b)?;
            let hub = match (b.get("url").and_then(Value::as_str), b.get("token").and_then(Value::as_str)) {
                (Some(u), Some(t)) if u.starts_with("http://127.0.0.1:") => Some((u.to_string(), t.to_string())),
                _ => None,
            };
            Some(Beside { person, hub, new: b.get("new").and_then(Value::as_bool).unwrap_or(false) })
        })
        .collect();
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
        let labels: HashSet<String> = now.beside.iter().map(|b| label(&b.person.folder)).collect();
        let gone: Vec<String> = s.windows.keys().filter(|l| !labels.contains(*l)).cloned().collect();
        for l in &gone {
            s.windows.remove(l);
        }
        // Their hub closed (memory short): their page can reach nothing, so it is loaded again once the hub is back, and
        // what it is told waits for that.
        for b in now.beside.iter().filter(|b| b.hub.is_none()) {
            if let Some(w) = s.windows.get_mut(&label(&b.person.folder)) {
                w.url.clear();
                w.loaded = false;
            }
        }
        let open: Vec<Beside> = now.beside.iter().filter(|b| b.hub.as_ref().is_some_and(|(u, _)| s.windows.get(&label(&b.person.folder)).is_none_or(|w| &w.url != u))).cloned().collect();
        s.signed_in = now;
        (gone, open, new)
    };
    for l in gone {
        if let Some(w) = app.get_webview_window(&l) {
            let _ = w.destroy();
        }
        state().titles.remove(&l);
        crate::menu::clear_kuraa(app, &l);
    }
    for b in open {
        if let Some((url, token)) = &b.hub {
            if let Err(e) = open_window(app, &b.person, url, token, new.contains(&b.person.folder)) {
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
    if label != "main" && !is_window(label) {
        return;
    }
    let (changed, down, people) = {
        let mut s = state();
        let was = s.front.replace(label.to_string());
        let down = s.windows.get(label).is_some_and(|w| w.url.is_empty());
        (was.as_deref() != Some(label), down, s.signed_in.window.is_some())
    };
    if !people {
        return;
    }
    if changed || down {
        let app = app.clone();
        let label = label.to_string();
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

/// Whose a Kuraa window is: the window's person's for the main one, else whoever it is beside them.
fn folder_at(label: &str) -> Option<String> {
    if label == "main" {
        return state().signed_in.window.as_ref().map(|p| p.folder.clone());
    }
    label.strip_prefix(PREFIX).and_then(folder_of)
}

/// The host told whose window is in front: their hub kept while memory is short, and started again where it was closed,
/// their page loaded again at it.
async fn bring_back(app: &AppHandle, label: &str) -> Result<(), String> {
    let folder = folder_at(label).ok_or("No one’s window.")?;
    let host = app.state::<Shared>().inner().clone().host()?;
    let hub = host.ask("front", json!({ "folder": folder })).await?;
    let Some(url) = hub["url"].as_str() else { return Ok(()) };
    let token = hub["token"].as_str().unwrap_or_default();
    let person = state().signed_in.beside.iter().find(|b| b.person.folder == folder).map(|b| b.person.clone());
    match person {
        Some(p) if is_window(label) => open_window(app, &p, url, token, false),
        _ => Ok(()),
    }
}

/// The Kuraa window last in front: the main one, or a person's.
pub fn front() -> String {
    state().front.clone().unwrap_or_else(|| "main".into())
}

/// The address a person's window loads: their hub's page, told its connection as the main window's is (shell.rs).
fn page_at(url: &str, token: &str) -> Result<Url, String> {
    let mut at = Url::parse(&format!("{}/", url.trim_end_matches('/'))).map_err(|e| e.to_string())?;
    at.query_pairs_mut().append_pair("kuraa-shell", "1");
    let config = json!({ "hostUrl": url, "token": token, "name": "", "email": "", "managesHost": true });
    at.set_fragment(Some(&format!("kuraa-config={}", base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(config.to_string()))));
    Ok(at)
}

/// A person's window, made where there is none (out of sight unless `show`), or pointed at their hub where it moved.
fn open_window(app: &AppHandle, person: &Person, url: &str, token: &str, show: bool) -> Result<(), String> {
    let label = label(&person.folder);
    let at = page_at(url, token)?;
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
    let b = s.signed_in.beside.iter().find(|b| tag(&b.person.folder) == tag_said)?;
    let label = label(&b.person.folder);
    s.windows.contains_key(&label).then_some(label)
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
    let label = label(folder);
    if app.get_webview_window(&label).is_some() {
        return show_label(app, &label);
    }
    if let Some((url, token)) = &b.hub {
        if let Err(e) = open_window(app, &b.person, url, token, true) {
            shell::log(app, format!("[tauri] {}’s window: {e}", b.person.name));
        }
    }
}

/// Tell a window's page something (bridge.ts's handlers): the main one's as the shell does, a person's once loaded.
pub fn emit_to(app: &AppHandle, label: &str, event: &str, value: Value) {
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
    let folder = label.strip_prefix(PREFIX).and_then(folder_of).ok_or("No such window.")?;
    let b = state().signed_in.beside.iter().find(|b| b.person.folder == folder).cloned().ok_or("They are not signed in.")?;
    let (url, token) = b.hub.ok_or("Their hub is not running.")?;
    let at = page_at(&url, &token)?;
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
    let whose = if is_window(label) {
        s.signed_in.beside.iter().find(|b| self::label(&b.person.folder) == label).map(|b| b.person.name.clone())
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
    out.extend(s.signed_in.beside.iter().map(|b| (b.person.clone(), label(&b.person.folder))));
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
    let front = front();
    let mut items: Vec<Box<dyn IsMenuItem<Wry>>> = Vec::new();
    for (p, l) in everyone() {
        items.push(Box::new(CheckMenuItem::with_id(app, format!("{SHOW}{}", tag(&p.folder)), &p.name, true, l == front, None::<&str>)?));
    }
    items.push(Box::new(PredefinedMenuItem::separator(app)?));
    // Those kept here, then someone new (the welcome's other two ways, in their window).
    let mut also: Vec<Box<dyn IsMenuItem<Wry>>> = Vec::new();
    for p in &kept {
        also.push(Box::new(MenuItem::with_id(app, format!("{ALSO}{}", tag(&p.folder)), &p.name, true, None::<&str>)?));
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
    everyone.iter().map(|(p, _)| MenuItem::with_id(app, format!("{SHOW}{}", tag(&p.folder)), &p.name, true, None::<&str>)).collect()
}

/// An item of the Accounts menu (or the icon's list) chosen: true if it was one.
pub fn chose(app: &AppHandle, id: &str) -> bool {
    if let Some(folder) = id.strip_prefix(SHOW).and_then(folder_of) {
        show(app, &folder);
        return true;
    }
    if let Some(folder) = id.strip_prefix(ALSO).and_then(folder_of) {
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
        let front = front();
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
    let url = started["url"].as_str().ok_or("The host gave no address.")?;
    let token = started["token"].as_str().unwrap_or_default();
    let name = state().signed_in.kept.iter().find(|p| p.folder == folder).map(|p| p.name.clone()).unwrap_or_else(|| S::SOMEONE.into());
    open_window(app, &Person { folder: folder.into(), name }, url, token, true)
}

/// Someone new signed in beside the others: their hub started on a folder of its own, and their window shown at its
/// welcome.
async fn sign_in_new(app: &AppHandle) -> Result<(), String> {
    let shell = app.state::<Shared>().inner().clone();
    let host = shell.host()?;
    let started = host.ask("signInNew", json!({})).await?;
    let folder = started["folder"].as_str().ok_or("The host gave no folder.")?;
    let url = started["url"].as_str().ok_or("The host gave no address.")?;
    let token = started["token"].as_str().unwrap_or_default();
    open_window(app, &Person { folder: folder.into(), name: S::SOMEONE.into() }, url, token, true)
}

#[cfg(test)]
mod tests {
    use super::*;
    /// The scheme's strings (0613 2G): one fixture, which the host's and the iPhone app's tests read too.
    fn apple_ids() -> serde_json::Value {
        serde_json::from_str(include_str!("../../../../fixtures/platform/apple-ids.json")).unwrap()
    }

    #[test]
    fn a_person_is_told_the_system_by_the_tag_the_host_gives_them() {
        for c in apple_ids()["personTag"].as_array().unwrap() {
            let (folder, said) = (c["folder"].as_str().unwrap(), c["tag"].as_str().unwrap());
            assert_eq!(tag(folder), said);
            assert_eq!(folder_of(said).as_deref(), Some(folder));
        }
    }

    #[test]
    fn reads_who_is_signed_in_as_the_host_says_it() {
        let said = read(&json!({
            "window": { "folder": "", "name": "Ada" },
            "beside": [
                { "folder": "0123456789abcdef", "name": "Grace", "url": "http://127.0.0.1:4100", "token": "t" },
                { "folder": "fedcba9876543210", "name": null, "new": true },
                { "folder": "../x", "name": "Eve" },
                { "folder": "00000000000000aa", "name": "Far", "url": "https://elsewhere.example", "token": "t" }
            ],
            "kept": [{ "folder": "1111111111111111", "name": "Bo" }, { "name": "No folder" }]
        }));
        assert_eq!(said.window, Some(Person { folder: "".into(), name: "Ada".into() }));
        assert_eq!(said.beside.len(), 3);
        assert_eq!(said.beside[0].hub, Some(("http://127.0.0.1:4100".into(), "t".into())));
        assert_eq!(said.beside[1].person.name, S::SOMEONE);
        assert_eq!(said.beside[1].hub, None);
        assert!(said.beside[1].new && !said.beside[0].new);
        // A hub elsewhere is not shown in a window of the app's.
        assert_eq!(said.beside[2].hub, None);
        assert_eq!(said.kept, vec![Person { folder: "1111111111111111".into(), name: "Bo".into() }]);
        assert_eq!(read(&json!(null)), SignedIn::default());
    }

    #[test]
    fn names_a_persons_window_by_their_tag() {
        assert_eq!(label(""), "person-first");
        assert_eq!(label("0123456789abcdef"), "person-0123456789abcdef");
        assert!(is_window("person-first"));
        assert!(!is_window("main"));
        assert_eq!(folder_of("first"), Some(String::new()));
        assert_eq!(folder_of("0123456789abcdef"), Some("0123456789abcdef".into()));
        assert_eq!(folder_of("../x"), None);
    }

    #[test]
    fn a_persons_page_is_their_hubs_alone() {
        let url = "http://127.0.0.1:4100";
        let at = page_at(url, "t").unwrap();
        state().windows.insert("person-test".into(), Window { origin: at.origin(), url: url.into(), loaded: false, pending: vec![] });
        assert_eq!(page_of("person-test", &Url::parse("http://127.0.0.1:4100/w/notes").unwrap()), Page::Hub);
        assert_eq!(page_of("person-test", &Url::parse("http://127.0.0.1:4101/").unwrap()), Page::Other);
        assert_eq!(page_of("person-other", &Url::parse("http://127.0.0.1:4100/").unwrap()), Page::Other);
        assert!(may_show("person-test", &Url::parse("about:blank").unwrap()));
        assert!(!may_show("person-test", &Url::parse("https://example.com/").unwrap()));
        state().windows.remove("person-test");
        assert!(at.fragment().unwrap().starts_with("kuraa-config="));
    }
}
