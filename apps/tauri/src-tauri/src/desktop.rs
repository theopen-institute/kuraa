// Kuraa's desktop app as a Tauri shell (decision 0127): the web client in the
// system's webview, and the hub (src/host.ts, bundled as kuraa-desktop.mjs) in
// the Node the app carries, on loopback, with the git it carries too (pandoc and
// Typst fetched when first needed: 0135). Its menus, its folder dialogs, the
// launcher, joining a shared host, updating itself, its log; with the system's
// spell checker throughout.
//
//   Kuraa                               your workspaces
//   Kuraa --open <folder>               your workspaces, with <folder> added and open
//   Kuraa --join <url> --token-file <f>  join a shared host or hub, its access code in a file; none of its own
//                                       (--token <t> too, seen by the computer's other users)
//   and the Electron app's other flags (--workspaces, --engine, --format, …: src/host.ts)
//
// The window shows only the app's own pages, its hub's, and a joined host's:
// other web addresses open in the default browser, and it opens no other windows.
// Quitting (or closing the window) shows the closing page while the hub stops,
// writing and committing pending edits, then offers Quit Now (0131); then puts a
// downloaded update in place.
//
// One app runs on one data folder: started again, it brings the first one's
// window forward, opens there the folder it was given (--open), and goes (0136).
//
// Kept in the menu bar (0244, tray.rs), closing the window hides it and the hub
// runs on, until Quit; `Kuraa --background` (at login) starts with the window hidden.
use crate::host::Host;
use crate::shell::{self, Shared, Shell};
use crate::{bridge, code, device, links, memory, menu, notifications, people, spelling, spotlight, strings, testing, tray, updates};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use std::time::Instant;
use tauri::webview::{DownloadEvent, NewWindowResponse, PageLoadEvent};
#[cfg(windows)]
use tauri::webview::{PermissionKind, PermissionResponse};
use tauri::{AppHandle, Manager, RunEvent, Theme, WebviewUrl, WebviewWindowBuilder};

