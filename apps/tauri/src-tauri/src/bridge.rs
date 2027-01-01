// The shell's side of the ShellBridge (core/client/src/shell.ts), which
// bridge.ts offers the page as window.kuraa: the commands it calls. Each answers
// only the pages it is for (as the Electron app's answered only its own pages):
// the app's own and this app's hub's; a joined host's page (not this app's code)
// may only go back (leave, home), set the window's title, ask the spell checker (not add to its dictionary)
// and the system's voices. The capabilities (capabilities/) say the same to Tauri.
use crate::shell::{self, Page, Shared};
use crate::speech;
use crate::spelling;
use crate::strings as S;
use serde_json::{json, Value};
use tauri::{AppHandle, LogicalSize, Manager, Webview};

fn page(app: &AppHandle, webview: &Webview) -> Page {
    match webview.url() {
        Ok(url) => page_at(app, &crate::own_windows::of(webview.label()), &url),
        Err(_) => Page::Other,
    }
}

/// Which page an address is in a window: the main one, a person's, or (1016) one of these's own, by the one it is of.
pub fn page_at(app: &AppHandle, of: &str, url: &tauri::Url) -> Page {
    // A person's window (0479): their hub's page alone, at its own port.
    if crate::people::is_window(of) {
        return crate::people::page_of(of, url);
    }
    // One closed as it asked is no one's.
    if crate::own_windows::is_window(of) {
        return Page::Other;
    }
    app.state::<Shared>().page_of(url)
}

/// What the app offers of the platform's services (0369), each at the version it offers, `major.minor` (each service a
/// point of its own, 0403: feature-kit's POINTS `platform.…`): put in each page before bridge.js (main.rs), which gives
/// it the page as window.kuraa.platform.
/// The page makes its catalog from it; a service named here is asked through the commands below.
pub fn platform_report() -> Value {
    let mut report = serde_json::Map::new();
    if spelling::offered() {
        report.insert("spelling".into(), json!("1.0"));
    }
    // 1.1: the app's own player too (0695), where it has one; 1.2: it asks the host for its voices itself (0811).
    if speech::offered() {
        report.insert("speech".into(), json!(if crate::player::offered() { "1.2" } else { "1.0" }));
    }
    // The app's menu bar, on every system it runs on (0369, step 4): Kuraa's items in it, beside the app's own.
    report.insert("menuBar".into(), json!("1.1"));
    // The device's power and network, as its system says them (0389).
    if crate::device::offered() {
        report.insert("device".into(), json!("1.0"));
    }
    // A Mac's trackpad, felt under a finger (0369, step 4).
    if crate::haptics::offered() {
        report.insert("haptics".into(), json!("1.0"));
    }
    // The system's own menus for the page's, where they say when they close (0369, step 4).
    if crate::menu::popup_offered() {
        report.insert("popupMenus".into(), json!("1.3"));
    }
    // Links to Kuraa from other apps (0391, step 2).
    report.insert("links".into(), json!("1.0"));
    // Files dragged out of the page into other apps (0469), where the webview's drags can be given them: a Mac's.
    if crate::drag_out::offered() {
        report.insert("dragOut".into(), json!("1.0"));
    }
    // The system's notifications (0391), from the app as it is bundled.
    if crate::notifications::offered() {
        report.insert("notify".into(), json!("1.5"));
    }
    // The system's search (0391, step 3), for the host: the page is never given it (its side is the host's).
    if crate::spotlight::offered() {
        report.insert("searchIndex".into(), json!("1.1"));
    }
    // The system's key store (0391, step 4), for the host's credentials; 1.1: the identity's key given once the person
    // says it is them (0578: `unlock`).
    if crate::keystore::offered() {
        report.insert("keyStore".into(), json!("1.3"));
    }
    // The system's Trash (0545), for the host: a workspace's folder put there as it is deleted.
    if crate::trash::offered() {
        report.insert("trash".into(), json!("1.0"));
    }
    // Bookmarks of folders (0700), for the host: a workspace's folder found again after it was moved or renamed.
    if crate::bookmarks::offered() {
        report.insert("bookmarks".into(), json!("1.0"));
    }
    // A folder by the system's dialog (choose_folder), for the host on this computer: bridge.ts tells only its own pages.
    report.insert("pick".into(), json!("1.0"));
    Value::Object(report)
}

