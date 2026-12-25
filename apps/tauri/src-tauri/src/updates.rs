// The app updating itself (decision 0127, as 0051 had it for the Electron app),
// with Tauri's updater: it looks where the build says (tauri.conf.json's
// plugins.updater, written by scripts/build.mjs from KURAA_UPDATES), downloads a
// newer release in the background, checked against the key built in, and puts it
// in place when the app quits, or at once when the person says so (Restart now).
//
// It looks a minute after starting, every four hours, when the app's menu asks
// (Check for Updates…, whose window shows how it goes), when a device of a
// workspace runs a newer kuraa than this one (the host says so), and at once when
// the app's own code fails as it starts (main.rs, `look_now`: else a release
// whose host stops within its first minute would never be replaced). Whoever listens
// (shell.rs) hears how updating stands as it changes: looking, downloading and how
// far, ready, failed; in the shape the updates window's page draws (the Electron
// app's update-view.ts: UpdateStatus). Downloading and ready carry where the
// release's notes are (latest.json's notesUrl, an https address; decision 0143),
// and the notes themselves where the release has them (latest.json's notes, the
// Markdown pnpm release wrote, 0261), which the updates window and the page's
// notice show in the app (0262); without them, the page opens in the browser.
// With them go the notes of the releases between the code running and this one
// (latest.json's history, 0296), so a copy several releases behind shows them all.
//
// Looking on its own can be turned off (Settings › This computer, 0964; the host keeps the choice and says it,
// `looks`): then the minute after starting, the four hours and a newer device look for nothing, and only what the
// person asks for does (Check for Updates…, Download Now, Update Anyway), and the look when the app's own code fails
// as it starts, when there is no host to ask and no other way to a release that starts.
//
// An update ready does not stop it looking (0296): a newer release found meanwhile
// is downloaded quietly, the one ready still offered, and takes its place once it
// is ready, so whoever waits to restart is not then offered the next at once. Where
// the person asked (Check for Updates…), its window shows that look and download
// instead, and the one ready again only if there is none newer.
//
// A release that would leave a server behind (0293): before anything is downloaded, the host is asked whether to hold
// it (`updateHold`, given latest.json's protocol and minProtocol, and whether the person said Update Anyway for it),
// and decides (0613 §4.9: the host's update-hold.ts, the week's hold and <data>/update-held.json with it): held where
// servers of the workspaces would no longer sync with it and do not update themselves. Held, nothing is downloaded,
// and it is said (the updates window and the page's notice, with Update Anyway); this only shows what it is told.
//
// Code-only updates (0145, code.rs): the version compared is the code's running,
// not the shell's. A release with code for this shell (latest.json's `code`, the
// shell's fingerprint) is taken as that alone: its manifest checked against its
// signature, its files downloaded, unpacked and checked into <data>/code, run at
// the next start; nothing to put in place, and no password asked for. Anything
// else, or code that could not be downloaded, is the whole app, as before.
//
// On Linux, an AppImage replaces itself; a .deb or .rpm package is installed
// with dpkg or rpm, as root, so the system asks for an administrator's password
// (pkexec): only when the person says so (Restart now), never on quitting, and
// before anything is stopped, so saying no leaves the app as it was, with what
// it downloaded (0051, 0136).
//
// Not in a build without a place to look (no KURAA_UPDATES), nor run from the
// repository (`tauri dev`).
use serde_json::{json, Value};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::utils::config::BundleType;
use tauri::{AppHandle, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Looked for again this often while the app runs.
const EVERY: Duration = Duration::from_secs(4 * 3600);
/// Not looked for more often than this unless asked.
const AT_MOST: Duration = Duration::from_secs(10 * 60);
/// A code manifest is a few kilobytes; none larger is read.
const MANIFEST_MOST: usize = 1024 * 1024;
/// Nor code larger than this (it is about 2 MB).
const CODE_MOST: u64 = 200 * 1024 * 1024;

/// What looking found.
enum Found {
    /// Nothing newer.
    Nothing,
    /// A release, downloaded and ready.
    Ready(String),
    /// A release not downloaded, as it would leave these servers behind (0293): what it says of itself ({ version,
    /// notes, text, earlier }, 0296), and the host's `leftBehind`.
    Held(Value, Value),
    /// A release not downloaded on its own while the device saves data (0389): what it says of itself.
    Waiting(Value),
}

/// Whether the device saves its data now (0389), as the host's budget says: the facts and this device's choices. Not
/// known (the host not running, or older): not saved, as before this.
async fn saving_data(app: &AppHandle) -> bool {
    let Ok(host) = app.state::<crate::shell::Shared>().host() else { return false };
    matches!(host.ask("budget", json!({})).await, Ok(b) if b.get("data").and_then(Value::as_str) == Some("save"))
}

/// Whether the device looks for updates on its own (0964), as the host says its people chose (`looks`). Not known (the
/// host not running, or older): it looks, as before this.
async fn looks(app: &AppHandle) -> bool {
    let Ok(host) = app.state::<crate::shell::Shared>().host() else { return true };
    looks_as(&host.ask("looks", json!({})).await)
}

/// What the host's `looks` answers, read: off only where it says so.
fn looks_as(answer: &Result<Value, String>) -> bool {
    !matches!(answer, Ok(a) if a.get("on").and_then(Value::as_bool) == Some(false))
}

/// The servers a release is held for, as the host's `updateHold` answers (0293, 0613 §4.9): none, it goes ahead.
fn held_for(answer: &Value) -> Option<Value> {
    let servers = answer.get("servers").filter(|s| s.as_array().is_some_and(|a| !a.is_empty()))?;
    (answer.get("hold").and_then(Value::as_bool) == Some(true)).then(|| servers.clone())
}

/// What is downloaded and ready, and what its release says (its notes): one at a time, behind an Arc.
struct Pending {
    what: Ready,
    /// { version, notes, text, earlier }, as the status and the page have them.
    about: Value,
}

#[allow(clippy::large_enum_variant)]
enum Ready {
    /// The whole app, to put in place.
    Full(Update, Vec<u8>),
    /// Code alone, in place already (code.rs): run at the next start.
    Code(String),
}

#[derive(Default)]
pub struct Updates {
    status: Mutex<Option<Value>>,
    /// The update downloaded, ready.
    ready: Mutex<Option<Arc<Pending>>>,
    last: Mutex<Option<Instant>>,
    checking: Mutex<bool>,
    /// Being put in place (a package's password asked for meanwhile): not begun twice.
    installing: Mutex<bool>,
    /// The version the person said to update to though it leaves servers behind (Update Anyway, 0293).
    anyway: Mutex<Option<String>>,
    /// The last release held, and the servers it was held for, the page told of (0293): told again only if it changes.
    told_held: Mutex<Option<String>>,
    /// While one is ready: how looking for a newer, or downloading it, goes; none once that is over.
    newer: Mutex<Option<Value>>,
    /// The person asked for the look under way: how it goes is shown though one is ready, else its window went on
    /// offering the older one, and Restart now took that.
    asked: Mutex<bool>,
    /// Not looking on its own, as its person chose (0964), and the log told so: said once, not at every look passed over.
    told_off: Mutex<bool>,
}

/// The most of a release's notes shown, in characters: notes are a page or two, and latest.json is not signed.
const NOTES_MAX: usize = 32_000;
/// The most earlier releases whose notes are shown with an update's (as many as latest.json carries, 0296).
const EARLIER_MOST: usize = 20;

/// A release's notes, as its latest.json has them (notes, Markdown, as Tauri's updater names the field), or none.
/// Shown as Markdown with no HTML of its own (the page's releaseNotes.ts), so the text is only cut to a size here.
fn text_of(manifest: &Value) -> Option<String> {
    let text = manifest.get("notes")?.as_str()?.trim();
    (!text.is_empty()).then(|| text.chars().take(NOTES_MAX).collect())
}

/// The notes of the releases between the code running and the one found (latest.json's history, 0296), newest first:
/// each { version, notes, text }, as the release found has them, those without notes left out.
fn earlier_of(manifest: &Value, running: Option<&semver::Version>, found: &semver::Version) -> Vec<Value> {
    let Some(history) = manifest.get("history").and_then(Value::as_array) else { return vec![] };
    let mut earlier: Vec<(semver::Version, Value)> = history
        .iter()
        .filter_map(|h| {
            let version = semver::Version::parse(h.get("version")?.as_str()?).ok()?;
            let between = running.is_none_or(|r| &version > r) && &version < found;
            let text = text_of(h)?;
            between.then(|| (version.clone(), json!({ "version": version.to_string(), "notes": notes_of(h), "text": text })))
        })
        .collect();
    earlier.sort_by(|a, b| b.0.cmp(&a.0));
    earlier.dedup_by(|a, b| a.0 == b.0);
    earlier.into_iter().take(EARLIER_MOST).map(|(_, v)| v).collect()
}

/// Where a release's notes are, as its latest.json says (notesUrl): an https address, or none.
fn notes_of(manifest: &Value) -> Option<String> {
    let url = url::Url::parse(manifest.get("notesUrl")?.as_str()?).ok()?;
    (url.scheme() == "https").then(|| url.to_string())
}

/// This platform as latest.json names it (darwin-aarch64, linux-x86_64, windows-x86_64, …).
fn platform_key() -> String {
    let os = match std::env::consts::OS {
        "macos" => "darwin",
        other => other,
    };
    format!("{os}-{}", std::env::consts::ARCH)
}

/// A release's code for this platform, if it is for this shell: its manifest's address, signature, and archive's
/// address (latest.json's `code`, 0145).
fn code_for(manifest: &Value, shell: &str) -> Option<(String, String, String)> {
    let code = manifest.get("code")?.get(platform_key())?;
    let text = |k: &str| code.get(k).and_then(Value::as_str).map(String::from);
    if text("shell")? != shell {
        return None;
    }
    Some((text("manifest")?, text("signature")?, text("archive")?))
}

/// Whether a build of this kind is a package (.deb, .rpm), which only an administrator installs.
fn is_package(kind: Option<BundleType>) -> bool {
    matches!(kind, Some(BundleType::Deb | BundleType::Rpm))
}

/// Whether putting an update in place asks for an administrator's password: this copy was installed from a package.
pub fn asks_password() -> bool {
    is_package(tauri::utils::platform::bundle_type())
}

/// Whether this build can update itself, and if not, why.
pub fn why_not(app: &AppHandle) -> Option<String> {
    if cfg!(debug_assertions) {
        return Some("run from the repository".into());
    }
    if !app.config().plugins.0.contains_key("updater") {
        return Some("built without a place to look for updates (KURAA_UPDATES)".into());
    }
    None
}

impl Updates {
    pub fn status(&self) -> Option<Value> {
        self.status.lock().unwrap().clone()
    }

    /// What the updates window shows: how updating stands, or, where the person asked for a look while one is ready, how
    /// that look goes.
    pub fn shown(&self) -> Option<Value> {
        let newer = if *self.asked.lock().unwrap() { self.newer.lock().unwrap().clone() } else { None };
        newer.or_else(|| self.status())
    }

    /// The version downloaded and ready, if any.
    pub fn ready(&self) -> Option<String> {
        self.ready.lock().unwrap().as_ref().map(|r| match &r.what {
            Ready::Full(update, _) => update.version.clone(),
            Ready::Code(version) => version.clone(),
        })
    }

    /// The update downloaded and ready, if any, as the page is told of it: { version, notes, text, earlier } (where
    /// its release notes are, the notes, and the notes of the releases between the code running and it, 0296).
    pub fn ready_about(&self) -> Option<Value> {
        self.ready.lock().unwrap().as_ref().map(|r| r.about.clone())
    }

    /// Whether what is ready asks for an administrator's password to put in place: the whole app, installed from a package.
    pub fn asks_password(&self) -> bool {
        asks_password() && self.ready.lock().unwrap().as_ref().is_some_and(|r| matches!(r.what, Ready::Full(..)))
    }

    /// Open the notes of the release the updates window shows (being downloaded, or ready) in the browser, if it has any.
    pub fn open_notes(&self, app: &AppHandle) {
        let notes = self.status().and_then(|s| s.get("notes").and_then(Value::as_str).map(String::from));
        if let Some(url) = notes.and_then(|n| url::Url::parse(&n).ok()) {
            crate::shell::open_outside(app, &url);
        }
    }

    /// How updating stands, changed. While an update is ready it stays what is shown until a newer one is (0296):
    /// looking again, and downloading a newer one, go on quietly, but where the person asked for it: that is shown as it
    /// goes, and then the one ready again, if there was none newer.
    fn set(&self, app: &AppHandle, status: Value) {
        if status.get("kind").and_then(Value::as_str) != Some("ready") && self.ready.lock().unwrap().is_some() {
            *self.newer.lock().unwrap() = under_way(&status).then_some(status);
            if *self.asked.lock().unwrap() {
                self.show(app);
            }
            return;
        }
        *self.newer.lock().unwrap() = None;
        *self.status.lock().unwrap() = Some(status.clone());
        crate::shell::update_status(app, &status);
    }

    /// What the updates window shows, shown.
    pub fn show(&self, app: &AppHandle) {
        if let Some(status) = self.shown() {
            crate::shell::update_status(app, &status);
        }
    }

    fn kind(&self) -> Option<String> {
        self.status.lock().unwrap().as_ref().and_then(|s| s.get("kind")).and_then(Value::as_str).map(String::from)
    }

    /// Look for one now (`asked`: the person asked, so even if it looked moments ago), and download it: one newer than
    /// any ready already, whose place it then takes (0296).
    pub async fn check(&self, app: &AppHandle, asked: bool) {
        if why_not(app).is_some() || self.kind().as_deref() == Some("downloading") {
            return;
        }
        // Not on its own where its person turned that off (0964): only when asked.
        if !asked {
            let on = looks(app).await;
            if std::mem::replace(&mut *self.told_off.lock().unwrap(), !on) == on {
                let how = if on { "looking for updates on its own again" } else { "not looking for updates on its own: turned off in Settings; Check for Updates… still looks" };
                crate::shell::log(app, format!("[updates] {how}"));
            }
            if !on {
                return;
            }
        }
        {
            let mut checking = self.checking.lock().unwrap();
            let mut last = self.last.lock().unwrap();
            if asked {
                *self.asked.lock().unwrap() = true;
            }
            if *checking || (!asked && last.is_some_and(|t| t.elapsed() < AT_MOST)) {
                drop((checking, last));
                // Asked while it looks on its own already: that look is shown from here on.
                if asked {
                    self.show(app);
                }
                return;
            }
            *checking = true;
            *last = Some(Instant::now());
        }
        // No longer checking once looking ends, or is dropped before it has (0613 L10: else none was looked for again,
        // nor one downloading downloaded again, that session).
        struct Checking<'a> {
            updates: &'a Updates,
            app: &'a AppHandle,
            ended: bool,
        }
        impl Drop for Checking<'_> {
            fn drop(&mut self) {
                *self.updates.checking.lock().unwrap_or_else(|e| e.into_inner()) = false;
                if !self.ended && matches!(self.updates.kind().as_deref(), Some("checking" | "downloading")) {
                    self.updates.set(self.app, json!({ "kind": "failed", "message": "Looking for an update was stopped." }));
                }
                if !self.ended {
                    *self.updates.newer.lock().unwrap_or_else(|e| e.into_inner()) = None;
                    *self.updates.asked.lock().unwrap_or_else(|e| e.into_inner()) = false;
                }
            }
        }
        let mut checking = Checking { updates: self, app, ended: false };
        self.set(app, json!({ "kind": "checking" }));
        let result = self.look(app, asked).await;
        checking.ended = true;
        drop(checking);
        match result {
            Ok(Found::Nothing) => self.set(app, json!({ "kind": "none" })),
            Ok(Found::Held(about, servers)) => {
                let version = about["version"].as_str().unwrap_or_default().to_string();
                // The host has said why in the log (update-hold.ts). The page told only of a release, or servers, it was not told of: not again at every look.
                let key = format!("{version} {servers}");
                let news = self.told_held.lock().unwrap().replace(key.clone()).as_deref() != Some(key.as_str());
                let mut status = about;
                status["kind"] = json!("held");
                status["servers"] = servers;
                status["news"] = json!(news);
                self.set(app, status);
            }
            Ok(Found::Waiting(about)) => {
                let version = about["version"].as_str().unwrap_or_default().to_string();
                crate::shell::log(app, format!("[updates] {version} not downloaded: this device saves data; downloaded when asked, or once data may be spent (0389)"));
                let mut status = about;
                status["kind"] = json!("waiting");
                self.set(app, status);
            }
            Ok(Found::Ready(version)) => {
                let when = if self.asks_password() {
                    "put in place with Restart now (a package: the system asks for an administrator's password)"
                } else if self.ready.lock().unwrap().as_ref().is_some_and(|r| matches!(r.what, Ready::Code(_))) {
                    "its code alone, run when Kuraa next starts, or at once with Restart now"
                } else {
                    "put in place when Kuraa quits, or at once with Restart now"
                };
                crate::shell::log(app, format!("[updates] {version} downloaded: {when}"));
                let mut status = self.ready_about().unwrap_or_else(|| json!({ "version": version }));
                status["kind"] = json!("ready");
                self.set(app, status);
            }
            Err(e) => {
                crate::shell::log(app, format!("[updates] {e}"));
                self.set(app, json!({ "kind": "failed", "message": e }));
            }
        }
        // Unless asked again since, that look going on.
        if !*self.checking.lock().unwrap() {
            *self.asked.lock().unwrap() = false;
        }
    }

    /// Look now, as if asked, and wait until looking, and the download it begins, are over (whoever began them).
    pub async fn look_now(&self, app: &AppHandle) {
        self.check(app, true).await;
        while *self.checking.lock().unwrap() {
            tokio::time::sleep(Duration::from_millis(200)).await;
        }
    }

    /// Data may be spent again (0389): a release not downloaded while it was saved, downloaded now.
    pub async fn data_free(&self, app: &AppHandle) {
        if self.kind().as_deref() == Some("waiting") {
            self.check(app, true).await;
        }
    }

    /// The release held for servers it would leave behind (0293), if that is how updating stands.
    pub fn held(&self) -> Option<Value> {
        self.status().filter(|s| s.get("kind").and_then(Value::as_str) == Some("held"))
    }

    /// Update Anyway (0293): the release held, downloaded now whoever it leaves behind.
    pub async fn anyway(&self, app: &AppHandle) {
        let Some(version) = self.held().and_then(|s| s.get("version").and_then(Value::as_str).map(String::from)) else { return };
        crate::shell::log(app, format!("[updates] {version}: Update Anyway"));
        *self.anyway.lock().unwrap() = Some(version);
        self.check(app, true).await;
    }

    /// The servers a release would leave behind, if it is to be held for them (0293): as the host decides (0613 §4.9);
    /// none, it goes ahead (as where the host cannot be asked).
    async fn left_behind(&self, app: &AppHandle, version: &str, manifest: &Value) -> Option<Value> {
        let anyway = self.anyway.lock().unwrap().as_deref() == Some(version);
        let asked = json!({ "version": version, "protocol": manifest.get("protocol"), "min": manifest.get("minProtocol"), "anyway": anyway });
        let answer = match app.state::<crate::shell::Shared>().host() {
            Ok(host) => host.ask("updateHold", asked).await,
            Err(e) => Err(e),
        };
        match answer {
            Ok(answer) => held_for(&answer),
            Err(e) => {
                crate::shell::log(app, format!("[updates] whether to hold {version} for servers it would leave behind is not known ({e}): it goes ahead"));
                None
            }
        }
    }

    async fn look(&self, app: &AppHandle, asked: bool) -> Result<Found, String> {
        // Newer than the code running (0145): the shell's own, or code downloaded since; and than an update ready (0296).
        let running = semver::Version::parse(&crate::code::running(app).version).ok();
        let ready = self.ready().and_then(|v| semver::Version::parse(&v).ok());
        let since = running.clone();
        let updater = app
            .updater_builder()
            // Never one older than what runs, the shell's own or code downloaded since (0243): a release that goes back
            // ships as a newer version.
            .version_comparator(move |current, remote| {
                let newest = [running.clone(), ready.clone()].into_iter().flatten().fold(current, |a, b| a.max(b));
                remote.version > newest
            })
            .build()
            .map_err(|e| e.to_string())?;
        let Some(update) = updater.check().await.map_err(|e| e.to_string())? else { return Ok(Found::Nothing) };
        let version = update.version.clone();
        let notes = notes_of(&update.raw_json);
        let found = semver::Version::parse(&version).map_err(|e| e.to_string())?;
        let about = json!({
            "version": version,
            "notes": notes,
            "text": text_of(&update.raw_json),
            "earlier": earlier_of(&update.raw_json, since.as_ref(), &found),
        });
        // Not on its own while the device saves data (0389): said, and downloaded when asked or once data may be spent.
        if !asked && saving_data(app).await {
            return Ok(Found::Waiting(about));
        }
        // Before anything is downloaded: code alone is in place once it is (0293).
        if let Some(servers) = self.left_behind(app, &version, &update.raw_json).await {
            return Ok(Found::Held(about, servers));
        }
        // Its code alone, if it has code for this shell; if that cannot be had, the whole app.
        if let (None, Some(shell)) = (crate::code::why_not(app), crate::code::SHELL) {
            if let Some((manifest, signature, archive)) = code_for(&update.raw_json, shell) {
                crate::shell::log(app, format!("[updates] downloading {version}'s code alone"));
                match self.download_code(app, &version, &about, &manifest, &signature, &archive, shell).await {
                    Ok(()) => {
                        *self.ready.lock().unwrap() = Some(Arc::new(Pending { what: Ready::Code(version.clone()), about }));
                        return Ok(Found::Ready(version));
                    }
                    Err(e) => crate::shell::log(app, format!("[updates] {version}'s code could not be had ({e}): the whole app instead")),
                }
            }
        }
        crate::shell::log(app, format!("[updates] downloading {version}"));
        self.set(app, downloading(&about, Value::Null));
        let started = Instant::now();
        let done = Mutex::new(0u64);
        let shown = Mutex::new(Instant::now() - Duration::from_secs(1));
        let bytes = update
            .download(
                |chunk, total| {
                    let mut d = done.lock().unwrap();
                    *d += chunk as u64;
                    self.progress(app, &about, *d, total.unwrap_or(0), started, &shown);
                },
                || {},
            )
            .await
            .map_err(|e| e.to_string())?;
        // The version latest.json says is the one its signature names (0243): whoever controls latest.json could else
        // offer an older release's signed files as a newer version, and the app would go back to it.
        let key = crate::code::public_key(app).ok_or("no key to check the update with")?;
        let claimed = semver::Version::parse(&version).map_err(|e| e.to_string())?;
        signed_as(&bytes, &update.signature, &key, &claimed).map_err(|e| format!("{version} not taken: {e}"))?;
        *self.ready.lock().unwrap() = Some(Arc::new(Pending { what: Ready::Full(update, bytes), about }));
        Ok(Found::Ready(version))
    }

    /// How far a download has come, said a few times a second, not for every chunk.
    fn progress(&self, app: &AppHandle, about: &Value, done: u64, total: u64, started: Instant, shown: &Mutex<Instant>) {
        let mut at = shown.lock().unwrap();
        if at.elapsed() < Duration::from_millis(200) {
            return;
        }
        *at = Instant::now();
        let seconds = started.elapsed().as_secs_f64().max(0.001);
        let progress = if total > 0 {
            json!({ "percent": done as f64 * 100.0 / total as f64, "transferred": done, "total": total, "bytesPerSecond": done as f64 / seconds })
        } else {
            Value::Null
        };
        self.set(app, downloading(about, progress));
    }

    /// A release's code alone (0145): its manifest, checked against its signature and the release's version; then its
    /// archive, unpacked and checked into <data>/code/<version> (code.rs).
    #[allow(clippy::too_many_arguments)]
    async fn download_code(&self, app: &AppHandle, version: &str, about: &Value, manifest: &str, signature: &str, archive: &str, shell: &str) -> Result<(), String> {
        let key = crate::code::public_key(app).ok_or("no key to check code with")?;
        let dir = crate::code::folder().ok_or("no data folder")?;
        // This release's code did not start here before: not again (the whole app instead, built and started once
        // before it was released).
        if crate::code::is_bad(&dir, version) {
            return Err("it did not start here before".into());
        }
        let client = reqwest::Client::builder().user_agent(format!("kuraa/{}", crate::code::running(app).version)).build().map_err(|e| e.to_string())?;
        let get = |url: &str| {
            let url = url::Url::parse(url).map_err(|e| format!("{url}: {e}"))?;
            // As full updates come: over https, or plain HTTP on this computer alone (trying updates out).
            let local = url.scheme() == "http" && matches!(url.host_str(), Some("127.0.0.1" | "localhost"));
            if url.scheme() != "https" && !local {
                return Err(format!("{url}: not https"));
            }
            Ok(client.get(url))
        };
        let response = get(manifest)?.send().await.and_then(|r| r.error_for_status()).map_err(|e| e.to_string())?;
        let manifest_bytes = response.bytes().await.map_err(|e| e.to_string())?;
        if manifest_bytes.len() > MANIFEST_MOST {
            return Err("its manifest is too large".into());
        }
        let read = crate::code::read_manifest(&manifest_bytes, signature, &key)?;
        if read.version.to_string() != semver::Version::parse(version).map_err(|e| e.to_string())?.to_string() {
            return Err(format!("its manifest is {}'s, not {version}'s", read.version));
        }
        let total: u64 = read.files.iter().map(|f| f.size).sum();
        if total > CODE_MOST {
            return Err("it is too large".into());
        }
        self.set(app, downloading(about, Value::Null));
        let mut response = get(archive)?.send().await.and_then(|r| r.error_for_status()).map_err(|e| e.to_string())?;
        let length = response.content_length().unwrap_or(0);
        let started = Instant::now();
        let shown = Mutex::new(Instant::now() - Duration::from_secs(1));
        let mut bytes = Vec::with_capacity(length.min(CODE_MOST) as usize);
        while let Some(chunk) = response.chunk().await.map_err(|e| e.to_string())? {
            bytes.extend_from_slice(&chunk);
            // Compressed, it is never larger than what it holds, and a little more.
            if bytes.len() as u64 > total + 1024 * 1024 {
                return Err("its archive is larger than its files".into());
            }
            self.progress(app, about, bytes.len() as u64, length, started, &shown);
        }
        let shell = shell.to_string();
        let signature = signature.to_string();
        tauri::async_runtime::spawn_blocking(move || {
            std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
            crate::code::install(&dir, &manifest_bytes, &signature, &bytes, &shell, &key)
        })
        .await
        .map_err(|e| e.to_string())??;
        Ok(())
    }

    /// Put the update downloaded in place: true if there was one. One that could not be (a package's password not
    /// given) stays ready, to try again, not downloaded again (0136). Code alone is in place already: nothing to do.
    pub fn install(&self, app: &AppHandle) -> Result<bool, String> {
        let Some(ready) = self.ready.lock().unwrap().clone() else { return Ok(false) };
        // Done with it: not ready any more, unless a newer one has taken its place meanwhile (0296).
        let done_with = || {
            let mut now = self.ready.lock().unwrap();
            if now.as_ref().is_some_and(|r| Arc::ptr_eq(r, &ready)) {
                *now = None;
            }
        };
        let (update, bytes) = match &ready.what {
            Ready::Code(version) => {
                crate::shell::log(app, format!("[updates] {version}'s code runs from the next start"));
                done_with();
                return Ok(true);
            }
            Ready::Full(update, bytes) => (update, bytes),
        };
        if std::mem::replace(&mut *self.installing.lock().unwrap(), true) {
            return Ok(false);
        }
        crate::shell::log(app, format!("[updates] putting {} in place", update.version));
        let done = update.install(bytes).map_err(|e| e.to_string());
        *self.installing.lock().unwrap() = false;
        done?;
        done_with();
        Ok(true)
    }

    /// As the app quits: a downloaded update put in place for the next start. Not a package, whose install asks for
    /// a password: that is for Restart now alone, as the Electron app has it (0051). Asked on every quit, after the
    /// hub had stopped, saying no only had it downloaded and asked again the next time (0136).
    pub fn install_on_exit(&self, app: &AppHandle) -> Result<bool, String> {
        if self.asks_password() {
            return Ok(false);
        }
        self.install(app)
    }
}

