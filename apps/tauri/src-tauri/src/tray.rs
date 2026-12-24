// Kept in the menu bar (decision 0244): on a Mac its menu bar, on Windows the notification area, on Linux the
// system tray where the desktop has one. Off at first; Kuraa's menu (File elsewhere) turns it on, and the icon's
// own menu off again. While it is on:
//
//   - closing the window hides it, and the hub runs on: your workspaces keep syncing, and a browser on this
//     computer keeps working, as Quit (⌘Q, the icon's Quit Kuraa) is what stops it, saving first as ever (0131);
//   - on a Mac, the app leaves the Dock while its window is hidden, and comes back with it;
//   - the icon's menu opens the window, opens your workspaces in the browser you use (the hub's address and access
//     code, kept from one start to the next: src/address.ts), opens Settings, restarts to update once one is
//     downloaded, and may open Kuraa at login, in the menu bar alone (`--background`).
//
// Started again, the app shows its window (0136), so a desktop that shows no tray (GNOME without an extension)
// still has a way back. On Linux the tray needs libayatana-appindicator (or libappindicator), which the tray's crate
// would panic without, and the app is built to abort on a panic: it is offered only where one loads.
use crate::shell::{self, Shared};
use crate::strings::{menu as M, tray as T};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Url, Wry};

/// The tray icon's id.
const ID: &str = "kuraa";
/// The setting's file, with the app's data (code::data_folder): `{ "keep": true }`.
const FILE: &str = "menu-bar.json";
/// What a restart leaves for the next start: whether the window showed (`shown`) or not (`hidden`).
const WINDOW_ENV: &str = "KURAA_WINDOW";
/// The flag a start at login is given: the menu bar alone, no window.
pub const BACKGROUND: &str = "--background";

/// The menu items' ids: `keep` is in the app's menu too.
pub mod ids {
    pub const KEEP: &str = "keep";
    pub const OPEN: &str = "tray-open";
    pub const BROWSER: &str = "tray-browser";
    pub const SETTINGS: &str = "tray-settings";
    pub const LOGIN: &str = "tray-login";
    pub const UPDATES: &str = "tray-updates";
    pub const QUIT: &str = "tray-quit";
}

/// Whether Kuraa is kept in the menu bar, and the items that say so.
pub struct MenuBar {
    /// Where it may be at all (on Linux, where the tray's library loads).
    available: bool,
    /// Out of sight, as tests run the app: kept in the menu bar as ever, but no icon shown there.
    hidden: bool,
    inner: Mutex<Inner>,
}

#[derive(Default)]
struct Inner {
    keep: bool,
    /// The app menu's item.
    app_keep: Option<CheckMenuItem<Wry>>,
    /// The icon's menu's.
    tray_keep: Option<CheckMenuItem<Wry>>,
    login: Option<CheckMenuItem<Wry>>,
    updates: Option<MenuItem<Wry>>,
}

fn file() -> Option<PathBuf> {
    crate::code::data_folder().map(|d| d.join(FILE))
}

/// The setting as kept: off unless it says on.
fn read_keep(text: Option<&str>) -> bool {
    text.and_then(|t| serde_json::from_str::<Value>(t).ok()).and_then(|v| v.get("keep").and_then(Value::as_bool)).unwrap_or(false)
}

fn write_keep(keep: bool) -> Result<(), String> {
    let file = file().ok_or("no data folder")?;
    if let Some(dir) = file.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    std::fs::write(&file, format!("{}\n", json!({ "keep": keep }))).map_err(|e| e.to_string())
}

/// Whether the system can show a tray icon: on Linux, only where the indicator library loads.
fn tray_possible() -> bool {
    #[cfg(target_os = "linux")]
    {
        static LOADS: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
        // As libappindicator-sys looks for them; let go of again (it loads its own).
        *LOADS.get_or_init(|| ["libayatana-appindicator3.so.1", "libappindicator3.so.1"].iter().any(|name| unsafe { libloading::Library::new(name) }.is_ok()))
    }
    #[cfg(not(target_os = "linux"))]
    true
}

/// Whether opening at login may be offered: the person's own data only (with data elsewhere, tests and `pnpm try`, a
/// start at login would open their own instead).
fn login_possible() -> bool {
    std::env::var_os("KURAA_USER_DATA").is_none_or(|d| d.is_empty())
}

impl MenuBar {
    pub fn load(hidden: bool) -> MenuBar {
        let available = tray_possible();
        let keep = available && read_keep(file().and_then(|f| std::fs::read_to_string(f).ok()).as_deref());
        MenuBar { available, hidden, inner: Mutex::new(Inner { keep, ..Inner::default() }) }
    }

    pub fn keep(&self) -> bool {
        self.inner.lock().unwrap().keep
    }