/// What the app's own host asks of the platform (0391: the platform for the host), as the page's calls are answered:
/// only the host's side of what the app offers.
pub async fn host_call(app: &AppHandle, service: &str, method: &str, args: Vec<Value>) -> Result<Value, String> {
    match (service, method) {
        ("notify", "show") if crate::notifications::offered() => Ok(json!(crate::notifications::show(app, args.into_iter().next().unwrap_or(Value::Null)).await)),
        ("notify", "allow") if crate::notifications::offered() => Ok(json!(crate::notifications::allow().await)),
        ("notify", "withdraw") => {
            let tag = args.first().and_then(Value::as_str).unwrap_or_default();
            crate::notifications::withdraw(tag, crate::spotlight::person_of(args.get(1)));
            Ok(Value::Null)
        }
        ("notify", "badge") => {
            crate::notifications::badge(args.first().and_then(Value::as_u64).unwrap_or(0));
            Ok(Value::Null)
        }
        ("notify", "clear") => {
            crate::notifications::clear(args.first().and_then(Value::as_str).filter(|p| !p.is_empty()).map(String::from));
            Ok(Value::Null)
        }
        ("searchIndex", _) => crate::spotlight::call(method, args).await,
        ("keyStore", _) => crate::keystore::call(method, args).await,
        ("trash", _) => crate::trash::call(method, args).await,
        ("bookmarks", _) if crate::bookmarks::offered() => crate::bookmarks::call(method, args).await,
        _ => Err(format!("The app gives its host no {service}.{method}.")),
    }
}

/// Only from the main window's pages (or a person's window's, 0479: their hub's), and those of `allowed`.
fn only(app: &AppHandle, webview: &Webview, allowed: &[Page]) -> Result<(), String> {
    let label = webview.label();
    if (label == "main" || crate::people::is_window(label) || crate::own_windows::is_window(label)) && allowed.contains(&page(app, webview)) {
        Ok(())
    } else {
        Err(S::errors::NOT_ALLOWED.into())
    }
}

const OWN: &[Page] = &[Page::App, Page::Hub];
const ANY: &[Page] = &[Page::App, Page::Hub, Page::Joined];

/// Open a folder (the launcher's Open folder…).
#[tauri::command]
pub async fn open_folder(app: AppHandle, webview: Webview) -> Result<(), String> {
    only(&app, &webview, OWN)?;
    let shell = app.state::<Shared>().inner().clone();
    shell.pick_folder(&app).await;
    Ok(())
}


/// Back to the launcher, this app's hub stopped.
#[tauri::command]
pub async fn leave(app: AppHandle, webview: Webview) -> Result<(), String> {
    only(&app, &webview, ANY)?;
    // Not from a person's window (0479), nor one of its own (1016): it stops every hub.
    if webview.label() != "main" {
        return Err(S::errors::NOT_ALLOWED.into());
    }
    let shell = app.state::<Shared>().inner().clone();
    shell.leave(&app).await
}

/// This app's own workspaces (from the launcher; also how the client connects again).
#[tauri::command]
pub async fn home(app: AppHandle, webview: Webview) -> Result<(), String> {
    only(&app, &webview, ANY)?;
    // One of its own (1016), its hub's access code no longer good: closed, as the window it is of connects again.
    if crate::own_windows::is_window(webview.label()) {
        return webview.window().destroy().map_err(|e| e.to_string());
    }
    // A person's window (0479): their hub's page again.
    if crate::people::is_window(webview.label()) {
        return crate::people::again(&app, webview.label());
    }
    let shell = app.state::<Shared>().inner().clone();
    shell.show_workspaces(&app, None, None).await
}

/// A folder picked with the system's dialog, or None: to open as a workspace, for new workspaces, or for packages and tools.
#[tauri::command]
pub async fn choose_folder(app: AppHandle, webview: Webview, purpose: Option<String>) -> Result<Option<String>, String> {
    only(&app, &webview, OWN)?;
    let title = match purpose.as_deref() {
        Some("data") => S::folder::WHERE_DATA,
        Some("workspaces") => S::folder::WHERE_NEW,
        _ => S::folder::CHOOSE,
    };
    Ok(shell::choose_folder(&app, title).await)
}