/// Whether a status is of a look still going on.
fn under_way(status: &Value) -> bool {
    matches!(status.get("kind").and_then(Value::as_str), Some("checking" | "downloading"))
}

/// The status of a release being downloaded: what it says of itself (its version and notes), and how far.
fn downloading(about: &Value, progress: Value) -> Value {
    let mut status = about.clone();
    status["kind"] = json!("downloading");
    status["progress"] = progress;
    status
}

/// Look a minute after starting, then every four hours (each passed over where its person turned looking off, 0964).
pub fn start(app: &AppHandle) {
    if let Some(why) = why_not(app) {
        crate::shell::log(app, format!("[updates] not looking for updates: {why}"));
        return;
    }
    if let Some(why) = crate::code::why_not(app) {
        crate::shell::log(app, format!("[updates] whole updates alone, never code on its own: {why}"));
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(60)).await;
        loop {
            let shell = app.state::<crate::shell::Shared>();
            shell.updates.check(&app, false).await;
            tokio::time::sleep(EVERY).await;
        }
    });
}

/// Whether a full update's files are, by their signature, the version said (0243). The version latest.json says is not
/// signed; the comment signed with the files is. Tauri's bundler writes `version:` in it (Windows, Linux:
/// `timestamp:…\tfile:Kuraa_1.2.3_x64-setup.exe\tversion:1.2.3`), and that is taken where it is there; `tauri signer
/// sign` writes only the file's name (the Mac's: `file:update-1.2.3-mac-arm64.app.tar.gz`), and a release names its files
/// by its version.
pub fn signed_as(bytes: &[u8], signature: &str, key: &str, version: &semver::Version) -> Result<(), String> {
    use base64::Engine;
    use minisign_verify::{PublicKey, Signature};
    let b64 = |s: &str| -> Result<String, String> {
        let raw = base64::engine::general_purpose::STANDARD.decode(s.trim()).map_err(|e| format!("not base64: {e}"))?;
        String::from_utf8(raw).map_err(|e| e.to_string())
    };
    let key = PublicKey::decode(&b64(key)?).map_err(|e| format!("the key: {e}"))?;
    let signature = Signature::decode(&b64(signature)?).map_err(|e| format!("the signature: {e}"))?;
    key.verify(bytes, &signature, true).map_err(|e| format!("the signature is not good: {e}"))?;
    let comment = signature.trusted_comment();
    let field = |k: &str| comment.split('\t').find_map(|f| f.strip_prefix(k)).map(str::trim);
    if let Some(said) = field("version:") {
        return match semver::Version::parse(said) {
            Ok(v) if &v == version => Ok(()),
            _ => Err(format!("its signature is for {said}, not {version}")),
        };
    }
    let file = field("file:").ok_or("its signature names no file")?;
    if names_version(file, &version.to_string()) {
        Ok(())
    } else {
        Err(format!("its signature is for {file}, not {version}"))
    }
}