/// A path as other programs take it: on Windows, without the `\\?\` the system may put before a drive's
/// (Node's module loader and git's sh do not take it).
pub(crate) fn plain(path: std::path::PathBuf) -> std::path::PathBuf {
    let stripped = path.to_string_lossy().strip_prefix(r"\\?\").filter(|rest| cfg!(windows) && !rest.starts_with("UNC\\")).map(std::path::PathBuf::from);
    stripped.unwrap_or(path)
}

/// The Node the app carries, beside its own program (Tauri's externalBin).
fn node() -> std::path::PathBuf {
    let exe = plain(std::env::current_exe().expect("the app's program"));
    exe.parent().expect("the app's folder").join(if cfg!(windows) { "node.exe" } else { "node" })
}

/// How often the host is started again after stopping of itself (0827), within RESTART_WITHIN: more, and it is said, and
/// the app goes, as before.
const RESTARTS: usize = 3;
const RESTART_WITHIN: std::time::Duration = std::time::Duration::from_secs(10 * 60);

/// Whether the host, stopped of itself `now`, is started again (0827): fewer than RESTARTS times within RESTART_WITHIN
/// before (`restarts`, those times, kept), else not, a host that stops again and again being said, not started for ever.
fn may_restart(restarts: &mut Vec<Instant>, now: Instant) -> bool {
    restarts.retain(|at| now.duration_since(*at) < RESTART_WITHIN);
    if restarts.len() >= RESTARTS {
        return false;
    }
    restarts.push(now);
    true
}

/// Start the hub's process, and what it shows first once it has (--open, --join, or your workspaces); `again`, after
/// it stopped of itself (0827): its hub started again, and nothing shown that is not shown already.
pub(crate) fn start_host(app: &AppHandle, again: bool) -> Result<(), String> {
    let shell = app.state::<Shared>().inner().clone();
    // The code the app carries, or code downloaded since for this shell (decision 0145).
    let running = code::running(app);
    let script = running.host(app).join("kuraa-desktop.mjs");
    let args: Vec<String> = std::env::args().skip(1).collect();
    // The version it says is the code's; its native addons are the code's own, beside it (0280).
    // No git of its own (0288): libgit2 is the code's, and the computer's own git program is used where there is one.
    // What the app offers its host of the platform (0391), each service at its version: the host takes those its side has.
    let mut env = vec![("KURAA_APP_VERSION", running.version.clone()), ("KURAA_PLATFORM", bridge::platform_report().to_string())];
    // Where its data and its log are, as worked out here alone (0613 2G): the code downloaded to the folder it reads.
    if let Some(data) = code::data_folder() {
        env.push(("KURAA_USER_DATA", data.to_string_lossy().into_owned()));
    }
    if let Some(logs) = code::logs_folder() {
        env.push(("KURAA_LOGS", logs.to_string_lossy().into_owned()));
    }
    // When the app began (0981), for the host's log of how long its start took: not of a host started again later.
    if let (false, Some(began)) = (again, BEGAN.get().filter(|b| **b > 0)) {
        env.push(("KURAA_APP_STARTED", began.to_string()));
    }
    let on_event = {
        let app = app.clone();
        move |event: &str, message: &serde_json::Value| {
            if event == "saved" {
                let shell = app.state::<Shared>().inner().clone();
                shell.closing_saved(&app);
            } else if event == "closing" {
                // A workspace's step as the app quits (0412): the closing page shows it.
                let shell = app.state::<Shared>().inner().clone();
                shell.closing_step(&app, message);
            } else if event == "people" {
                // Who is signed in changed (0479): a window for each, the menus' lists.
                people::told(&app, message);
            } else if event == "show-person" {
                // A page asked for someone's window (0479, step 5: its header menu).
                if let Some(folder) = message.get("folder").and_then(serde_json::Value::as_str) {
                    people::show(&app, folder);
                }
            } else if event == "newer" {
                // A device of a workspace runs a newer kuraa: look for an update now.
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let shell = app.state::<Shared>().inner().clone();
                    shell.updates.check(&app, false).await;
                });
            } else if event == "data" {
                // Data may be spent again (0389): an update not downloaded while it was saved, downloaded now.
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let shell = app.state::<Shared>().inner().clone();
                    shell.updates.data_free(&app).await;
                });
            }
        }
    };
    // The host asking the app's platform (0391): answered as the platform gives it, not waiting meanwhile.
    let on_call = {
        let app = app.clone();
        move |call: Value| {
            let app = app.clone();
            tauri::async_runtime::spawn(async move {
                let id = call["call"].as_u64().unwrap_or(0);
                let result = bridge::host_call(&app, call["service"].as_str().unwrap_or(""), call["method"].as_str().unwrap_or(""), call["args"].as_array().cloned().unwrap_or_default()).await;
                if let Some(host) = app.state::<Shared>().host.get() {
                    host.answer(id, result);
                }
            });
        }
    };
    let on_exit = {
        let app = app.clone();
        let shell = shell.clone();
        move |how: String| {
            if shell.host.get().is_some_and(|h| h.quitting.load(Ordering::SeqCst)) {
                return;
            }
            // Stopped on trial (0145): code downloaded gives way to the app's own; the app's own looks for a fix.
            let look = match shell.trial.failed(code::running(&app).downloaded(), Instant::now()) {
                code::Failed::RunOwn => return not_started(&app, &format!("it stopped: {how}")),
                code::Failed::LookNow => true,
                code::Failed::Say => {
                    // A host that had shown it works, stopped of itself (a fault in a native part, libgit2's say, 0827):
                    // started again, its pages reaching it again, not the app gone. What was typed is in the rooms'
                    // journals (0809), read back as the host starts. Not again and again: then said, as before.
                    let again = may_restart(&mut shell.restarts.lock().unwrap_or_else(|e| e.into_inner()), Instant::now());
                    if again {
                        shell::log(&app, format!("[tauri] the host stopped unexpectedly ({how}): starting it again"));
                        let app = app.clone();
                        tauri::async_runtime::spawn(async move {
                            tokio::time::sleep(std::time::Duration::from_secs(1)).await;
                            if let Err(e) = start_host(&app, true) {
                                shell::log(&app, format!("[tauri] the host could not be started again: {e}"));
                                shell::error_box(&app, strings::errors::HOST_STOPPED, strings::errors::HOST_STOPPED_DETAIL).await;
                                app.exit(1);
                            }
                        });
                        return;
                    }
                    shell::log(&app, format!("[tauri] the host stopped unexpectedly {} times within {} minutes: not started again", RESTARTS + 1, RESTART_WITHIN.as_secs() / 60));
                    false
                }
            };
            // It stopped without being asked: say so, and how, in the log too (Help › Show Log File), and go (what it wrote is saved).
            shell::log(&app, format!("[tauri] the host stopped unexpectedly ({how})"));
            shell.stopped.store(true, Ordering::SeqCst);
            // The app's own code stopped as it started: a release that fixes it is looked for, and downloaded, while
            // that is said, and before the app goes, which puts it in place (else it would stop again at every start,
            // each time before the first look, a minute in).
            let looking = look.then(|| {
                let app = app.clone();
                tauri::async_runtime::spawn(async move { look_now(&app).await })
            });
            tauri::async_runtime::spawn(async move {
                shell::error_box(&app, strings::errors::HOST_STOPPED, strings::errors::HOST_STOPPED_DETAIL).await;
                if let Some(looking) = looking {
                    let _ = looking.await;
                }
                app.exit(1);
            });
        }
    };
    let host = Host::spawn(&node(), &script, &args, &env, on_event, on_call, on_exit).map_err(|e| format!("Kuraa's host could not start: {e}"))?;
    shell.host.set(host.clone());
    // Code on trial that neither answers nor stops (0613 M6): late, it has not started, as if it had stopped.
    {
        let app = app.clone();
        let shell = shell.clone();
        let host = host.clone();
        tauri::async_runtime::spawn(async move {
            loop {
                tokio::time::sleep(std::time::Duration::from_secs(5)).await;
                let now = Instant::now();
                if !shell.trial.on_trial(now) || shell.stopped.load(Ordering::SeqCst) || shell.quitting.load(Ordering::SeqCst) || host.quitting.load(Ordering::SeqCst) {
                    return;
                }
                if let Some(why) = shell.trial.overdue(now) {
                    shell::log(&app, format!("[code] {} on trial: {why}", code::running(&app).version));
                    failed_to_start(&app, why);
                    return;
                }
            }
        });
    }
    // What the device says of its power and network, said so far (0389): the host told at once, then as it changes.
    device::tell_host(&host);
    for note in code::notes() {
        shell::log(app, note);
    }

    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let hello = match host.ask("hello", json!({})).await {
            Ok(h) => h,
            Err(e) if failed_to_start(&app, &e) => return,
            Err(e) => return shell::error_box(&app, "Kuraa", &e).await,
        };
        shell.trial.answered(Instant::now());
        shell.set_log(hello["log"].as_str().map(Into::into), hello["home"].as_str().map(Into::into));
        // Started again (0827): what the launch asked for (--open, --join) was done the first time.
        if again {
            if let Err(e) = shell.hub_again(&app).await {
                shell::log(&app, format!("[tauri] the host started again, but not its hub: {e}"));
                shell::error_box(&app, "Kuraa", &e).await;
            } else {
                shell::log(&app, "[tauri] the host started again, and its hub");
            }
            return;
        }
        let text = |k: &str| hello.get(k).and_then(Value::as_str).filter(|s| !s.is_empty()).map(String::from);
        let shown = if let Some(folder) = text("open") {
            match shell.open_folder(&app, folder).await {
                Ok(true) => Ok(()),
                Ok(false) => {
                    shell.show_launcher(&app);
                    Ok(())
                }
                Err(e) => Err(e),
            }
        } else if let Some(url) = text("join") {
            match shell.join(&app, url, text("token").unwrap_or_default()).await {
                Ok(None) => Ok(()),
                Ok(Some(problem)) => Err(problem),
                Err(e) => Err(e),
            }
        } else {
            shell.show_workspaces(&app, None, None).await
        };
        if let Err(e) = shown {
            shell::error_box(&app, "Kuraa", &e).await;
            shell.show_launcher(&app);
        }
    });
    Ok(())
}