/// What `open_in_browser` answers where a Mac has no browser but Safari: the page then says to install one (0848).
pub const NO_OTHER_BROWSER: &str = "no-other-browser";

/// Your workspaces in a browser other than the system's engine, from the page that says it is too old for Kuraa (0848:
/// unsupported.js): the menu bar icon's Open in Browser, in a browser of its own (browsers.rs). The main window's page
/// alone: a person's window beside it (0479) is their hub's, which the icon's item does not open either.
#[tauri::command]
pub async fn open_in_browser(app: AppHandle, webview: Webview) -> Result<(), String> {
    only(&app, &webview, &[Page::Hub])?;
    if webview.label() != "main" {
        return Err(S::errors::NOT_ALLOWED.into());
    }
    let with = crate::browsers::not_the_system_engine().map_err(|()| NO_OTHER_BROWSER.to_string())?;
    crate::tray::open_in_browser(&app, with).await
}

/// A document in a window of its own (1016), from the page of a window at this app's hub: the same hub's page, told in
/// its address what to show. Async, as a window made on the main thread while a command holds it would wait for itself.
#[tauri::command]
pub async fn open_window(app: AppHandle, webview: Webview, page: String, opens: Value) -> Result<(), String> {
    only(&app, &webview, &[Page::Hub])?;
    crate::own_windows::open(&app, webview.label(), &page, opens)
}

/// The windows of its own this window's person had as the app last quit (1137), as their page opened them: given once,
/// to a window in sight.
#[tauri::command]
pub async fn windows_before(app: AppHandle, webview: Webview) -> Result<Vec<Value>, String> {
    only(&app, &webview, &[Page::Hub])?;
    Ok(crate::own_windows::before(&app, webview.label()))
}

/// What a window of its own shows now (1137), said by its page: what it is opened with as the app next starts.
#[tauri::command]
pub async fn window_shows(app: AppHandle, webview: Webview, opens: Value) -> Result<(), String> {
    only(&app, &webview, &[Page::Hub])?;
    crate::own_windows::shows(&app, webview.label(), opens);
    Ok(())
}

/// An update downloaded, if one is, as { version, notes, text, earlier } (where its release notes are, the notes, or
/// null, and the notes of the releases since the code running, 0296): the page asks when it starts.
#[tauri::command]
pub fn update_ready(app: AppHandle, webview: Webview) -> Result<Option<Value>, String> {
    only(&app, &webview, OWN)?;
    Ok(app.state::<Shared>().updates.ready_about())
}

/// An update held for servers it would leave behind (0293), if one is, as { version, servers, notes, text, earlier }: the page
/// asks when it starts.
#[tauri::command]
pub fn update_held(app: AppHandle, webview: Webview) -> Result<Option<Value>, String> {
    only(&app, &webview, OWN)?;
    Ok(app.state::<Shared>().updates.held().map(|s| json!({ "version": s["version"], "servers": s["servers"], "notes": s["notes"], "text": s["text"], "earlier": s["earlier"] })))
}

/// Update Anyway (0293): the update held for servers it would leave behind, downloaded now.
#[tauri::command]
pub fn update_anyway(app: AppHandle, webview: Webview) -> Result<(), String> {
    only(&app, &webview, OWN)?;
    let app = app.clone();
    tauri::async_runtime::spawn(async move { app.state::<Shared>().updates.anyway(&app).await });
    Ok(())
}

/// Save everything, quit, put the update in place and start again.
#[tauri::command]
pub fn restart_to_update(app: AppHandle, webview: Webview) -> Result<(), String> {
    only(&app, &webview, OWN)?;
    let shell = app.state::<Shared>().inner().clone();
    shell.restart_to_update(&app);
    Ok(())
}

/// Save everything, quit and start again: Restart Kuraa, a component removed still in use until then (0900).
#[tauri::command]
pub fn restart_app(app: AppHandle, webview: Webview) -> Result<(), String> {
    only(&app, &webview, OWN)?;
    let shell = app.state::<Shared>().inner().clone();
    shell.restart_app(&app);
    Ok(())
}

