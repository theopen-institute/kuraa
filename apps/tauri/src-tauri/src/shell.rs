// What the shell shows and does: the Electron app's main.ts, with the hub in
// its own process (host.rs). The window shows one of the app's own pages (the
// starting page, the launcher: tauri://localhost) or the web client, served by
// this app's hub, or by a host it joined (its own pages, as a browser would show
// them: 0047, 0127). The page learns its connection (ShellConfig) from the
// address the shell sends it to (bridge.ts reads it, and keeps it for reloads),
// and asks the shell things through its commands (bridge.rs), which answer only
// the pages they are for.
use crate::host::Host;
use crate::strings as S;
use crate::updates::Updates;
use base64::Engine;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tauri::window::{ProgressBarState, ProgressBarStatus};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

pub type Shared = Arc<Shell>;

/// The host's handle: replaced where the host is started again after it stopped of itself (0827), so that what asks it
/// afterwards asks the one running.
#[derive(Default)]
pub struct HostSlot(std::sync::RwLock<Option<Arc<Host>>>);

impl HostSlot {
    /// The host running now, if one has started.
    pub fn get(&self) -> Option<Arc<Host>> {
        self.0.read().unwrap_or_else(|e| e.into_inner()).clone()
    }

    /// The host just started, in place of any before it.
    pub fn set(&self, host: Arc<Host>) {
        *self.0.write().unwrap_or_else(|e| e.into_inner()) = Some(host);
    }
}

pub struct Shell {
    pub host: HostSlot,
    pub updates: Updates,
    /// The host stopped, as quitting asks: the app may go.
    pub stopped: AtomicBool,
    /// When the host was started again after stopping of itself (0827): not again and again (desktop.rs, RESTARTS).
    pub restarts: Mutex<Vec<std::time::Instant>>,
    /// Quitting (or restarting to update): the closing page shows while the host stops (0131).
    pub quitting: AtomicBool,
    /// The host being started again, as asked (0944 §5): one at a time.
    restarting_host: AtomicBool,
    /// Every workspace saved, as the app quits: Quit Now may cut what is left short.
    pub saved: AtomicBool,
    /// Quit Now: the app stops waiting for the host.
    cut: AtomicBool,
    /// The host has stopped as the app quits: it goes now, its window not to be shown again (0412).
    gone: AtomicBool,
    /// Each workspace's step as the app quits, in the order they were first heard of (0412): the closing page's list.
    closing: Mutex<Vec<Value>>,
    /// Tests run the app out of sight (KURAA_HIDDEN_WINDOWS=1).
    pub hidden: bool,
    /// Whether the code running has shown it works, this start (0145).
    pub trial: crate::code::Trial,
    state: Mutex<State>,
}

#[derive(Default)]
struct State {
    /// What the page is told (ShellConfig); None on the app's own pages.
    config: Option<Value>,
    /// This app's hub, while the window may show it.
    own: Option<url::Origin>,
    /// A host joined, while the window shows it.
    joined: Option<url::Origin>,
    /// Calls for the page, made once it has loaded.
    pending: Vec<String>,
    loaded: bool,
    /// The page before the one being shown has been left: nothing more comes from it.
    left: bool,
    /// The client's page last shown (the hub's or a joined host's), and whether it has loaded since: the window
    /// going back to the starting page after it had (a mouse's back button, a Backspace the page did not catch) shows it again.
    showing: Option<Url>,
    arrived: bool,
    /// Where the page's address changes, so going there loads it afresh.
    visits: u64,
    zoom: usize,
    log: Option<PathBuf>,
    home: Option<String>,
}

/// Which page a request comes from.
#[derive(PartialEq, Eq, Debug, Clone, Copy)]
pub enum Page {
    /// The app's own (the starting page, the launcher, the updates window's).
    App,
    /// This app's hub's web client.
    Hub,
    /// A joined host's web client: not this app's code, so it may ask little.
    Joined,
    Other,
}

/// Zoom steps, as browsers have them.
const ZOOMS: [f64; 15] = [0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1.0, 1.1, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0, 4.0];
const ZOOM_ACTUAL: usize = 6;

pub const BRIDGE_JS: &str = include_str!("../../build/bridge.js");
pub const UPDATES_JS: &str = include_str!("../../build/updates-bridge.js");

/// One of the app's own pages, as the webview addresses them.
pub fn app_url(path: &str) -> Url {
    let base = if cfg!(any(windows, target_os = "android")) { "http://tauri.localhost/" } else { "tauri://localhost/" };
    Url::parse(base).and_then(|b| b.join(path)).expect("an app page's address")
}

/// Whether an address is one of the app's own pages: the whole origin theirs (scheme, host and port). By the host
/// alone, `http://tauri.localhost:9999/` (any program listening on this computer) was the app, shown in the window
/// and answered as its own page (0136).
pub fn is_app_url(url: &Url) -> bool {
    same_origin(url, &app_url(""))
}