/// The host's hello, or its hub's start, failed: true if the app starts again (code downloaded, on trial, did not
/// start: 0145); else the caller says what failed, and if the app's own code failed as it started, a release that
/// fixes it is looked for meanwhile.
pub fn failed_to_start(app: &AppHandle, why: &str) -> bool {
    let shell = app.state::<Shared>().inner().clone();
    match shell.trial.failed(code::running(app).downloaded(), Instant::now()) {
        code::Failed::RunOwn => {
            not_started(app, why);
            true
        }
        code::Failed::LookNow => {
            let app = app.clone();
            tauri::async_runtime::spawn(async move { look_now(&app).await });
            false
        }
        code::Failed::Say => false,
    }
}

/// Look for an update now, and wait while it is looked for and downloaded (a few minutes at most).
async fn look_now(app: &AppHandle) {
    if updates::why_not(app).is_some() {
        return;
    }
    shell::log(app, "[updates] Kuraa did not start: looking for a release that fixes it");
    let shell = app.state::<Shared>().inner().clone();
    // Looking and downloading in a task of their own, only the wait cut short (0613 L10): dropped by the timeout, they
    // had left updating "checking", and no update was looked for again that session.
    let looking = {
        let app = app.clone();
        tauri::async_runtime::spawn(async move { shell.updates.look_now(&app).await })
    };
    let _ = tokio::time::timeout(std::time::Duration::from_secs(5 * 60), looking).await;
}

/// Code downloaded did not start (0145): it stopped, or its hello or its hub's start failed, while on trial (code.rs,
/// `Trial`). Marked bad, and the app starts again with the code it carries.
/// Once: the host stopping and its hello failing both say so, often together, and each started the app again, so two
/// copies started (one then giving way to the other, 0136) and a test attached to the one that went (seen on Windows).
fn not_started(app: &AppHandle, why: &str) {
    static ONCE: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    if ONCE.swap(true, Ordering::SeqCst) {
        return;
    }
    let running = code::running(app);
    shell::log(app, format!("[code] {} did not start ({why}): starting again with the app's own", running.version));
    code::mark_bad(running);
    app.state::<Shared>().stopped.store(true, Ordering::SeqCst);
    crate::relaunch::restart(app);
}