/// The host started again, the window kept (0944 §5): components updated or removed put in place. Answers once its hub
/// has started again.
#[tauri::command]
pub async fn restart_host(app: AppHandle, webview: Webview) -> Result<(), String> {
    only(&app, &webview, OWN)?;
    let shell = app.state::<Shared>().inner().clone();
    shell.restart_host(&app).await
}

/// A misspelled word's suggestions (perhaps none), or None if it is spelled right: the system's spell checker.
#[tauri::command]
pub async fn spelling(app: AppHandle, webview: Webview, word: String) -> Result<Option<Vec<String>>, String> {
    only(&app, &webview, ANY)?;
    if word.is_empty() || word.chars().count() > 100 {
        return Ok(None);
    }
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.run_on_main_thread(move || {
        let _ = tx.send(spelling::suggest(&word));
    })
    .map_err(|e| e.to_string())?;
    rx.await.map_err(|e| e.to_string())
}

/// Kuraa's items in the app's menu bar (0369, step 4), in place of those before: from the main window's page, whichever
/// it is (a joined host's too, as the System menu bar is any page's); chosen, that page is told.
#[tauri::command]
pub fn menu_bar_set(app: AppHandle, webview: Webview, menus: Value) -> Result<(), String> {
    only(&app, &webview, ANY)?;
    crate::menu::set_kuraa(&app, webview.label(), &menus).map_err(|e| e.to_string())
}

/// The page's menu drawn by the system at its point (0369, step 4), from the main window's page, whichever it is: the
/// id of the item chosen, or none.
#[tauri::command]
pub async fn popup_menu(app: AppHandle, webview: Webview, menu: Value) -> Result<Option<String>, String> {
    only(&app, &webview, ANY)?;
    if !crate::menu::popup_offered() {
        return Err("The app draws no menus here.".into());
    }
    crate::menu::popup(&app, webview.window(), &menu).await
}

/// A tap felt (0369, step 4: `haptics`), from the main window's page, whichever it is: `impact`, `selection` or
/// `notice`, the trackpad's nearest; on the main thread, as AppKit asks.
#[tauri::command]
pub fn haptic(app: AppHandle, webview: Webview, kind: String) -> Result<(), String> {
    only(&app, &webview, ANY)?;
    if !crate::haptics::offered() {
        return Ok(());
    }
    app.run_on_main_thread(move || crate::haptics::tap(&kind)).map_err(|e| e.to_string())
}

/// The device's power and network as last told (0389): `{ lowPower, online, expensive, constrained }`, each where the
/// system has said it; any page of the main window's may ask, as it is the device's, not the host's.
#[tauri::command]
pub fn device_facts(app: AppHandle, webview: Webview) -> Result<Value, String> {
    only(&app, &webview, ANY)?;
    Ok(crate::device::facts())
}

/// A notification shown (0391: `notify`), from this app's own pages alone (a joined page's would speak for another's
/// workspaces): whether it was (not where the person has not allowed them, nor while Kuraa is in front). Its window's
/// person's, as the host's are its hub's person's (0479), so that they are taken away with theirs.
#[tauri::command]
pub async fn notify_show(app: AppHandle, webview: Webview, mut notification: Value) -> Result<bool, String> {
    only(&app, &webview, OWN)?;
    let person = notified(&webview, notification.get("person"))?;
    if let (Some(person), Some(n)) = (person, notification.as_object_mut()) {
        n.insert("person".into(), json!(person));
    }
    Ok(crate::notifications::show(&app, notification).await)
}

/// Whether the person allows the system's notifications (0391), asked the first time: from this app's own pages.
#[tauri::command]
pub async fn notify_allow(app: AppHandle, webview: Webview) -> Result<bool, String> {
    only(&app, &webview, OWN)?;
    Ok(crate::notifications::allow().await)
}

/// The system's settings of Kuraa's notifications opened (1123), where the person has said no to them: whether they were.
/// From this app's own pages.
#[tauri::command]
pub fn notify_open_settings(app: AppHandle, webview: Webview) -> Result<bool, String> {
    only(&app, &webview, OWN)?;
    Ok(crate::notifications::open_settings(&app))
}