/// Whether a file's name has the version in it as a release names it: between `-` or `_` and `-`, `_` or a `.` not
/// followed by a digit (1.2.3 is not in 1.2.30).
fn names_version(file: &str, version: &str) -> bool {
    file.match_indices(version).any(|(i, _)| {
        let rest = &file[i + version.len()..];
        let before = file[..i].ends_with(['-', '_']);
        let after = rest.starts_with(['-', '_']) || (rest.starts_with('.') && !rest[1..].starts_with(|c: char| c.is_ascii_digit()));
        before && after
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_package_asks_for_a_password() {
        assert!(is_package(Some(BundleType::Deb)));
        assert!(is_package(Some(BundleType::Rpm)));
        for kind in [BundleType::AppImage, BundleType::Nsis, BundleType::Msi, BundleType::App, BundleType::Dmg] {
            assert!(!is_package(Some(kind)));
        }
        assert!(!is_package(None));
    }

    #[test]
    fn a_look_asked_for_is_shown_though_an_older_update_is_ready_and_one_not_asked_for_is_not() {
        let updates = Updates::default();
        let kind = || updates.shown().and_then(|s| s["kind"].as_str().map(String::from));
        *updates.status.lock().unwrap() = Some(json!({ "kind": "ready", "version": "1.0.1" }));
        *updates.newer.lock().unwrap() = Some(json!({ "kind": "downloading", "version": "1.0.2" }));
        assert_eq!(kind().as_deref(), Some("ready"));
        *updates.asked.lock().unwrap() = true;
        assert_eq!(kind().as_deref(), Some("downloading"));
        // Over, with none newer: the one ready again.
        *updates.newer.lock().unwrap() = None;
        assert_eq!(kind().as_deref(), Some("ready"));
        for (over, status) in [(false, json!({ "kind": "checking" })), (false, json!({ "kind": "downloading" })), (true, json!({ "kind": "none" })), (true, json!({ "kind": "failed" })), (true, json!({ "kind": "held" }))] {
            assert_eq!(under_way(&status), !over);
        }
    }

    #[test]
    fn it_looks_on_its_own_unless_the_host_says_its_person_turned_that_off() {
        assert!(!looks_as(&Ok(json!({ "on": false }))));
        assert!(looks_as(&Ok(json!({ "on": true }))));
        // Not known (an older host, one that stopped, an answer that says nothing): as before, it looks.
        for unknown in [Ok(json!({})), Ok(Value::Null), Ok(json!({ "on": "no" })), Err("No such request: looks".to_string())] {
            assert!(looks_as(&unknown));
        }
    }

    #[test]
    fn a_releases_notes_text_is_its_markdown_cut_to_a_size_or_none() {
        let text = |v: Value| text_of(&json!({ "version": "1.0.0", "notes": v }));
        assert_eq!(text(json!("## New\n\n- Kept in the menu bar\n")).as_deref(), Some("## New\n\n- Kept in the menu bar"));
        assert_eq!(text(json!("é".repeat(NOTES_MAX + 10))).map(|t| t.chars().count()), Some(NOTES_MAX));
        for not in [json!(""), json!("  \n"), json!(1), Value::Null] {
            assert_eq!(text(not), None);
        }
        assert_eq!(text_of(&json!({ "version": "1.0.0" })), None);
    }

    #[test]
    fn the_notes_shown_with_an_update_are_those_of_the_releases_since_the_code_running() {
        let v = |s: &str| semver::Version::parse(s).unwrap();
        let entry = |version: &str, notes: &str| json!({ "version": version, "notes": notes, "notesUrl": format!("https://example.org/v{version}") });
        let release = json!({ "version": "1.4.0", "notes": "- Four", "history": [
            entry("1.1.0", "- One"), entry("1.3.0", "- Three"), entry("1.2.0", "- Two"), entry("1.2.1", "  "),
            entry("1.4.0", "- Four again"), entry("1.5.0", "- Later"), entry("1.0.0", "- Older"), json!({ "version": "not one", "notes": "- x" }),
            json!({ "version": "1.2.2", "notes": "- Two and a bit", "notesUrl": "http://example.org" }),
        ] });
        let shown = |running: Option<&str>| {
            earlier_of(&release, running.map(v).as_ref(), &v("1.4.0")).iter().map(|e| e["version"].as_str().unwrap().to_string()).collect::<Vec<_>>()
        };
        // Newest first, between the code running and the release found; without notes, left out.
        assert_eq!(shown(Some("1.1.0")), ["1.3.0", "1.2.2", "1.2.0"]);
        assert_eq!(shown(Some("1.3.0")), Vec::<String>::new());
        assert_eq!(shown(None), ["1.3.0", "1.2.2", "1.2.0", "1.1.0", "1.0.0"]);
        let earlier = earlier_of(&release, Some(&v("1.2.0")), &v("1.4.0"));
        assert_eq!(earlier[0], json!({ "version": "1.3.0", "notes": "https://example.org/v1.3.0", "text": "- Three" }));
        // Its page only where it is an https address.
        assert_eq!(earlier[1]["notes"], Value::Null);
        assert!(earlier_of(&json!({ "version": "1.4.0" }), None, &v("1.4.0")).is_empty());
        let many = json!({ "history": (0..30).map(|n| entry(&format!("1.0.{n}"), "- x")).collect::<Vec<_>>() });
        assert_eq!(earlier_of(&many, None, &v("2.0.0")).len(), EARLIER_MOST);
    }

    #[test]
    fn a_releases_notes_are_an_https_address_or_none() {
        let notes = |v: Value| notes_of(&json!({ "version": "1.0.0", "notesUrl": v }));
        assert_eq!(notes(json!("https://github.com/someone/kuraa/releases/tag/v1.0.0")).as_deref(), Some("https://github.com/someone/kuraa/releases/tag/v1.0.0"));
        for not in [json!("http://example.com/notes"), json!("file:///etc/passwd"), json!("javascript:alert(1)"), json!("not a url"), json!(1), Value::Null] {
            assert_eq!(notes(not), None);
        }
        assert_eq!(notes_of(&json!({ "version": "1.0.0" })), None);
    }

    #[test]
    fn a_full_update_is_taken_only_as_the_version_its_signature_names() {
        let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("test-keys");
        let read = |name: &str| (std::fs::read(dir.join(name)).unwrap(), std::fs::read_to_string(dir.join(format!("{name}.sig"))).unwrap());
        let key = std::fs::read_to_string(dir.join("update.key.pub")).unwrap();
        let v = |s: &str| semver::Version::parse(s).unwrap();
        let (new, new_sig) = read("Kuraa-1.2.3-mac-arm64.app.tar.gz");
        let (old, old_sig) = read("Kuraa-1.2.0-mac-arm64.app.tar.gz");
        assert_eq!(signed_as(&new, &new_sig, &key, &v("1.2.3")), Ok(()));
        // An older release's files, said to be 1.2.3: refused.
        assert!(signed_as(&old, &old_sig, &key, &v("1.2.3")).unwrap_err().contains("not 1.2.3"));
        // Files and a signature that are not each other's: refused.
        assert!(signed_as(&old, &new_sig, &key, &v("1.2.3")).is_err());
        assert!(names_version("Kuraa_1.2.3_x64-setup.exe", "1.2.3"));
        assert!(names_version("Kuraa_1.2.3_amd64.AppImage", "1.2.3"));
        assert!(!names_version("Kuraa-1.2.30-mac-arm64.app.tar.gz", "1.2.3"));
        assert!(!names_version("Kuraa-11.2.3-mac-arm64.app.tar.gz", "1.2.3"));
        // Every file v0.19.3's latest.json names, as the release names them.
        for file in ["Kuraa-0.19.3-mac-arm64.app.tar.gz", "Kuraa-0.19.3-mac-x64.app.tar.gz", "Kuraa_0.19.3_aarch64.AppImage", "Kuraa_0.19.3_arm64.deb", "Kuraa-0.19.3-1.aarch64.rpm", "Kuraa_0.19.3_amd64.AppImage", "Kuraa_0.19.3_amd64.deb", "Kuraa-0.19.3-1.x86_64.rpm", "Kuraa_0.19.3_x64-setup.exe"] {
            assert!(names_version(file, "0.19.3"), "{file}");
        }
        // And as releases since 0852 name them (release-names.mjs): a Mac's update, signed under this name. (Windows' and
        // Linux's have no version in their names since 0855: their signatures say it, `version:`.)
        for file in ["update-0.33.0-mac-arm64.app.tar.gz", "update-0.33.0-mac-x64.app.tar.gz"] {
            assert!(names_version(file, "0.33.0"), "{file}");
        }
    }

    /// A published release's own files, checked as an update would be: `KURAA_RELEASE_DIR` holding its latest.json,
    /// the bundles it names that were downloaded, and the updater's public key (`kuraa-updater.key.pub`), with
    /// `KURAA_RELEASE_VERSION` (0243). Each bundle's signature is latest.json's (0852: no .sig beside it). Run by
    /// hand: `cargo test --bins -- --ignored a_published_release`.
    #[test]
    #[ignore]
    fn a_published_release_is_taken() {
        let dir = std::path::PathBuf::from(std::env::var("KURAA_RELEASE_DIR").expect("KURAA_RELEASE_DIR"));
        let version = semver::Version::parse(&std::env::var("KURAA_RELEASE_VERSION").expect("KURAA_RELEASE_VERSION")).unwrap();
        let key = std::fs::read_to_string(dir.join("kuraa-updater.key.pub")).unwrap();
        let latest: Value = serde_json::from_slice(&std::fs::read(dir.join("latest.json")).unwrap()).unwrap();
        let mut checked = 0;
        for entry in latest["platforms"].as_object().expect("latest.json's platforms").values() {
            let name = entry["url"].as_str().unwrap().rsplit('/').next().unwrap().to_string();
            let path = dir.join(&name);
            if !path.exists() {
                continue;
            }
            let signature = entry["signature"].as_str().unwrap();
            assert_eq!(signed_as(&std::fs::read(&path).unwrap(), signature, &key, &version), Ok(()), "{name}");
            let older = semver::Version::parse("0.0.1").unwrap();
            assert!(signed_as(&std::fs::read(&path).unwrap(), signature, &key, &older).is_err(), "{name} taken as another version");
            eprintln!("taken as {version}: {name}");
            checked += 1;
        }
        assert!(checked > 0, "no bundle latest.json names in {}", dir.display());
    }

    #[test]
    fn a_release_is_held_only_where_the_host_says_so_and_names_the_servers() {
        let servers = json!([{ "workspace": "Notes", "server": "hub", "release": "0.19.2" }]);
        assert_eq!(held_for(&json!({ "hold": true, "servers": servers })), Some(servers.clone()));
        assert_eq!(held_for(&json!({ "hold": false, "servers": [] })), None);
        // Said wrongly: it goes ahead.
        assert_eq!(held_for(&json!({ "hold": true, "servers": [] })), None);
        assert_eq!(held_for(&json!({ "hold": true })), None);
        assert_eq!(held_for(&json!({ "hold": "yes", "servers": servers })), None);
        assert_eq!(held_for(&json!(null)), None);
    }

    #[test]
    fn code_is_taken_only_for_this_shell_on_this_platform() {
        let entry = json!({ "shell": "this-shell", "manifest": "https://x/m.json", "signature": "sig", "archive": "https://x/a.tar.br" });
        let release = json!({ "version": "1.0.1", "code": { platform_key(): entry } });
        assert_eq!(code_for(&release, "this-shell"), Some(("https://x/m.json".into(), "sig".into(), "https://x/a.tar.br".into())));
        assert_eq!(code_for(&release, "another-shell"), None);
        assert_eq!(code_for(&json!({ "version": "1.0.1", "code": { "plan9-mips": entry } }), "this-shell"), None);
        assert_eq!(code_for(&json!({ "version": "1.0.1" }), "this-shell"), None);
    }
}