/// Save a file the page hands over (a rendered document: an `<a download>`), where the person says, as a browser asks.
///
/// Taken in first, to a folder of its own in the temporary folder, and only then asked where, by a sheet on the window,
/// one download at a time: never by a dialog shown while the webview waits on the answer. A modal dialog there runs the
/// event loop inside the webview's callback, and a second download asked for meanwhile re-entered it, which wry's
/// handler cannot take: the app aborted (2026-12-06).
/// A window of Kuraa's pages: the main one (the window's person's, 0479), or the window of someone signed in beside
/// them (`person-<tag>`, people.rs), each with the bridge, kept to the pages it may show, its title the page's.
pub fn kuraa_window(app: &AppHandle, label: &str, url: WebviewUrl, visible: bool) -> tauri::Result<tauri::WebviewWindow> {
    let shell = app.state::<Shared>().inner().clone();
    let handle = app.clone();
    let navigating = shell.clone();
    let loading = shell.clone();
    let downloads = app.clone();
    let outside = app.clone();
    let mut window = WebviewWindowBuilder::new(app, label, url);
    if let Some(dir) = shell::webview_data(app) {
        window = window.data_directory(dir);
    }
    // A page's second download with no click since the first (two renders saved at once, 0446) is held by
    // WebView2, as Chromium is, behind its own question, "download multiple files?", which the person never
    // asked for: the page is the app's own, and each download is asked where by the app anyway. Allowed;
    // every other request as before. Windows alone: elsewhere the webview asks nothing of the kind.
    #[cfg(windows)]
    {
        window = window.on_permission_request(|_, kind| match kind {
            PermissionKind::AutomaticDownloads => PermissionResponse::Allow,
            _ => PermissionResponse::Default,
        });
    }
    // A Mac's window (0514): its title bar drawn over the page's top, its buttons on the page's top line, the title kept
    // for the Window menu and Mission Control but not drawn. The buttons are placed by window_buttons.rs (0568), after
    // the window is made and again whenever AppKit puts them back. The page draws its row there, clear of them, and the
    // window is dragged by it; a page that draws none is moved below a strip that is (bridge.ts).
    #[cfg(target_os = "macos")]
    {
        window = window.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true);
    }
    let frame = if cfg!(target_os = "macos") { "\"overlay\"" } else { "null" };
    let label_of = label.to_string();
    // One of its own (1016), for one document: a window's size, not the screen's.
    let one = crate::own_windows::is_window(label);
    // Opened again where it was (1137), and not in front of the window it is of.
    let place = crate::own_windows::place(label);
    // Opened filling the screen (zoomed, not a full-screen space): at 1280 wide, with the folder column open, a
    // set's table only just failed to fit and came up as its narrow list (0546). 1280×820 is the size it is
    // restored to, by Window › Zoom.
    let size = place.map(|p| (p.w, p.h)).unwrap_or((if one { 960.0 } else { 1280.0 }, 820.0));
    let mut window = window.title("Kuraa").inner_size(size.0, size.1);
    if let Some(p) = place {
        window = window.position(p.x, p.y).focused(false);
    }
    let window = window
        .maximized(!one)
        .min_inner_size(if one { 420.0 } else { 640.0 }, 480.0)
        .visible(visible)
        .devtools(true)
        // The page's console sent to the app's stderr too, where it was started with KURAA_PAGE_CONSOLE (bridge.rs).
        .initialization_script(format!(
            // (And the page marked as an app's, 0982: what it shows before it is drawn is shown at once.)
            "document.documentElement&&document.documentElement.classList.add('in-app');window.__kuraaPlatform={};window.__kuraaFrame={};window.__kuraaConsole={};\n{}",
            bridge::platform_report(),
            frame,
            bridge::page_console_on(),
            shell::BRIDGE_JS
        ))
        // Files dropped on the page are the page's (images into the editor), not the shell's.
        .disable_drag_drop_handler()
        .on_navigation(move |url| {
            // A person's window, their hub's pages alone (0479); the main one, its hub's or a joined host's.
            let own = crate::own_windows::of(&label_of);
            let may = if people::is_window(&own) { people::may_show(&own, url) } else { navigating.may_show(url) };
            if may {
                return true;
            }
            shell::open_outside(&handle, url);
            false
        })
        .on_new_window(move |url, _| {
            shell::open_outside(&outside, &url);
            NewWindowResponse::Deny
        })
        // The client sets the window's title itself, from the workspace and file open; whose it is, where several
        // people are signed in (0479).
        // A new title puts a Mac's window buttons back where AppKit keeps them: placed again (0568).
        .on_document_title_changed(|w, title| {
            let _ = w.set_title(&people::title(w.label(), &title));
            crate::window_buttons::place(&w);
        })
        .on_page_load(move |w, payload| {
            let label = w.label().to_string();
            match payload.event() {
                PageLoadEvent::Started if people::is_window(&label) => {
                    people::loading(&label);
                    crate::menu::clear_kuraa(w.app_handle(), &label);
                }
                PageLoadEvent::Finished if people::is_window(&label) => {
                    people::loaded(w.app_handle(), &label);
                    crate::own_windows::close_of(w.app_handle(), &label, Some(&payload.url().origin()));
                }
                // One of its own (1016) asks for what it is told as it starts.
                PageLoadEvent::Started if crate::own_windows::is_window(&label) => crate::menu::clear_kuraa(w.app_handle(), &label),
                PageLoadEvent::Finished if crate::own_windows::is_window(&label) => {}
                PageLoadEvent::Started => {
                    loading.page_loading();
                    // Kuraa's items in the menu bar were the page's that is leaving (0369, step 4).
                    crate::menu::clear_kuraa(w.app_handle(), &label);
                }
                PageLoadEvent::Finished => {
                    loading.page_loaded(w.app_handle(), payload.url());
                    // Those of its own (1016) left at a hub it is no longer at could reach nothing.
                    crate::own_windows::close_of(w.app_handle(), &label, Some(&payload.url().origin()));
                }
            }
        })
        .on_download(move |_, event| download(&downloads, event))
        .build()?;
    crate::window_buttons::place(&window);
    // A file's row dragged out of the page, into the Finder or another app, copies the file there (0469).
    #[cfg(target_os = "macos")]
    let _ = window.with_webview(|w| crate::drag_out::install(w.inner()));
    // The pages' own background, so nothing flashes white before the first one shows.
    let dark = window.theme().map(|t| t == Theme::Dark).unwrap_or(false);
    let _ = window.set_background_color(Some(if dark { (0x17, 0x17, 0x16, 0xff).into() } else { (0xfb, 0xfa, 0xf8, 0xff).into() }));
    Ok(window)
}