/// Scheme, host and port alike (`tauri:` is no scheme the `url` crate gives an origin to compare).
fn same_origin(url: &Url, with: &Url) -> bool {
    url.scheme() == with.scheme() && url.host_str() == with.host_str() && url.port_or_known_default() == with.port_or_known_default()
}

/// The app's identifier as built (tauri.conf.json's): with data of its own the app runs under another (main.rs).
static IDENTIFIER: OnceLock<String> = OnceLock::new();

pub fn keep_identifier(identifier: String) {
    let _ = IDENTIFIER.set(identifier);
}

/// Where a window's webview keeps its own data, where Tauri would not put it already: on Windows it goes by the
/// app's identifier, so an app running under another (data of its own: the tests) would leave a new WebView2
/// folder behind at every launch. It stays where the identifier as built puts it.
pub fn webview_data(app: &AppHandle) -> Option<PathBuf> {
    let built = IDENTIFIER.get()?;
    if !cfg!(windows) || *built == app.config().identifier {
        return None;
    }
    app.path().local_data_dir().ok().map(|dir| dir.join(built))
}

/// The app started again on the same data (0136; main.rs): this one's window comes forward, and the folder the
/// other was to open (--open) opens here. Its other flags are not taken: they are for an app as it starts.
pub fn second_launch(app: &AppHandle, args: Vec<String>, cwd: String) {
    let shell = app.state::<Shared>().inner().clone();
    if shell.quitting.load(Ordering::SeqCst) {
        return;
    }
    log(app, "[tauri] started again: this one comes forward");
    // Hidden in the menu bar too (0244): a desktop that shows no tray icon still has this way back.
    crate::tray::show_window(app);
    let Some(folder) = folder_to_open(&args, &cwd) else { return };
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e) = shell.open_folder(&app, folder).await {
            error_box(&app, S::folder::COULD_NOT_OPEN, &e).await;
        }
    });
}

/// The folder a launch was to open (`--open <folder>` or `--open=<folder>` among its arguments, the program
/// first), as a full path from the folder it was started in.
fn folder_to_open(args: &[String], cwd: &str) -> Option<String> {
    let mut rest = args.iter().skip(1);
    let mut folder = None;
    while let Some(arg) = rest.next() {
        if arg == "--open" {
            folder = rest.next().cloned();
        } else if let Some(given) = arg.strip_prefix("--open=") {
            folder = Some(given.to_string());
        }
    }
    let folder = folder.filter(|f| !f.is_empty())?;
    Some(std::path::Path::new(cwd).join(folder).to_string_lossy().to_string())
}

/// Whether a web address opens in the default browser (anything else goes nowhere).
pub fn open_outside(app: &AppHandle, url: &Url) {
    // And Zotero's own app showing an item (0177: Open in Zotero), nothing else of its scheme.
    if matches!(url.scheme(), "http" | "https" | "mailto") || (url.scheme() == "zotero" && url.host_str() == Some("select")) {
        use tauri_plugin_opener::OpenerExt;
        if let Err(e) = app.opener().open_url(url.as_str(), None::<&str>) {
            log(app, format!("[tauri] could not open {url}: {e}"));
        }
    }
}

/// A line for the log: the host keeps it; once it has stopped (quitting, putting an update in place), the shell adds it to the file itself.
pub fn log(app: &AppHandle, text: impl Into<String>) {
    let text = text.into();
    let Some(shell) = app.try_state::<Shared>() else { return eprintln!("{text}") };
    if shell.host.get().is_some_and(|h| h.log(&text)) {
        return;
    }
    eprintln!("{text}");
    if let Some(file) = shell.log_file() {
        use std::io::Write;
        let seconds = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        if let Ok(mut f) = std::fs::OpenOptions::new().append(true).open(file) {
            let _ = writeln!(f, "[{seconds}] {text}");
        }
    }
}

impl Shell {
    pub fn new(hidden: bool) -> Shared {
        Arc::new(Shell {
            host: HostSlot::default(),
            updates: Updates::default(),
            stopped: AtomicBool::new(false),
            restarts: Mutex::new(Vec::new()),
            quitting: AtomicBool::new(false),
            restarting_host: AtomicBool::new(false),
            saved: AtomicBool::new(false),
            cut: AtomicBool::new(false),
            gone: AtomicBool::new(false),
            closing: Mutex::new(Vec::new()),
            hidden,
            trial: crate::code::Trial::new(),
            state: Mutex::new(State { zoom: ZOOM_ACTUAL, ..State::default() }),
        })
    }

    pub fn host(&self) -> Result<Arc<Host>, String> {
        self.host.get().ok_or_else(|| "Kuraa's host has not started.".into())
    }

    pub fn set_log(&self, log: Option<PathBuf>, home: Option<String>) {
        let mut s = self.state.lock().unwrap();
        s.log = log;
        s.home = home;
    }

    pub fn log_file(&self) -> Option<PathBuf> {
        self.state.lock().unwrap().log.clone()
    }

    pub fn config(&self) -> Option<Value> {
        self.state.lock().unwrap().config.clone()
    }