    /// The app menu's item, made by menu.rs.
    pub fn app_item(&self, app: &AppHandle) -> tauri::Result<Option<CheckMenuItem<Wry>>> {
        if !self.available {
            return Ok(None);
        }
        let item = CheckMenuItem::with_id(app, ids::KEEP, T::KEEP, true, self.keep(), None::<&str>)?;
        self.inner.lock().unwrap().app_keep = Some(item.clone());
        Ok(Some(item))
    }

    /// Whether the window starts hidden: kept in the menu bar, and started at login (`--background`), or restarted
    /// (to update) while hidden.
    pub fn starts_hidden(&self, args: &[String]) -> bool {
        self.keep() && starts_hidden(args, std::env::var(WINDOW_ENV).ok().as_deref())
    }
}

/// As the arguments and what a restart left say: a restart's word first, then `--background`.
fn starts_hidden(args: &[String], restarted: Option<&str>) -> bool {
    match restarted {
        Some("hidden") => true,
        Some("shown") => false,
        _ => args.iter().skip(1).any(|a| a == BACKGROUND),
    }
}

fn bar(app: &AppHandle) -> &MenuBar {
    app.state::<MenuBar>().inner()
}

/// The icon, if Kuraa is kept in the menu bar (at start).
pub fn start(app: &AppHandle) {
    if bar(app).keep() {
        if let Err(e) = add_icon(app) {
            shell::log(app, format!("[tauri] the menu bar's icon: {e}"));
        }
    }
}

fn add_icon(app: &AppHandle) -> tauri::Result<()> {
    if bar(app).hidden || app.tray_by_id(ID).is_some() {
        return Ok(());
    }
    let menu = icon_menu(app)?;

    let mut icon = TrayIconBuilder::with_id(ID).tooltip(T::TOOLTIP).menu(&menu);
    // On a Mac a template, which the menu bar colours; elsewhere the app's own icon.
    if cfg!(target_os = "macos") {
        icon = icon.icon(tauri::include_image!("icons/tray.png")).icon_as_template(true);
    } else if let Some(own) = app.default_window_icon() {
        icon = icon.icon(own.clone());
    }
    // Windows: a click opens the window, the menu is the right button's (as its tray icons do). A Mac shows the menu.
    if cfg!(windows) {
        icon = icon.show_menu_on_left_click(false).on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_window(tray.app_handle());
            }
        });
    }
    icon.build(app)?;
    Ok(())
}

/// The icon's menu: everyone signed in where several are (0479), each opening their window; Open, Open in Browser,
/// Settings, Updates, Open at Login, Keep, Quit. Its items that change kept, to change them.
fn icon_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let shell = app.state::<Shared>().inner().clone();
    let item = |id: &str, text: &str| MenuItem::with_id(app, id, text, true, None::<&str>);
    let separator = || PredefinedMenuItem::separator(app);
    let keep = CheckMenuItem::with_id(app, ids::KEEP, T::KEEP, true, true, None::<&str>)?;
    let ready = shell.updates.ready().is_some();
    let updates = item(ids::UPDATES, if ready { T::RESTART_TO_UPDATE } else { M::CHECK_UPDATES })?;
    let menu = Menu::new(app)?;
    let people = crate::people::tray_items(app)?;
    for p in &people {
        menu.append(p)?;
    }
    if !people.is_empty() {
        menu.append(&separator()?)?;
    }
    menu.append_items(&[&item(ids::OPEN, T::OPEN)?, &item(ids::BROWSER, T::OPEN_BROWSER)?, &separator()?, &item(ids::SETTINGS, M::PREFERENCES)?, &updates, &separator()?])?;
    let login = if login_possible() {
        use tauri_plugin_autostart::ManagerExt;
        let on = app.autolaunch().is_enabled().unwrap_or(false);
        let login = CheckMenuItem::with_id(app, ids::LOGIN, T::AT_LOGIN, true, on, None::<&str>)?;
        menu.append(&login)?;
        Some(login)
    } else {
        None
    };
    menu.append_items(&[&keep, &separator()?, &item(ids::QUIT, T::QUIT)?])?;
    let mut inner = bar(app).inner.lock().unwrap();
    inner.tray_keep = Some(keep);
    inner.login = login;
    inner.updates = Some(updates);
    Ok(menu)
}

/// The icon's menu made again, where the icon is: who is signed in changed (0479).
pub fn refresh(app: &AppHandle) {
    let Some(tray) = app.tray_by_id(ID) else { return };
    match icon_menu(app) {
        Ok(menu) => {
            let _ = tray.set_menu(Some(menu));
        }
        Err(e) => shell::log(app, format!("[tauri] the menu bar icon's menu: {e}")),
    }
}