fn download(app: &AppHandle, event: DownloadEvent) -> bool {
    match event {
        DownloadEvent::Requested { url, destination } => {
            let name = destination.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "download".into());
            match downloads_folder(app).and_then(|base| taking_in(&base, &name)) {
                Ok(at) => {
                    // Said once the webview has made it a download (here, and not before): a test begins another only
                    // then, as one begun sooner takes the place of this one in WebKit (tauri.spec.ts, 0446).
                    shell::log(app, format!("[tauri] taking in a download: {name}"));
                    taken_in().entry(url.to_string()).or_default().push_back(at.clone());
                    *destination = at;
                    true
                }
                Err(e) => {
                    shell::log(app, format!("[tauri] a download could not be taken in: {e}"));
                    false
                }
            }
        }
        DownloadEvent::Finished { url, path, success } => {
            // Where it was taken in, as the download began: WebKit's end says no path (wry passes none on macOS).
            let kept = {
                let mut all = taken_in();
                let key = url.to_string();
                let at = all.get_mut(&key).and_then(|q| q.pop_front());
                if all.get(&key).is_some_and(|q| q.is_empty()) {
                    all.remove(&key);
                }
                at
            };
            let Some(taken) = path.or(kept) else { return true };
            if !success {
                forget_taken(&taken);
                let app = app.clone();
                let at = taken.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                tauri::async_runtime::spawn(async move { shell::error_box(&app, strings::errors::SAVE, &at).await });
                return true;
            }
            let app = app.clone();
            tauri::async_runtime::spawn(async move { save_taken(&app, taken).await });
            true
        }
        _ => true,
    }
}

/// The downloads under way, by their address: where each was taken in, in the order they began.
fn taken_in() -> std::sync::MutexGuard<'static, std::collections::HashMap<String, std::collections::VecDeque<std::path::PathBuf>>> {
    type Taken = std::collections::HashMap<String, std::collections::VecDeque<std::path::PathBuf>>;
    static TAKEN: std::sync::LazyLock<std::sync::Mutex<Taken>> = std::sync::LazyLock::new(Default::default);
    TAKEN.lock().unwrap_or_else(|e| e.into_inner())
}

/// Where downloads are taken in until the person says where they go: a folder of this person's own, in the app's cache
/// (0972). Not the system's temporary folder, which on Linux is everyone's: another account could make
/// `/tmp/kuraa-downloads` first, and read or swap each download in it. With its data given (KURAA_USER_DATA: the
/// tests, `pnpm try`), in that folder, as its logs are.
fn downloads_folder(app: &AppHandle) -> std::io::Result<std::path::PathBuf> {
    if std::env::var_os("KURAA_USER_DATA").is_some_and(|v| !v.is_empty()) {
        if let Some(data) = crate::code::data_folder() {
            return Ok(data.join("downloads"));
        }
    }
    Ok(app.path().app_cache_dir().map_err(|e| std::io::Error::other(e.to_string()))?.join("downloads"))
}

/// Where a download is taken in: its own name, in a folder of its own (two of one name never meet), made anew under
/// `base`, both private to this person (0972).
fn taking_in(base: &std::path::Path, name: &str) -> std::io::Result<std::path::PathBuf> {
    static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    std::fs::create_dir_all(base)?;
    loop {
        let n = NEXT.fetch_add(1, Ordering::SeqCst);
        let folder = base.join(format!("{}-{n}", std::process::id()));
        match private_folder(base, &folder) {
            Ok(()) => return Ok(folder.join(name)),
            // One an earlier run left, which had this process's number (a download it did not finish; the cache is not
            // cleared as the temporary folder was): never used, the next name tried.
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        }
    }
}

/// `folder` made anew in `base` (never one already there), readable by this person alone; refused where `base` is not
/// a folder of theirs (a link, or another's), and made theirs alone where others could read it.
#[cfg(unix)]
fn private_folder(base: &std::path::Path, folder: &std::path::Path) -> std::io::Result<()> {
    use std::os::unix::fs::{DirBuilderExt, MetadataExt, PermissionsExt};
    let held = std::fs::symlink_metadata(base)?;
    if !held.is_dir() {
        return Err(std::io::Error::other(format!("{} is not a folder", base.display())));
    }
    std::fs::DirBuilder::new().mode(0o700).create(folder)?;
    // Whose the folder just made is: this process's.
    let mine = std::fs::symlink_metadata(folder)?.uid();
    if held.uid() != mine {
        let _ = std::fs::remove_dir(folder);
        return Err(std::io::Error::other(format!("{} is another's", base.display())));
    }
    if held.mode() & 0o077 != 0 {
        std::fs::set_permissions(base, std::fs::Permissions::from_mode(0o700))?;
    }
    Ok(())
}

/// `folder` made anew in `base`: a person's own (the app's cache under their profile) on Windows.
#[cfg(not(unix))]
fn private_folder(_base: &std::path::Path, folder: &std::path::Path) -> std::io::Result<()> {
    std::fs::create_dir(folder)
}

/// A download taken in and not kept: it, and its folder.
fn forget_taken(taken: &std::path::Path) {
    let _ = std::fs::remove_file(taken);
    if let Some(folder) = taken.parent() {
        let _ = std::fs::remove_dir(folder);
    }
}