/// Whose the notifications a page asks of are (0479): its window's person's alone, never someone else's signed in here.
fn notified(webview: &Webview, said: Option<&Value>) -> Result<Option<String>, String> {
    let page = crate::people::tag_at(webview.label())?;
    crate::notifications::of_page(page.as_deref(), crate::spotlight::person_of(said)).map_err(|()| S::errors::NOT_ALLOWED.into())
}

/// The notifications of the page's person taken away, those shown and those waiting (0402, 0479): from this app's own
/// pages, as the host's are.
#[tauri::command]
pub async fn notify_clear(app: AppHandle, webview: Webview, person: Option<Value>) -> Result<(), String> {
    only(&app, &webview, OWN)?;
    crate::notifications::clear(notified(&webview, person.as_ref())?);
    Ok(())
}

/// The page's person's notification of this tag taken away, if it is still there (0651): from this app's own pages.
#[tauri::command]
pub async fn notify_withdraw(app: AppHandle, webview: Webview, tag: String, person: Option<Value>) -> Result<(), String> {
    only(&app, &webview, OWN)?;
    crate::notifications::withdraw(&tag, notified(&webview, person.as_ref())?.as_deref());
    Ok(())
}

/// The links to Kuraa other apps opened since last asked (0391, step 2), taken: from this app's own pages alone.
#[tauri::command]
pub fn links_take(app: AppHandle, webview: Webview) -> Result<Vec<String>, String> {
    only(&app, &webview, OWN)?;
    Ok(crate::links::take(webview.label()))
}

/// The files of the drag under way, for other apps to take a copy of (0469): from this app's own pages alone, as they
/// are this computer's, and only files within the workspaces' folders (0613 §4.10: any script in the page may call
/// this), as the host says them; given to another app once it has. Not async, so it and the drag's end are run in the
/// order the page said them; the host asked meanwhile.
#[tauri::command]
pub fn drag_out(app: AppHandle, webview: Webview, paths: Vec<String>) -> Result<(), String> {
    only(&app, &webview, OWN)?;
    let id = crate::drag_out::carry(paths.clone())?;
    tauri::async_runtime::spawn(async move {
        let folders = match app.state::<Shared>().host() {
            Ok(host) => host.ask("workspaceFolders", json!({})).await,
            Err(e) => Err(e),
        };
        let ok = match folders {
            Ok(folders) => {
                let folders: Vec<String> = folders.as_array().into_iter().flatten().filter_map(Value::as_str).map(String::from).collect();
                crate::drag_out::within(&paths, &folders)
            }
            Err(e) => {
                shell::log(&app, format!("[tauri] the workspaces' folders, for a drag out: {e}"));
                false
            }
        };
        if !ok {
            shell::log(&app, "[tauri] files dragged out from outside the workspaces' folders: not carried".to_string());
        }
        crate::drag_out::allow(id, ok);
    });
    Ok(())
}

/// The drag is over (0469).
#[tauri::command]
pub fn drag_out_end(app: AppHandle, webview: Webview) -> Result<(), String> {
    only(&app, &webview, OWN)?;
    crate::drag_out::end();
    Ok(())
}

/// Take a word as spelled right from now on, in the system's dictionary: from this app's own pages alone (0613 L23), as
/// the dictionary is this computer's, for every app on it.
#[tauri::command]
pub fn learn_word(app: AppHandle, webview: Webview, word: String) -> Result<(), String> {
    only(&app, &webview, OWN)?;
    if word.is_empty() || word.chars().count() > 100 {
        return Ok(());
    }
    app.run_on_main_thread(move || spelling::learn(&word)).map_err(|e| e.to_string())
}

/// The system's voices, for reading aloud (0254): each as { id, name, language, quality }; none where there are none.
/// Listed on the main thread, as spelling is (0280).
#[tauri::command]
pub async fn system_voices(app: AppHandle, webview: Webview) -> Result<Vec<Value>, String> {
    only(&app, &webview, ANY)?;
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.run_on_main_thread(move || {
        let _ = tx.send(speech::voices());
    })
    .map_err(|e| e.to_string())?;
    rx.await.map_err(|e| e.to_string())
}