    /// Which page an address is.
    pub fn page_of(&self, url: &Url) -> Page {
        if is_app_url(url) {
            return Page::App;
        }
        let s = self.state.lock().unwrap();
        let origin = url.origin();
        if s.own.as_ref() == Some(&origin) {
            Page::Hub
        } else if s.joined.as_ref() == Some(&origin) {
            Page::Joined
        } else {
            Page::Other
        }
    }

    /// Whether the window (or a frame in it) may go to an address: the app's pages, the hub's or the joined host's, and frames' blank pages.
    pub fn may_show(&self, url: &Url) -> bool {
        if url.scheme() == "about" {
            return true;
        }
        // A file the page made (an image, a rendered file), at its own origin.
        if url.scheme() == "blob" {
            return Url::parse(url.path()).map(|inner| self.page_of(&inner) != Page::Other).unwrap_or(false);
        }
        self.page_of(url) != Page::Other
    }

    fn window(app: &AppHandle) -> Option<WebviewWindow> {
        app.get_webview_window("main")
    }

    /// Show a page in the window: with a connection for the client, or none (the app's own pages).
    fn show(&self, app: &AppHandle, mut url: Url, config: Option<Value>) {
        let mut s = self.state.lock().unwrap();
        s.config = config.clone();
        s.loaded = false;
        s.left = false;
        s.showing = config.as_ref().map(|_| url.clone());
        s.arrived = false;
        if let Some(c) = config {
            // A new address each time, so the page loads afresh even where only the connection changed.
            s.visits += 1;
            url.query_pairs_mut().append_pair("kuraa-shell", &s.visits.to_string());
            let encoded = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(c.to_string());
            url.set_fragment(Some(&format!("kuraa-config={encoded}")));
        }
        drop(s);
        if let Some(w) = Self::window(app) {
            if let Err(e) = w.navigate(url) {
                log(app, format!("[tauri] could not show the page: {e}"));
            }
        }
    }

    pub fn show_launcher(&self, app: &AppHandle) {
        {
            let mut s = self.state.lock().unwrap();
            s.own = None;
            s.joined = None;
        }
        self.show(app, app_url("launcher.html"), None);
    }

    /// Your workspaces: the hub, in the client, with `workspace` open if given. The name and email suggested are git's, for `folder` (a folder just opened) or in general.
    /// The host started again (0827): its hub started again too, and the windows shown again only where its address
    /// moved; where it did not, their pages reach it again by themselves, as they do after a moment offline.
    pub async fn hub_again(&self, app: &AppHandle) -> Result<(), String> {
        let hub = self.start_hub(app).await?;
        let url = hub["url"].as_str().ok_or("The host gave no address.")?;
        let origin = Url::parse(&format!("{url}/")).map_err(|e| e.to_string())?.origin();
        let moved = self.state.lock().unwrap().own.as_ref() != Some(&origin);
        if moved {
            self.show_workspaces(app, None, None).await?;
        }
        Ok(())
    }

    pub async fn show_workspaces(&self, app: &AppHandle, workspace: Option<String>, folder: Option<String>) -> Result<(), String> {
        let host = self.host()?;
        let hub = self.start_hub(app).await?;
        let who = host.ask("identity", json!({ "folder": folder })).await?;
        let url = hub["url"].as_str().ok_or("The host gave no address.")?.to_string();
        let page = Url::parse(&format!("{url}/")).map_err(|e| e.to_string())?;
        {
            let mut s = self.state.lock().unwrap();
            s.own = Some(page.origin());
            s.joined = None;
        }
        let mut config = json!({ "hostUrl": url, "token": hub["token"], "name": who["name"], "email": who["email"], "managesHost": true });
        if let Some(w) = workspace {
            config["workspace"] = json!(w);
        }
        self.show(app, page, Some(config));
        Ok(())
    }

    /// This app's hub, started if it is not running: its address and access code. Code on trial whose hub does not
    /// start has not started (0145): code downloaded gives way to the app's own, which starts again at once, so this
    /// never answers (no error to show meanwhile); the app's own looks for a release that fixes it.
    pub(crate) async fn start_hub(&self, app: &AppHandle) -> Result<Value, String> {
        self.trial.hub_asked(std::time::Instant::now());
        match self.host()?.ask("start", json!({})).await {
            // The data folder in use by the `kuraa` host (1000 S1): said, and nothing the code did wrong.
            Ok(hub) if hub["inUse"].is_string() => {
                self.trial.hub_refused();
                Err(hub["inUse"].as_str().unwrap_or_default().to_string())
            }
            Ok(hub) => {
                self.trial.hub_started(std::time::Instant::now());
                Ok(hub)
            }
            Err(e) => {
                if crate::failed_to_start(app, &format!("its hub failed to start: {e}")) {
                    std::future::pending::<()>().await;
                }
                Err(e)
            }
        }
    }