/// Ask where a download taken in goes, one at a time, and move it there.
async fn save_taken(app: &AppHandle, taken: std::path::PathBuf) {
    use tauri_plugin_dialog::DialogExt;
    static ASKING: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _one = ASKING.lock().await;
    let name = taken.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "download".into());
    let chosen = match testing::save_answer() {
        Some(answer) => answer.map(std::path::PathBuf::from),
        None => {
            let mut dialog = app.dialog().file().set_file_name(&name);
            if let Ok(dir) = app.path().download_dir() {
                dialog = dialog.set_directory(dir);
            }
            if let Some(w) = app.get_webview_window("main") {
                dialog = dialog.set_parent(&w);
            }
            let (tx, rx) = tokio::sync::oneshot::channel();
            // A sheet, begun on the main thread once this returns; answered on a thread of its own.
            dialog.save_file(move |p| {
                let _ = tx.send(p.and_then(|p| p.into_path().ok()));
            });
            rx.await.ok().flatten()
        }
    };
    let Some(path) = chosen else { return forget_taken(&taken) };
    shell::log(app, format!("[tauri] saving a file to {}", path.display()));
    if let Err(e) = move_taken(&taken, &path) {
        forget_taken(&taken);
        shell::error_box(app, strings::errors::SAVE, &format!("{}: {e}", path.display())).await;
        return;
    }
    if let Some(folder) = taken.parent() {
        let _ = std::fs::remove_dir(folder);
    }
}

/// Moved where the person said, over a file there (the dialog asked before replacing it); copied where a move cannot
/// go (another volume).
fn move_taken(taken: &std::path::Path, to: &std::path::Path) -> std::io::Result<()> {
    if to.exists() {
        std::fs::remove_file(to)?;
    }
    if std::fs::rename(taken, to).is_ok() {
        return Ok(());
    }
    std::fs::copy(taken, to)?;
    let _ = std::fs::remove_file(taken);
    Ok(())
}

/// The name a second launch finds the first by (0136): the app's own; or, with its data kept elsewhere
/// (KURAA_USER_DATA: the tests, `pnpm try`), a name for that folder, so only launches on the same data are one app,
/// and a test never finds the person's own app running.
fn instance_name(identifier: &str, data: Option<&std::path::Path>) -> String {
    let Some(data) = data else { return identifier.to_string() };
    // The folder's one full name, however it was given (it is made first: a folder not there yet has none).
    let _ = std::fs::create_dir_all(data);
    let folder = std::fs::canonicalize(data).unwrap_or_else(|_| data.to_path_buf());
    // FNV-1a: the same in every build, unlike the standard library's hasher.
    let hash = folder.to_string_lossy().bytes().fold(0xcbf2_9ce4_8422_2325_u64, |h, b| (h ^ u64::from(b)).wrapping_mul(0x0000_0100_0000_01b3));
    format!("{identifier}.data{hash:016x}")
}

/// When the app began (0981), in milliseconds: as `run` starts, the first of its own code. Told to its host
/// (KURAA_APP_STARTED), which says in its log how long after it each step of the start came.
static BEGAN: std::sync::OnceLock<u128> = std::sync::OnceLock::new();