/// A passage said by a system voice (0254), rendered: { sampleRate, audio, marks }. On a thread of its own, as it waits
/// for the main thread's callbacks (speech.rs), which go on taking the window's events meanwhile. One at a time (0613
/// L23): those asked meanwhile wait their turn, so that no page, a joined host's among them, has many rendered at once.
#[tauri::command]
pub async fn system_speak(app: AppHandle, webview: Webview, voice: String, text: String) -> Result<Value, String> {
    only(&app, &webview, ANY)?;
    static RENDERING: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _turn = RENDERING.lock().await;
    tauri::async_runtime::spawn_blocking(move || speech::speak(&voice, &text)).await.map_err(|e| e.to_string())?
}

/// A reading started in the app's own player (0695: `{ id, voice?, passages, passage, at, rate, title }`), the one
/// before stopped. Its events go to the page that started it, as the platform's `speech` `reading`.
#[tauri::command]
pub fn speech_read(app: AppHandle, webview: Webview, reading: Value) -> Result<(), String> {
    only(&app, &webview, ANY)?;
    // The host asked by the player only for this app's hub's page, at that page's own hub (0972): a joined host's page
    // has its passages asked of it.
    let hub_page = if page(&app, &webview) == Page::Hub { webview.url().ok() } else { None };
    let start = crate::player::Start::from_json(&reading)?.asking_only(hub_page.as_ref());
    crate::player::read(start, crate::player::teller(webview))
}

/// A passage the page rendered for a reading of the player's (0695), or why it could not.
#[tauri::command]
pub fn speech_give(app: AppHandle, webview: Webview, reading: String, passage: usize, said: Option<Value>, failed: Option<String>) -> Result<(), String> {
    only(&app, &webview, ANY)?;
    crate::player::give(&reading, passage, said.as_ref().ok_or_else(|| failed.unwrap_or_else(|| "The passage could not be said.".into())));
    Ok(())
}

/// The page's word on a reading of the player's (0695): pause, resume, stop, rate, seek, quiet.
#[tauri::command]
pub fn speech_control(app: AppHandle, webview: Webview, reading: String, what: String, value: Option<Value>) -> Result<(), String> {
    only(&app, &webview, ANY)?;
    crate::player::control(&reading, &what, &value.unwrap_or(Value::Null));
    Ok(())
}

/// The updates window's page has loaded: what to show.
#[tauri::command]
pub fn updates_ready(app: AppHandle, webview: Webview) -> Result<(), String> {
    if webview.label() != "updates" {
        return Err(S::errors::NOT_ALLOWED.into());
    }
    app.state::<Shared>().updates.show(&app);
    Ok(())
}

/// A button of the updates window: Restart Now, Release Notes, or one that closes it (the download goes on).
#[tauri::command]
pub fn updates_choose(app: AppHandle, webview: Webview, choice: String) -> Result<(), String> {
    if webview.label() != "updates" {
        return Err(S::errors::NOT_ALLOWED.into());
    }
    if choice == "restart" {
        let shell = app.state::<Shared>().inner().clone();
        shell.restart_to_update(&app);
    } else if choice == "anyway" {
        // Update Anyway (0293): downloaded now, the window staying open to show how it goes.
        let app = app.clone();
        tauri::async_runtime::spawn(async move { app.state::<Shared>().updates.anyway(&app).await });
    } else if choice == "download" {
        // Download Now (0389): the release not downloaded while the device saves data, downloaded now, the window
        // staying open to show how it goes.
        let app = app.clone();
        tauri::async_runtime::spawn(async move { app.state::<Shared>().updates.check(&app, true).await });
    } else if choice == "notes" {
        // Release Notes: in the browser, the window staying open.
        app.state::<Shared>().updates.open_notes(&app);
    } else if let Some(w) = app.get_webview_window("updates") {
        let _ = w.close();
    }
    Ok(())
}

/// A link in the release's notes the updates window shows (0262): in the browser, an https address alone.
#[tauri::command]
pub fn updates_open(app: AppHandle, webview: Webview, url: String) -> Result<(), String> {
    if webview.label() != "updates" {
        return Err(S::errors::NOT_ALLOWED.into());
    }
    if let Some(url) = url::Url::parse(&url).ok().filter(|u| u.scheme() == "https") {
        shell::open_outside(&app, &url);
    }
    Ok(())
}