    /// Add a local folder to the workspaces, and open it. False if the person declined.
    pub async fn open_folder(&self, app: &AppHandle, path: String) -> Result<bool, String> {
        let host = self.host()?;
        let folder = host.ask("inspect", json!({ "path": path })).await?;
        let dir = folder["dir"].as_str().unwrap_or(&path).to_string();
        let repo = folder["repoRoot"].as_str().map(String::from);
        if repo.is_none() {
            // Not yet a git repository: say what using it means, in plain words (git is named once, in passing).
            let name = std::path::Path::new(&dir).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| dir.clone());
            let entries = folder["entries"].as_u64().unwrap_or(0);
            if !confirm(app, &S::folder::use_ask(&name), &S::folder::use_detail(entries), S::folder::USE, S::folder::CANCEL).await {
                return Ok(false);
            }
        }
        // Its hub first, which adding would start: one that does not start is the code's failing, not the folder's.
        self.start_hub(app).await?;
        let added = host.ask("add", json!({ "path": repo.clone().unwrap_or(dir), "init": repo.is_none() })).await?;
        let id = added["id"].as_str().map(String::from);
        let at = added["path"].as_str().map(String::from);
        self.show_workspaces(app, id, at).await?;
        Ok(true)
    }

    /// Join a shared host or hub, none of this app's own running: an error to show, or None once its page is loading.
    pub async fn join(&self, app: &AppHandle, url: String, token: String) -> Result<Option<String>, String> {
        let host = self.host()?;
        let base = url.trim_end_matches('/').to_string();
        if let Some(problem) = host.ask("join", json!({ "url": base, "token": token })).await?.as_str() {
            return Ok(Some(problem.to_string()));
        }
        let page = Url::parse(&format!("{base}/")).map_err(|e| e.to_string())?;
        host.ask("stop", json!({})).await?;
        let home = self.state.lock().unwrap().home.clone();
        let who = host.ask("identity", json!({ "folder": home })).await?;
        {
            let mut s = self.state.lock().unwrap();
            s.own = None;
            s.joined = Some(page.origin());
        }
        let config = json!({ "hostUrl": base, "token": token, "name": who["name"], "email": who["email"], "managesHost": false });
        self.show(app, page, Some(config));
        Ok(None)
    }

    /// Back to the launcher, stopping this app's hub (which writes and commits).
    pub async fn leave(&self, app: &AppHandle) -> Result<(), String> {
        self.host()?.ask("stop", json!({})).await?;
        self.show_launcher(app);
        Ok(())
    }

    /// The launcher's Open folder…: this app's own workspaces opened with it. (Where they are open, Add a workspace…
    /// is the page's own, in File.)
    pub async fn pick_folder(&self, app: &AppHandle) {
        let Some(path) = choose_folder(app, S::folder::CHOOSE).await else { return };
        if let Err(e) = self.open_folder(app, path).await {
            error_box(app, S::folder::COULD_NOT_OPEN, &e).await;
        }
    }

    /// Settings: the client's window, in the page (this app's own workspaces opened first, from the launcher).
    pub async fn show_preferences(&self, app: &AppHandle) {
        if self.config().is_none() {
            if let Err(e) = self.show_workspaces(app, None, None).await {
                return error_box(app, S::errors::WORKSPACES, &e).await;
            }
        }
        self.emit(app, "preferences", Value::Null);
    }

    /// Tell the page something (bridge.ts's handlers), once it has loaded.
    pub fn emit(&self, app: &AppHandle, event: &str, value: Value) {
        let call = format!("window.__kuraaShell&&window.__kuraaShell.emit({},{})", json!(event), value);
        let flush = {
            let mut s = self.state.lock().unwrap();
            s.pending.push(call);
            s.loaded
        };
        if flush {
            self.flush(app);
        }
    }

    fn flush(&self, app: &AppHandle) {
        let calls = std::mem::take(&mut self.state.lock().unwrap().pending);
        if let Some(w) = Self::window(app) {
            for c in calls {
                let _ = w.eval(c);
            }
        }
    }

    pub fn page_loading(&self) {
        let mut s = self.state.lock().unwrap();
        s.loaded = false;
        s.left = true;
    }

    pub fn page_loaded(&self, app: &AppHandle, url: &Url) {
        if let Some(page) = self.page_again(url) {
            log(app, "[tauri] the window went back to the starting page: showing your workspaces again");
            let config = self.config();
            return self.show(app, page, config);
        }
        self.state.lock().unwrap().loaded = true;
        self.flush(app);
    }

    /// The page to show again, if the one loaded is the starting page while the client's page, once loaded, is
    /// what the window shows: the starting page is the window's first, and nothing else moves it on, so going back
    /// to it (or reloading it there) left the window on "Opening your workspaces…" for good.
    fn page_again(&self, url: &Url) -> Option<Url> {
        let page = self.page_of(url);
        let mut s = self.state.lock().unwrap();
        if matches!(page, Page::Hub | Page::Joined) {
            s.arrived = true;
            return None;
        }
        let starting = page == Page::App && url.path() == app_url("starting.html").path();
        if starting && s.arrived && s.config.is_some() {
            return s.showing.clone();
        }
        None
    }

    /// Zoom the window's page in (1), out (-1), or back to its actual size (0).
    /// The window's zoom as it stands: the page's pixels are this many of the window's points.
    pub fn zoom_level(&self) -> f64 {
        ZOOMS[self.state.lock().unwrap().zoom]
    }

    pub fn zoom(&self, app: &AppHandle, by: i32) {
        let level = {
            let mut s = self.state.lock().unwrap();
            s.zoom = match by {
                0 => ZOOM_ACTUAL,
                1 => (s.zoom + 1).min(ZOOMS.len() - 1),
                _ => s.zoom.saturating_sub(1),
            };
            ZOOMS[s.zoom]
        };
        if let Some(w) = Self::window(app) {
            let _ = w.set_zoom(level);
        }
    }

    /// Save every workspace, quit, put the update in place, and start again (the window saying so meanwhile).
    pub fn restart_to_update(self: &Arc<Self>, app: &AppHandle) {
        if self.updates.ready().is_none() {
            return;
        }
        let shell = self.clone();
        let app = app.clone();
        std::thread::spawn(move || {
            // Code alone (0145) asks for nothing: it is in place already, and runs once the app starts again.
            if shell.updates.asks_password() {
                // A package: installed first, the app running as ever (the password asked for meanwhile), so one
                // refused or failed stops nothing, and is said; once in place, the app quits as it always does
                // (saving every workspace first) and starts again (0051, 0136).
                log(&app, "[updates] installing the package: the system asks for an administrator's password");
                match shell.updates.install(&app) {
                    Ok(true) => {
                        shell.close_for_restart(&app);
                        crate::relaunch::restart(&app);
                    }
                    Ok(false) => {}
                    Err(e) => tauri::async_runtime::block_on(error_box(&app, S::updates::TITLE, &S::updates::not_installed(&e))),
                }
                return;
            }
            shell.close_for_restart(&app);
            if let Err(e) = shell.updates.install(&app) {
                log(&app, format!("[updates] could not put the update in place: {e}"));
            }
            crate::relaunch::restart(&app);
        });
    }

    /// Save every workspace, quit and start again, no update asked for (the window saying so meanwhile): Restart Kuraa,
    /// where a component removed is still in use until the app starts again (0900). An update downloaded meanwhile is
    /// put in place as the app quits, as at any quit.
    pub fn restart_app(self: &Arc<Self>, app: &AppHandle) {
        let shell = self.clone();
        let app = app.clone();
        std::thread::spawn(move || {
            shell.close_for_restart(&app);
            crate::relaunch::restart(&app);
        });
    }

    /// The host started again, the app and its window kept (0944 §5): every workspace saved and the host stopped, as
    /// quitting stops it (a host stopped so is not one that stopped of itself, 0827: not counted, nothing said), then
    /// started again on the same port and access code, the components waiting in the Components folder put in place
    /// as it starts. Answers once its hub has started again; the page that asked loads itself again for their page
    /// halves. The code the app runs stays the one chosen as it started (0145): an update of the app's code still waits
    /// for the app to start again. None while the app quits, or while another restart of the host is under way.
    pub async fn restart_host(self: &Arc<Self>, app: &AppHandle) -> Result<(), String> {
        if self.quitting.load(Ordering::SeqCst) {
            return Err(S::errors::QUITTING.into());
        }
        if self.restarting_host.swap(true, Ordering::SeqCst) {
            return Err(S::errors::RESTARTING_HOST.into());
        }
        let result = async {
            let host = self.host()?;
            tauri::async_runtime::spawn_blocking(move || host.quit(std::time::Duration::from_secs(60), &AtomicBool::new(false)))
                .await
                .map_err(|e| e.to_string())?;
            // What stopping it told the closing page is not the app quitting.
            self.saved.store(false, Ordering::SeqCst);
            self.closing.lock().unwrap().clear();
            crate::start_host(app, true)?;
            self.start_hub(app).await.map(|_| ())
        }
        .await;
        self.restarting_host.store(false, Ordering::SeqCst);
        match &result {
            Ok(()) => log(app, "[tauri] the host started again, as asked (0944)"),
            Err(e) => log(app, format!("[tauri] the host could not be started again, as asked: {e}")),
        }
        result
    }

    /// Before a restart: the window's state kept for the next start, the closing page shown, and the host stopped
    /// (every workspace saved first). Blocks: on a thread of its own.
    fn close_for_restart(&self, app: &AppHandle) {
        crate::tray::before_restart(app);
        to_the_closing_page(app);
        self.close_down(app, true);
    }

    /// Stop the host as the app quits (or restarts to update), saying so in the window, never a page that has lost
    /// its host (0131): every workspace's edits saved, then what is still to go sent, a while at most. Done once the
    /// host has stopped, or once Quit Now is pressed (only offered when everything is saved). Blocks: on a thread of
    /// its own.
    pub fn close_down(&self, app: &AppHandle, restart: bool) {
        if self.quitting.swap(true, Ordering::SeqCst) {
            return;
        }
        crate::own_windows::leaving(app);
        // The page first, while the host still listens: what the client had still to send goes as it is left. The
        // closing page then loads while the host stops (1157): it asks for the steps so far as it starts. Not waited
        // for long.
        if let Some(w) = Self::window(app) {
            // The Dock's (taskbar's) icon says it is busy too, until the app has gone (0412).
            let _ = w.set_progress_bar(ProgressBarState { status: Some(ProgressBarStatus::Indeterminate), progress: None });
            // Kept in the menu bar, its window hidden: nothing would show the app is still at work. Shown, should
            // stopping take more than a moment (most quits are over by then).
            if !self.hidden && !w.is_visible().unwrap_or(true) {
                let app = app.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(1500));
                    let shell = app.state::<Shared>().inner().clone();
                    if !shell.gone.load(Ordering::SeqCst) {
                        eprintln!("[tauri] closing: taking a while, the window shown");
                        crate::tray::show_window(&app);
                    }
                });
            }
            eprintln!("[tauri] closing: the closing page shown");
            self.show(app, app_url(if restart { "closing.html?restart=1" } else { "closing.html" }), None);
            eprintln!("[tauri] closing: the closing page asked for");
            let until = std::time::Instant::now() + Duration::from_secs(1);
            while !self.state.lock().unwrap().left && std::time::Instant::now() < until {
                std::thread::sleep(Duration::from_millis(20));
            }
            log(app, format!("[tauri] {}: the window says so while every workspace is saved", if restart { "restarting" } else { "closing" }));
        }
        self.stop_host();
        self.gone.store(true, Ordering::SeqCst);
    }

    /// Everything saved, as the app quits (the host says so): the closing page offers Quit Now.
    pub fn closing_saved(&self, app: &AppHandle) {
        self.saved.store(true, Ordering::SeqCst);
        self.emit(app, "closing-saved", Value::Null);
    }

    /// A workspace's step as the app quits (0412: `{ workspace, name, phase, online, devices }`): kept, in place of its
    /// last, and the whole list told to the closing page.
    pub fn closing_step(&self, app: &AppHandle, step: &Value) {
        let mut step = step.clone();
        if let Some(o) = step.as_object_mut() {
            o.remove("event");
        }
        let list = {
            let mut list = self.closing.lock().unwrap();
            let id = step.get("workspace").cloned();
            match list.iter_mut().find(|s| s.get("workspace") == id.as_ref()) {
                Some(s) => *s = step,
                None => list.push(step),
            }
            Value::Array(list.clone())
        };
        self.emit(app, "closing-steps", list);
    }

    /// Each workspace's step so far, as the app quits (0412).
    pub fn closing_steps(&self) -> Value {
        Value::Array(self.closing.lock().unwrap().clone())
    }

    /// Quit Now (the closing page's, or asked to quit again): the app stops waiting for the host, once everything is saved; never sooner.
    pub fn quit_now(&self) {
        if self.saved.load(Ordering::SeqCst) {
            self.cut.store(true, Ordering::SeqCst);
        }
    }

    /// Stop the host (it writes and commits what is pending), once.
    pub fn stop_host(&self) {
        if self.stopped.swap(true, Ordering::SeqCst) {
            return;
        }
        if let Some(host) = self.host.get() {
            host.quit(Duration::from_secs(60), &self.cut);
        }
    }
}