fn remove_icon(app: &AppHandle) {
    // Let go of on the main thread, whoever takes it away: on Linux its drop takes the icon out of GTK, which from
    // another thread (the tests' control) left the main thread stuck, so the window's close after it never came.
    if let Some(icon) = app.remove_tray_by_id(ID) {
        let _ = app.run_on_main_thread(move || drop(icon));
    }
    let mut inner = bar(app).inner.lock().unwrap();
    inner.tray_keep = None;
    inner.login = None;
    inner.updates = None;
}

/// Keep Kuraa in the menu bar, or no longer: kept with the app's data; the icon added or taken away. No longer kept,
/// the window shows (else nothing would), and Kuraa no longer opens at login.
fn set_keep(app: &AppHandle, keep: bool) {
    let bar = bar(app);
    if !bar.available {
        return;
    }
    if let Err(e) = write_keep(keep) {
        shell::log(app, format!("[tauri] could not keep the menu bar setting: {e}"));
    }
    let app_keep = {
        let mut inner = bar.inner.lock().unwrap();
        inner.keep = keep;
        inner.app_keep.clone()
    };
    if let Some(item) = app_keep {
        let _ = item.set_checked(keep);
    }
    shell::log(app, format!("[tauri] {}", if keep { "kept in the menu bar" } else { "no longer kept in the menu bar" }));
    if keep {
        if let Err(e) = add_icon(app) {
            shell::log(app, format!("[tauri] the menu bar's icon: {e}"));
        }
        return;
    }
    remove_icon(app);
    if login_possible() {
        use tauri_plugin_autostart::ManagerExt;
        if app.autolaunch().is_enabled().unwrap_or(false) {
            let _ = app.autolaunch().disable();
        }
    }
    show_window(app);
}

/// Whether Kuraa is kept in the menu bar now: its icon there (out of sight, the setting alone).
pub fn kept(app: &AppHandle) -> bool {
    app.try_state::<MenuBar>().is_some_and(|b| b.keep() && (b.hidden || app.tray_by_id(ID).is_some()))
}

/// The window, shown and in front; on a Mac, the app back in the Dock.
pub fn show_window(app: &AppHandle) {
    let shell = app.state::<Shared>().inner().clone();
    if shell.hidden {
        return;
    }
    #[cfg(target_os = "macos")]
    let _ = app.set_activation_policy(tauri::ActivationPolicy::Regular);
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// The window closed, while kept in the menu bar: hidden instead, the hub running on. False if not kept (it quits).
pub fn hide_instead(app: &AppHandle) -> bool {
    if !kept(app) {
        return false;
    }
    hide_window(app);
    true
}

fn hide_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.hide();
    }
    settle(app);
}

/// Out of the Dock and the app switcher, as menu bar apps are, while no window is in sight: the main one hidden, no
/// person's (0479) shown, nor one of its own (1016).
pub fn settle(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    if kept(app) && !app.get_webview_window("main").is_some_and(|w| w.is_visible().unwrap_or(true)) && !crate::people::any_shown(app) && !crate::own_windows::any_shown(app) {
        let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
    }
    #[cfg(not(target_os = "macos"))]
    let _ = app;
}

/// Started hidden (at login): out of the Dock from the first.
pub fn started_hidden(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
    shell::log(app, "[tauri] started in the menu bar, the window hidden");
}

/// An update downloaded: the icon's menu offers to restart to it.
pub fn update_ready(app: &AppHandle) {
    let Some(bar) = app.try_state::<MenuBar>() else { return };
    let item = bar.inner.lock().unwrap().updates.clone();
    if let Some(item) = item {
        let _ = item.set_text(T::RESTART_TO_UPDATE);
    }
}

/// Before the app starts again (to update): the next start shows the window as this one does now.
pub fn before_restart(app: &AppHandle) {
    let shown = app.get_webview_window("main").is_some_and(|w| w.is_visible().unwrap_or(true));
    // Set as the app goes, its host stopped: read by the next start alone.
    std::env::set_var(WINDOW_ENV, if shown { "shown" } else { "hidden" });
}

/// The browser's address for your workspaces: the hub's, with a code good once and for a minute in the link's fragment
/// (`#once=…`, 0976), which the page trades for the hub's access code at once and takes out of the address bar
/// (apps/web/src/shell.ts). Never the access code itself: what starts a browser has the address on its command line
/// (`open` on a Mac, `xdg-open` and then the browser on Linux, for as long as it runs; the browser on Windows), which
/// every account on the computer can read; in the fragment it is never sent with the request (0613 L23).
fn browser_link(url: &str, code: &str) -> Result<Url, String> {
    let mut link = Url::parse(&format!("{}/", url.trim_end_matches('/'))).map_err(|e| e.to_string())?;
    let fragment = url::form_urlencoded::Serializer::new(String::new()).append_pair("once", code).finish();
    link.set_fragment(Some(&fragment));
    Ok(link)
}