/// The desktop app: its window, its hub in the Node it carries, its menus and updates.
pub fn run() {
    let _ = BEGAN.set(std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0));
    // Tests run the app out of sight: its windows never shown, and on a Mac out of the Dock, never coming to the front.
    let hidden = std::env::var("KURAA_HIDDEN_WINDOWS").is_ok_and(|v| v == "1");
    let shell = Shell::new(hidden);
    // Kept in the menu bar (0244): whether, and whether the window starts hidden (at login, or restarted so).
    let menu_bar = tray::MenuBar::load(hidden);
    let background = menu_bar.starts_hidden(&std::env::args().collect::<Vec<_>>());
    let mut context = tauri::generate_context!();
    // One app on one data folder (0136): a second launch started a second hub on the same list of workspaces, the
    // same folders and this device's identity. It hands what it was to open to the first and goes (Tauri's
    // single-instance plugin, which must come first: it ends a second launch before anything else starts).
    // The plugin finds the first by the app's identifier (on Linux, a D-Bus name, which can be given), so with
    // data of its own the app runs under that folder's name; what the webview keeps stays where it was.
    // A test serving updates on this computer (testing.rs, the tests' build alone): as KURAA_UPDATES would build it.
    if let Some((url, key)) = testing::updates() {
        let updater = json!({ "pubkey": key, "endpoints": [format!("{}/latest.json", url.trim_end_matches('/'))], "dangerousInsecureTransportProtocol": true });
        context.config_mut().plugins.0.insert("updater".into(), updater);
    }
    let identifier = context.config().identifier.clone();
    let data = std::env::var_os("KURAA_USER_DATA").filter(|d| !d.is_empty()).map(std::path::PathBuf::from);
    let name = instance_name(&identifier, data.as_deref());
    if cfg!(not(target_os = "linux")) {
        context.config_mut().identifier = name.clone();
    }
    shell::keep_identifier(identifier);
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::Builder::new().dbus_id(name).callback(shell::second_launch).build())
        // Links to Kuraa from other apps (0391): after the single-instance plugin, which hands it those of a second start.
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        // Open at login (0244): in the menu bar alone.
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec![tray::BACKGROUND])))
        .manage(shell.clone())
        .manage(menu_bar)
        .invoke_handler(tauri::generate_handler![
            bridge::open_folder,
            bridge::leave,
            bridge::home,
            bridge::choose_folder,
            bridge::open_in_browser,
            bridge::open_window,
            bridge::windows_before,
            bridge::window_shows,
            bridge::update_ready,
            bridge::update_held,
            bridge::update_anyway,
            bridge::restart_to_update,
            bridge::restart_app,
            bridge::restart_host,
            bridge::spelling,
            bridge::learn_word,
            bridge::menu_bar_set,
            bridge::popup_menu,
            bridge::haptic,
            bridge::device_facts,
            bridge::notify_show,
            bridge::notify_allow,
            bridge::notify_open_settings,
            bridge::notify_clear,
            bridge::notify_withdraw,
            bridge::links_take,
            bridge::system_voices,
            bridge::system_speak,
            bridge::speech_read,
            bridge::speech_give,
            bridge::speech_control,
            bridge::updates_ready,
            bridge::updates_choose,
            bridge::updates_open,
            bridge::updates_size,
            bridge::closing_saved,
            bridge::closing_steps,
            bridge::quit_now,
            bridge::keep_words,
            bridge::kept_words,
            bridge::drag_out,
            bridge::drag_out_end,
            bridge::page_console,
            #[cfg(feature = "test-control")]
            bridge::test_result,
        ])
        .menu(menu::build)
        .on_menu_event(|app, event| menu::chose(app, event.id().as_ref()))
        .setup(move |app| {
            #[cfg(target_os = "macos")]
            if hidden {
                app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            }
            if background {
                tray::started_hidden(app.handle());
            }
            spelling::check_as_you_type();
            // The device's power and network, told to the page as they change (0389).
            device::watch(app.handle());
            // Memory short on a Mac (0401): told to the host, which lets go of what it can make again.
            memory::watch(app.handle());
            // The system's notifications (0391): told of a click, one that starts the app too.
            notifications::listen(app.handle());
            // Links to Kuraa from other apps (0391), one that started it too.
            links::listen(app.handle());
            // A document chosen in Spotlight (0391, step 3): its link followed.
            spotlight::listen(app.handle());
            if updates::why_not(app.handle()).is_none() {
                app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            let window = kuraa_window(app.handle(), "main", WebviewUrl::App("starting.html".into()), !hidden && !background)?;
            let _ = window;
            testing::start(app.handle());
            tray::start(app.handle());
            if let Err(e) = start_host(app.handle(), false) {
                let handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    shell::error_box(&handle, "Kuraa", &e).await;
                    handle.exit(1);
                });
                return Ok(());
            }
            updates::start(app.handle());
            Ok(())
        })
        .build(context)
        .expect("the app");

    app.run(|app, event| match event {
        // Quitting (the last window closed, Quit, the system logging out): the hub writes and commits what is
        // pending first, the windows gone meanwhile.
        // Asked again meanwhile (Quit, the window closed): as Quit Now, once everything is saved; never sooner (0131).
        RunEvent::ExitRequested { api, code, .. } => {
            let shell = app.state::<Shared>().inner().clone();
            if shell.stopped.load(Ordering::SeqCst) {
                return;
            }
            api.prevent_exit();
            eprintln!("[tauri] asked to quit");
            if shell.quitting.load(Ordering::SeqCst) {
                return shell.quit_now();
            }
            crate::own_windows::leaving(app);
            // The other windows (Check for Updates…) go; the main one stays, saying so, until the app has quit.
            for (label, w) in app.webview_windows() {
                if people::is_window(&label) {
                    // Each person's (0479): their hub stops with the host, which the main window says.
                    let _ = w.destroy();
                } else if label != "main" {
                    let _ = w.close();
                }
            }
            let app = app.clone();
            std::thread::spawn(move || {
                shell.close_down(&app, false);
                app.exit(code.unwrap_or(0));
            });
        }
        // Closing the window quits the app, the window staying, saying so, while the host stops (0131); kept in the
        // menu bar, it hides instead, the hub running on (0244). Closed again while quitting: as Quit Now.
        RunEvent::WindowEvent { label, event: tauri::WindowEvent::CloseRequested { api, .. }, .. } if label == "main" => {
            let shell = app.state::<Shared>().inner().clone();
            if !shell.stopped.load(Ordering::SeqCst) {
                api.prevent_close();
                // Said on stderr, not the host's log: what the shell does as it closes, should the host not be listening.
                if shell.quitting.load(Ordering::SeqCst) || !tray::hide_instead(app) {
                    eprintln!("[tauri] the window closed: quitting");
                    app.exit(0);
                } else {
                    eprintln!("[tauri] the window closed: hidden, kept in the menu bar");
                }
            }
        }
        // A person's window closed (0479): hidden, they staying signed in and syncing; shown again from the People
        // menu or the icon's. Someone new who had not said who they are, signed out (0675). Quitting closes it.
        RunEvent::WindowEvent { label, event: tauri::WindowEvent::CloseRequested { api, .. }, .. } if people::is_window(&label) => {
            let shell = app.state::<Shared>().inner().clone();
            if !shell.quitting.load(Ordering::SeqCst) && !shell.stopped.load(Ordering::SeqCst) {
                api.prevent_close();
                people::closed(app, &label);
            }
        }
        // One of its own (1016) closed: gone.
        RunEvent::WindowEvent { label, event: tauri::WindowEvent::Destroyed, .. } if crate::own_windows::is_window(&label) => crate::own_windows::gone(app, &label),
        // A Kuraa window in front: the Accounts menu ticks its person (0479).
        RunEvent::WindowEvent { label, event: tauri::WindowEvent::Focused(true), .. } => {
            people::fronted(app, &label);
            if let Some(w) = app.get_webview_window(&label) {
                crate::window_buttons::place(&w);
            }
        }
        // A Mac's window resized, in or out of full screen, or its appearance changed: AppKit has put its buttons back
        // where it keeps them; placed again on the top line (0568).
        RunEvent::WindowEvent {
            label,
            event: tauri::WindowEvent::Resized(_) | tauri::WindowEvent::Focused(false) | tauri::WindowEvent::ThemeChanged(_) | tauri::WindowEvent::ScaleFactorChanged { .. },
            ..
        } => {
            if let Some(w) = app.get_webview_window(&label) {
                crate::window_buttons::place(&w);
            }
        }
        // The Dock's icon clicked, or the app opened again from the Finder, its window hidden (0244): shown.
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { has_visible_windows: false, .. } => {
            let shell = app.state::<Shared>().inner().clone();
            if !shell.quitting.load(Ordering::SeqCst) {
                tray::show_window(app);
            }
        }
        RunEvent::Exit => {
            let shell = app.state::<Shared>().inner().clone();
            shell.stop_host();
            // A downloaded update, put in place for the next start (not a package: updates.rs).
            if let Err(e) = shell.updates.install_on_exit(app) {
                eprintln!("[updates] could not put the update in place: {e}");
            }
        }
        _ => {}
    });
}