/// The updates window's page's height, as drawn: the window fits it.
#[tauri::command]
pub fn updates_size(app: AppHandle, webview: Webview, height: f64) -> Result<(), String> {
    if webview.label() != "updates" || !(1.0..1000.0).contains(&height) {
        return Err(S::errors::NOT_ALLOWED.into());
    }
    if let Some(w) = app.get_webview_window("updates") {
        let _ = w.set_size(LogicalSize::new(440.0, height.ceil()));
    }
    Ok(())
}

/// The closing page asks whether everything is saved yet (it may have been before the page listened).
#[tauri::command]
pub fn closing_saved(app: AppHandle, webview: Webview) -> Result<bool, String> {
    only(&app, &webview, &[Page::App])?;
    Ok(app.state::<Shared>().saved.load(std::sync::atomic::Ordering::SeqCst))
}

/// The closing page asks how each workspace's stopping stands so far (0412): it may have begun before the page listened.
#[tauri::command]
pub fn closing_steps(app: AppHandle, webview: Webview) -> Result<serde_json::Value, String> {
    only(&app, &webview, &[Page::App])?;
    Ok(app.state::<Shared>().closing_steps())
}

/// The words of the app's own pages in the language chosen (1155), said by the page as it opens; null, their own.
#[tauri::command]
pub fn keep_words(app: AppHandle, webview: Webview, words: Value) -> Result<(), String> {
    only(&app, &webview, &[Page::Hub])?;
    crate::words::keep(crate::code::data_folder().as_deref(), &words)
}

/// The same words, asked for by the app's own pages.
#[tauri::command]
pub fn kept_words(app: AppHandle, webview: Webview) -> Result<Value, String> {
    only(&app, &webview, &[Page::App])?;
    Ok(crate::words::kept(crate::code::data_folder().as_deref()))
}

/// Quit Now on the closing page: the app stops waiting (only once everything is saved).
#[tauri::command]
pub fn quit_now(app: AppHandle, webview: Webview) -> Result<(), String> {
    only(&app, &webview, &[Page::App])?;
    app.state::<Shared>().quit_now();
    Ok(())
}

/// What a page says on its console (console.log, .warn, .error and the rest, and its uncaught errors), said on the app's
/// stderr beside the host's log, where the app was started with KURAA_PAGE_CONSOLE (`pnpm edge --attach`): the whole
/// app's output in one terminal. Without it the page is never told to send it (desktop.rs), and a line sent anyway is
/// dropped. Async, so a page logging a lot never holds up the main thread.
///
/// Not Tauri's word that it falls back to postMessage: WebKit never lets a page from http://127.0.0.1 (the hub's) fetch
/// its ipc:// scheme, so every page says it, once for each call already under way, and postMessage serves them all.
#[tauri::command]
pub async fn page_console(webview: Webview, level: String, text: String) -> Result<(), String> {
    if page_console_on() && !text.starts_with("IPC custom protocol failed, Tauri will now use the postMessage interface") {
        let level = if matches!(level.as_str(), "log" | "info" | "warn" | "error" | "debug") { level.as_str() } else { "log" };
        let text: String = text.chars().take(20_000).collect();
        eprintln!("[page {}] {level}: {text}", webview.label());
    }
    Ok(())
}

/// Whether the pages' consoles are said on stderr (KURAA_PAGE_CONSOLE set, and not to 0).
pub fn page_console_on() -> bool {
    std::env::var_os("KURAA_PAGE_CONSOLE").is_some_and(|v| !v.is_empty() && v != "0")
}

/// What a test asked the page to work out (testing.rs), answered. Only in the tests' build: a release has no such
/// command, and no page is given it (0136).
#[cfg(feature = "test-control")]
#[tauri::command]
pub fn test_result(webview: Webview, id: u64, ok: Option<serde_json::Value>, error: Option<String>) -> Result<(), String> {
    let _ = webview;
    crate::testing::answered(id, ok, error);
    Ok(())
}