/// Your workspaces in a browser: the default one (`with` None), or the browser at that path (the page's Open in Your
/// Browser, where the window's engine is too old for it: 0848, browsers.rs). The hub is started first, then asked for a
/// code good once (0976: the host's `once`).
pub async fn open_in_browser(app: &AppHandle, with: Option<String>) -> Result<(), String> {
    let shell = app.state::<Shared>().inner().clone();
    shell.start_hub(app).await?;
    let once = shell.host()?.ask("once", json!({})).await?;
    let url = once["url"].as_str().ok_or("The host gave no address.")?;
    let code = once["code"].as_str().filter(|c| !c.is_empty()).ok_or("The host gave no code to open it with.")?;
    let link = browser_link(url, code)?;
    use tauri_plugin_opener::OpenerExt;
    app.opener().open_url(link.as_str(), with).map_err(|e| e.to_string())
}

fn set_login(app: &AppHandle) -> Result<bool, String> {
    use tauri_plugin_autostart::ManagerExt;
    let launch = app.autolaunch();
    let on = !launch.is_enabled().unwrap_or(false);
    if on { launch.enable() } else { launch.disable() }.map_err(|e| e.to_string())?;
    shell::log(app, format!("[tauri] {}", if on { "opens at login, in the menu bar" } else { "no longer opens at login" }));
    Ok(on)
}

/// An item of the icon's menu (or the app menu's Keep) chosen: true if it was one.
pub fn chose(app: &AppHandle, id: &str) -> bool {
    let shell = app.state::<Shared>().inner().clone();
    let app = app.clone();
    match id {
        ids::KEEP => set_keep(&app, !bar(&app).keep()),
        ids::OPEN => show_window(&app),
        ids::BROWSER => {
            tauri::async_runtime::spawn(async move {
                if let Err(e) = open_in_browser(&app, None).await {
                    shell::error_box(&app, T::BROWSER_FAILED, &e).await;
                }
            });
        }
        ids::SETTINGS => {
            show_window(&app);
            tauri::async_runtime::spawn(async move { shell.show_preferences(&app).await });
        }
        ids::UPDATES => {
            if shell.updates.ready().is_some() {
                shell.restart_to_update(&app);
            } else {
                // Its window is the main one's child: the main one shows first.
                show_window(&app);
                tauri::async_runtime::spawn(async move { shell::show_updates(&app).await });
            }
        }
        ids::LOGIN => {
            let result = set_login(&app);
            let item = bar(&app).inner.lock().unwrap().login.clone();
            // The item as it stands (the menu ticked it as it was chosen, whether or not that took).
            let on = {
                use tauri_plugin_autostart::ManagerExt;
                app.autolaunch().is_enabled().unwrap_or(false)
            };
            if let Some(item) = item {
                let _ = item.set_checked(on);
            }
            if let Err(e) = result {
                tauri::async_runtime::spawn(async move { shell::error_box(&app, T::LOGIN_FAILED, &e).await });
            }
        }
        ids::QUIT => app.exit(0),
        _ => return false,
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn off_unless_the_file_says_on() {
        assert!(!read_keep(None));
        assert!(!read_keep(Some("")));
        assert!(!read_keep(Some("not json")));
        assert!(!read_keep(Some(r#"{"keep":"yes"}"#)));
        assert!(!read_keep(Some(r#"{"keep":false}"#)));
        assert!(read_keep(Some(r#"{"keep":true}"#)));
    }

    #[test]
    fn hidden_at_login_and_as_a_restart_left_it() {
        let args = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert!(!starts_hidden(&args(&["Kuraa"]), None));
        assert!(starts_hidden(&args(&["Kuraa", "--background"]), None));
        // The program's own name is no flag.
        assert!(!starts_hidden(&args(&["--background"]), None));
        // A restart shows the window as it was, whatever the flags.
        assert!(!starts_hidden(&args(&["Kuraa", "--background"]), Some("shown")));
        assert!(starts_hidden(&args(&["Kuraa"]), Some("hidden")));
        assert!(starts_hidden(&args(&["Kuraa", "--background"]), Some("")));
    }

    #[test]
    fn the_browser_gets_the_hubs_page_with_a_code_good_once_never_the_access_code() {
        let link = browser_link("http://127.0.0.1:4321", "a+b/c=").unwrap();
        // In the fragment, under a name of its own (0976): the page trades it; `#token=` is the access code's alone.
        assert_eq!(link.as_str(), "http://127.0.0.1:4321/#once=a%2Bb%2Fc%3D");
        assert!(!link.as_str().contains("token"));
        assert_eq!(browser_link("http://127.0.0.1:4321/", "t").unwrap().as_str(), "http://127.0.0.1:4321/#once=t");
    }
}