/// How updating stands, changed (updates.rs): the Dock or taskbar icon's bar, the updates window, and the page once one is ready.
pub fn update_status(app: &AppHandle, status: &Value) {
    let kind = status.get("kind").and_then(Value::as_str).unwrap_or("");
    if let Some(w) = app.get_webview_window("main") {
        let bar = if kind == "downloading" {
            match status.pointer("/progress/percent").and_then(Value::as_f64) {
                Some(p) => ProgressBarState { status: Some(ProgressBarStatus::Normal), progress: Some(p.clamp(0.0, 100.0) as u64) },
                None => ProgressBarState { status: Some(ProgressBarStatus::Indeterminate), progress: None },
            }
        } else {
            ProgressBarState { status: Some(ProgressBarStatus::None), progress: None }
        };
        let _ = w.set_progress_bar(bar);
    }
    if let Some(w) = app.get_webview_window("updates") {
        let _ = w.eval(format!("window.__kuraaUpdates&&window.__kuraaUpdates({status})"));
    }
    // A release held for servers it would leave behind (0293): the page says so, with Update Anyway; once for each
    // release and servers held for (`news`), not at every look.
    if kind == "held" && status["news"].as_bool() == Some(true) && app.try_state::<Shared>().is_some() {
        crate::people::emit_all(app, "update-held", json!({ "version": status["version"], "servers": status["servers"], "notes": status["notes"], "text": status["text"], "earlier": status["earlier"] }));
    }
    if kind == "ready" {
        crate::tray::update_ready(app);
        if let Some(shell) = app.try_state::<Shared>() {
            crate::people::emit_all(app, "update-ready", json!({ "version": status["version"], "notes": status["notes"], "text": status["text"], "earlier": status["earlier"] }));
            // The system's notification too (0391), once for each version, where the person wants it (the host says).
            let version = status["version"].as_str().unwrap_or_default().to_string();
            let mut told = UPDATE_TOLD.lock().unwrap_or_else(|e| e.into_inner());
            if !version.is_empty() && told.as_deref() != Some(version.as_str()) {
                if let Some(host) = shell.host.get() {
                    host.tell("notice", json!({ "notice": { "kind": "update", "title": crate::strings::updates::ready(&version), "body": crate::strings::updates::READY_BODY, "tag": "update" } }));
                }
                *told = Some(version);
            }
        }
    }
}