#[cfg(test)]
mod tests {
    use super::{instance_name, may_restart, taking_in, RESTARTS, RESTART_WITHIN};
    use std::time::{Duration, Instant};

    // 0972 (security audit of 2026-12-20, N-3): downloads were taken in under the shared /tmp, in a folder anyone could make.
    #[cfg(unix)]
    #[test]
    fn downloads_are_taken_in_where_only_this_person_reads_them() {
        use std::os::unix::fs::PermissionsExt;
        let at = std::env::temp_dir().join(format!("kuraa-taking-in-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&at);
        // Its folder, left open to everyone: made this person's alone; each download's folder too, made anew.
        let base = at.join("downloads");
        std::fs::create_dir_all(&base).unwrap();
        std::fs::set_permissions(&base, std::fs::Permissions::from_mode(0o777)).unwrap();
        let one = taking_in(&base, "book.pdf").unwrap();
        // A folder an earlier run left under the next name: passed over, not used and not a failure.
        let n: u64 = one.parent().unwrap().file_name().unwrap().to_string_lossy().rsplit('-').next().unwrap().parse().unwrap();
        let left = base.join(format!("{}-{}", std::process::id(), n + 1));
        std::fs::create_dir(&left).unwrap();
        let two = taking_in(&base, "book.pdf").unwrap();
        assert_ne!(one, two);
        assert_ne!(two.parent().unwrap(), left);
        assert_eq!(one.file_name().unwrap(), "book.pdf");
        let mode = |p: &std::path::Path| std::fs::metadata(p).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode(&base), 0o700);
        assert_eq!(mode(one.parent().unwrap()), 0o700);
        // A link where its folder should be: refused, never followed.
        let elsewhere = at.join("elsewhere");
        std::fs::create_dir_all(&elsewhere).unwrap();
        let linked = at.join("linked");
        std::os::unix::fs::symlink(&elsewhere, &linked).unwrap();
        assert!(taking_in(&linked, "book.pdf").is_err());
        assert_eq!(std::fs::read_dir(&elsewhere).unwrap().count(), 0);
        let _ = std::fs::remove_dir_all(&at);
    }

    #[test]
    fn a_host_stopped_of_itself_is_started_again_but_not_again_and_again() {
        let start = Instant::now();
        let mut restarts = Vec::new();
        for i in 0..RESTARTS {
            assert!(may_restart(&mut restarts, start + Duration::from_secs(i as u64)), "restart {i}");
        }
        // One more within the window: said, not started again.
        assert!(!may_restart(&mut restarts, start + Duration::from_secs(60)));
        // Once the first has left the window, again.
        assert!(may_restart(&mut restarts, start + RESTART_WITHIN + Duration::from_secs(1)));
    }

    #[test]
    fn one_app_for_each_data_folder() {
        // The person's own data: the app's own name.
        assert_eq!(instance_name("org.kuraa.desktop", None), "org.kuraa.desktop");
        let base = std::env::temp_dir().join(format!("kuraa-instance-{}", std::process::id()));
        let (one, other) = (base.join("one"), base.join("other"));
        let name = instance_name("org.kuraa.desktop", Some(&one));
        assert!(name.starts_with("org.kuraa.desktop.data") && name.len() == "org.kuraa.desktop.data".len() + 16);
        // The same folder, named another way, is the same app; another folder is another.
        assert_eq!(instance_name("org.kuraa.desktop", Some(&base.join("other").join("..").join("one"))), name);
        assert_ne!(instance_name("org.kuraa.desktop", Some(&other)), name);
        let _ = std::fs::remove_dir_all(base);
    }
}