/// The version whose update the system's notifications have told of (0391): told once.
static UPDATE_TOLD: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);

/// Restarting to update: the updates window closed and the app's window brought forward, showing the closing page
/// that says how saving and syncing go (it was left behind the updates window, which stayed open over it).
fn to_the_closing_page(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("updates") {
        let _ = w.close();
    }
    crate::tray::show_window(app);
}

/// Check for Updates…: a small window of the app's own, over the main one, that stays open and shows how updating goes, as it goes (updates.html).
pub async fn show_updates(app: &AppHandle) {
    let shell = app.state::<Shared>().inner().clone();
    if let Some(w) = app.get_webview_window("updates") {
        let _ = w.set_focus();
    } else {
        let mut builder = WebviewWindowBuilder::new(app, "updates", WebviewUrl::App("updates.html".into()))
            .title(S::updates::TITLE)
            .inner_size(440.0, 150.0)
            .resizable(false)
            .minimizable(false)
            .maximizable(false)
            .visible(!shell.hidden)
            // The version of the code running (0145), which the bridge does not carry: the shell's fingerprint would
            // change at every release.
            .initialization_script(format!("window.__kuraaVersion={};\n{UPDATES_JS}", json!(crate::code::running(app).version)))
            .on_navigation(|url| is_app_url(url));
        if let Some(dir) = webview_data(app) {
            builder = builder.data_directory(dir);
        }
        if let Some(main) = app.get_webview_window("main") {
            builder = match builder.parent(&main) {
                Ok(b) => b,
                Err(e) => return log(app, format!("[tauri] the updates window: {e}")),
            };
        }
        if let Err(e) = builder.build() {
            return log(app, format!("[tauri] the updates window: {e}"));
        }
    }
    if let Some(why) = crate::updates::why_not(app) {
        return update_status(app, &json!({ "kind": "off", "why": why }));
    }
    // Asked for: Kuraa's components looked for now too (the hubs read their catalogue, 0944), whether or not the device
    // looks on its own (0964).
    if let Ok(host) = shell.host() {
        host.tell("lookNow", json!({}));
    }
    // How it stands now where it is downloading already; else it looks, and shows how that goes, though one is ready.
    match shell.updates.status() {
        Some(s) if s["kind"].as_str() == Some("downloading") => update_status(app, &s),
        _ => shell.updates.check(app, true).await,
    }
}

/// A folder the person picks with the system's dialog, or None.
pub async fn choose_folder(app: &AppHandle, title: &str) -> Option<String> {
    if let Some(answer) = crate::testing::folder_answer() {
        return answer;
    }
    let mut dialog = app.dialog().file().set_title(title);
    if let Some(w) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&w);
    }
    let picked = tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_folder()).await.ok().flatten()?;
    picked.into_path().ok().map(|p| p.to_string_lossy().to_string())
}

/// Ask the person: true for `ok`.
pub async fn confirm(app: &AppHandle, message: &str, detail: &str, ok: &str, cancel: &str) -> bool {
    if let Some(answer) = crate::testing::confirm_answer(message) {
        return answer;
    }
    let mut dialog = app
        .dialog()
        .message(detail)
        .title(message)
        .kind(MessageDialogKind::Info)
        .buttons(MessageDialogButtons::OkCancelCustom(ok.into(), cancel.into()));
    if let Some(w) = app.get_webview_window("main") {
        dialog = dialog.parent(&w);
    }
    tauri::async_runtime::spawn_blocking(move || dialog.blocking_show()).await.unwrap_or(false)
}

/// Say that something went wrong.
pub async fn error_box(app: &AppHandle, title: &str, message: &str) {
    log(app, format!("[tauri] {title}: {message}"));
    if crate::testing::active() {
        return;
    }
    let mut dialog = app.dialog().message(message).title(title).kind(MessageDialogKind::Error);
    if let Some(w) = app.get_webview_window("main") {
        dialog = dialog.parent(&w);
    }
    let _ = tauri::async_runtime::spawn_blocking(move || dialog.blocking_show()).await;
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(s: &str) -> Url {
        Url::parse(s).expect("an address")
    }

    #[test]
    fn the_apps_pages_are_its_whole_origin() {
        // As the webview addresses them on Windows, and elsewhere.
        let windows = url("http://tauri.localhost/");
        assert!(same_origin(&url("http://tauri.localhost/launcher.html"), &windows));
        assert!(same_origin(&url("http://tauri.localhost:80/closing.html?restart=1"), &windows));
        assert!(!same_origin(&url("http://tauri.localhost:9999/"), &windows));
        assert!(!same_origin(&url("https://tauri.localhost/"), &windows));
        assert!(!same_origin(&url("http://tauri.localhost.example.com/"), &windows));
        assert!(!same_origin(&url("tauri://localhost/"), &windows));
        let others = url("tauri://localhost/");
        assert!(same_origin(&url("tauri://localhost/launcher.html"), &others));
        assert!(!same_origin(&url("tauri://elsewhere/launcher.html"), &others));
        assert!(!same_origin(&url("tauri://localhost:9999/"), &others));
        assert!(!same_origin(&url("http://tauri.localhost/"), &others));
        assert!(!same_origin(&url("http://localhost/"), &others));
    }

    #[test]
    fn a_second_launch_says_which_folder_it_was_to_open() {
        let args = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let at = |folder: &str| Some(std::path::Path::new("/home/ada").join(folder).to_string_lossy().to_string());
        assert_eq!(folder_to_open(&args(&["Kuraa", "--open", "notes"]), "/home/ada"), at("notes"));
        assert_eq!(folder_to_open(&args(&["Kuraa", "--engine", "none", "--open=notes"]), "/home/ada"), at("notes"));
        // A full path stays as given.
        assert_eq!(folder_to_open(&args(&["Kuraa", "--open", "/srv/notes"]), "/home/ada"), Some("/srv/notes".into()));
        assert_eq!(folder_to_open(&args(&["Kuraa"]), "/home/ada"), None);
        assert_eq!(folder_to_open(&args(&["Kuraa", "--open"]), "/home/ada"), None);
        // The program's own name is no flag.
        assert_eq!(folder_to_open(&args(&["--open", "notes"]), "/home/ada"), None);
    }

    #[test]
    fn a_page_is_the_apps_the_hubs_the_joined_hosts_or_none_of_them() {
        let shell = Shell::new(true);
        assert_eq!(shell.page_of(&app_url("launcher.html")), Page::App);
        // Another program on this computer, at the name the app's pages have on Windows: never the app.
        assert_eq!(shell.page_of(&url("http://tauri.localhost:9999/")), Page::Other);
        assert!(!shell.may_show(&url("http://tauri.localhost:9999/")));
        assert!(!shell.may_show(&url("blob:http://tauri.localhost:9999/1b9d6bcd")));
        assert!(shell.may_show(&app_url("starting.html")));
        assert!(shell.may_show(&url("about:blank")));

        assert_eq!(shell.page_of(&url("http://127.0.0.1:4321/")), Page::Other);
        shell.state.lock().unwrap().own = Some(url("http://127.0.0.1:4321/").origin());
        assert_eq!(shell.page_of(&url("http://127.0.0.1:4321/w/one")), Page::Hub);
        assert_eq!(shell.page_of(&url("http://127.0.0.1:4322/")), Page::Other);
        assert!(shell.may_show(&url("blob:http://127.0.0.1:4321/1b9d6bcd")));
        shell.state.lock().unwrap().joined = Some(url("https://host.example/").origin());
        assert_eq!(shell.page_of(&url("https://host.example/w/one")), Page::Joined);
        assert_eq!(shell.page_of(&url("http://host.example/")), Page::Other);
    }

    #[test]
    fn the_starting_page_once_the_client_has_loaded_shows_it_again() {
        let shell = Shell::new(true);
        let hub = url("http://127.0.0.1:4321/");
        // As show() leaves it, sending the window to the hub's client.
        let showing = |shell: &Shell| {
            let mut s = shell.state.lock().unwrap();
            s.own = Some(hub.origin());
            s.config = Some(serde_json::json!({ "managesHost": true }));
            s.showing = Some(hub.clone());
            s.arrived = false;
        };
        // The window's first page, as the app starts: nothing to show yet.
        assert_eq!(shell.page_again(&app_url("starting.html")), None);
        // The hub's client asked for, but the starting page finishing only now: not shown twice.
        showing(&shell);
        assert_eq!(shell.page_again(&app_url("starting.html")), None);
        // The client loaded; then back to the starting page (a mouse's back button, a Backspace the page did not catch), or reloaded there.
        assert_eq!(shell.page_again(&url("http://127.0.0.1:4321/?kuraa-shell=1")), None);
        assert_eq!(shell.page_again(&app_url("starting.html")), Some(hub.clone()));
        assert_eq!(shell.page_again(&app_url("starting.html")), Some(hub.clone()));
        // The app's other pages are where the shell sent the window: left alone.
        assert_eq!(shell.page_again(&app_url("launcher.html")), None);
        assert_eq!(shell.page_again(&app_url("closing.html?restart=1")), None);
        // The launcher shown (no connection): the starting page is nothing to come back from.
        shell.state.lock().unwrap().config = None;
        assert_eq!(shell.page_again(&app_url("starting.html")), None);
    }
}
