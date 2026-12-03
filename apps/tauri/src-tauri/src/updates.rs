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

/// What is downloaded and ready (one at a time, behind an Arc: its size does not matter).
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
    ready: Mutex<Option<Arc<Ready>>>,
    last: Mutex<Option<Instant>>,
    checking: Mutex<bool>,
    /// Being put in place (a package's password asked for meanwhile): not begun twice.
    installing: Mutex<bool>,
    /// Where the notes of the release found are (0143).
    notes: Mutex<Option<String>>,
    /// The notes themselves, Markdown (0262).
    text: Mutex<Option<String>>,
}

/// The most of a release's notes shown, in characters: notes are a page or two, and latest.json is not signed.
const NOTES_MAX: usize = 32_000;

/// A release's notes, as its latest.json has them (notes, Markdown, as Tauri's updater names the field), or none.
/// Shown as Markdown with no HTML of its own (the page's releaseNotes.ts), so the text is only cut to a size here.
fn text_of(manifest: &Value) -> Option<String> {
    let text = manifest.get("notes")?.as_str()?.trim();
    (!text.is_empty()).then(|| text.chars().take(NOTES_MAX).collect())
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

    /// The version downloaded and ready, if any.
    pub fn ready(&self) -> Option<String> {
        self.ready.lock().unwrap().as_ref().map(|r| match &**r {
            Ready::Full(update, _) => update.version.clone(),
            Ready::Code(version) => version.clone(),
        })
    }

    /// Whether what is ready asks for an administrator's password to put in place: the whole app, installed from a package.
    pub fn asks_password(&self) -> bool {
        asks_password() && self.ready.lock().unwrap().as_ref().is_some_and(|r| matches!(**r, Ready::Full(..)))
    }

    /// Where the notes of the release being downloaded, or downloaded, are.
    pub fn notes(&self) -> Option<String> {
        self.notes.lock().unwrap().clone()
    }

    /// The notes of the release being downloaded, or downloaded, if it has them.
    pub fn text(&self) -> Option<String> {
        self.text.lock().unwrap().clone()
    }

    /// Open the release's notes in the browser, if it has any.
    pub fn open_notes(&self, app: &AppHandle) {
        if let Some(url) = self.notes().and_then(|n| url::Url::parse(&n).ok()) {
            crate::shell::open_outside(app, &url);
        }
    }

    fn set(&self, app: &AppHandle, status: Value) {
        *self.status.lock().unwrap() = Some(status.clone());
        crate::shell::update_status(app, &status);
    }

    fn kind(&self) -> Option<String> {
        self.status.lock().unwrap().as_ref().and_then(|s| s.get("kind")).and_then(Value::as_str).map(String::from)
    }

    /// Look for one now (`asked`: the person asked, so even if it looked moments ago), and download it.
    pub async fn check(&self, app: &AppHandle, asked: bool) {
        if why_not(app).is_some() || self.ready().is_some() || self.kind().as_deref() == Some("downloading") {
            return;
        }
        {
            let mut checking = self.checking.lock().unwrap();
            let mut last = self.last.lock().unwrap();
            if *checking || (!asked && last.is_some_and(|t| t.elapsed() < AT_MOST)) {
                return;
            }
            *checking = true;
            *last = Some(Instant::now());
        }
        self.set(app, json!({ "kind": "checking" }));
        let result = self.look(app).await;
        *self.checking.lock().unwrap() = false;
        match result {
            Ok(None) => self.set(app, json!({ "kind": "none" })),
            Ok(Some(version)) => {
                let when = if self.asks_password() {
                    "put in place with Restart now (a package: the system asks for an administrator's password)"
                } else if matches!(self.ready.lock().unwrap().as_deref(), Some(Ready::Code(_))) {
                    "its code alone, run when Kuraa next starts, or at once with Restart now"
                } else {
                    "put in place when Kuraa quits, or at once with Restart now"
                };
                crate::shell::log(app, format!("[updates] {version} downloaded: {when}"));
                self.set(app, json!({ "kind": "ready", "version": version, "notes": self.notes(), "text": self.text() }));
            }
            Err(e) => {
                crate::shell::log(app, format!("[updates] {e}"));
                self.set(app, json!({ "kind": "failed", "message": e }));
            }
        }
    }

    /// Look now, as if asked, and wait until looking, and the download it begins, are over (whoever began them).
    pub async fn look_now(&self, app: &AppHandle) {
        self.check(app, true).await;
        while *self.checking.lock().unwrap() {
            tokio::time::sleep(Duration::from_millis(200)).await;
        }
    }

    async fn look(&self, app: &AppHandle) -> Result<Option<String>, String> {
        // Newer than the code running (0145): the shell's own, or code downloaded since.
        let running = semver::Version::parse(&crate::code::running(app).version).ok();
        let updater = app
            .updater_builder()
            // Never one older than what runs, the shell's own or code downloaded since (0243): a release that goes back
            // ships as a newer version.
            .version_comparator(move |current, remote| remote.version > running.clone().map_or(current.clone(), |r| r.max(current)))
            .build()
            .map_err(|e| e.to_string())?;
        let Some(update) = updater.check().await.map_err(|e| e.to_string())? else { return Ok(None) };
        let version = update.version.clone();
        let notes = notes_of(&update.raw_json);
        *self.notes.lock().unwrap() = notes.clone();
        *self.text.lock().unwrap() = text_of(&update.raw_json);
        // Its code alone, if it has code for this shell; if that cannot be had, the whole app.
        if let (None, Some(shell)) = (crate::code::why_not(app), crate::code::SHELL) {
            if let Some((manifest, signature, archive)) = code_for(&update.raw_json, shell) {
                crate::shell::log(app, format!("[updates] downloading {version}'s code alone"));
                match self.download_code(app, &version, &notes, &manifest, &signature, &archive, shell).await {
                    Ok(()) => {
                        *self.ready.lock().unwrap() = Some(Arc::new(Ready::Code(version.clone())));
                        return Ok(Some(version));
                    }
                    Err(e) => crate::shell::log(app, format!("[updates] {version}'s code could not be had ({e}): the whole app instead")),
                }
            }
        }
        crate::shell::log(app, format!("[updates] downloading {version}"));
        self.set(app, json!({ "kind": "downloading", "version": version, "progress": null, "notes": notes, "text": self.text() }));
        let started = Instant::now();
        let done = Mutex::new(0u64);
        let shown = Mutex::new(Instant::now() - Duration::from_secs(1));
        let bytes = update
            .download(
                |chunk, total| {
                    let mut d = done.lock().unwrap();
                    *d += chunk as u64;
                    self.progress(app, &version, &notes, *d, total.unwrap_or(0), started, &shown);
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
        *self.ready.lock().unwrap() = Some(Arc::new(Ready::Full(update, bytes)));
        Ok(Some(version))
    }

    /// How far a download has come, said a few times a second, not for every chunk.
    #[allow(clippy::too_many_arguments)]
    fn progress(&self, app: &AppHandle, version: &str, notes: &Option<String>, done: u64, total: u64, started: Instant, shown: &Mutex<Instant>) {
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
        self.set(app, json!({ "kind": "downloading", "version": version, "progress": progress, "notes": notes, "text": self.text() }));
    }

    /// A release's code alone (0145): its manifest, checked against its signature and the release's version; then its
    /// archive, unpacked and checked into <data>/code/<version> (code.rs).
    #[allow(clippy::too_many_arguments)]
    async fn download_code(&self, app: &AppHandle, version: &str, notes: &Option<String>, manifest: &str, signature: &str, archive: &str, shell: &str) -> Result<(), String> {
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
        self.set(app, json!({ "kind": "downloading", "version": version, "progress": null, "notes": notes, "text": self.text() }));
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
            self.progress(app, version, notes, bytes.len() as u64, length, started, &shown);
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
        let (update, bytes) = match &*ready {
            Ready::Code(version) => {
                crate::shell::log(app, format!("[updates] {version}'s code runs from the next start"));
                *self.ready.lock().unwrap() = None;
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
        *self.ready.lock().unwrap() = None;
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

/// Look a minute after starting, then every four hours.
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
/// sign` writes only the file's name (the Mac's: `file:Kuraa-1.2.3-mac-arm64.app.tar.gz`), and a release names its files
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
    }

    /// A published release's own files, checked as an update would be: `KURAA_RELEASE_DIR` holding a bundle, its
    /// `.sig` and the updater's public key (`kuraa-updater.key.pub`), with `KURAA_RELEASE_VERSION` (0243). Run by hand:
    /// `cargo test --bins -- --ignored a_published_release`.
    #[test]
    #[ignore]
    fn a_published_release_is_taken() {
        let dir = std::path::PathBuf::from(std::env::var("KURAA_RELEASE_DIR").expect("KURAA_RELEASE_DIR"));
        let version = semver::Version::parse(&std::env::var("KURAA_RELEASE_VERSION").expect("KURAA_RELEASE_VERSION")).unwrap();
        let key = std::fs::read_to_string(dir.join("kuraa-updater.key.pub")).unwrap();
        let mut checked = 0;
        for entry in std::fs::read_dir(&dir).unwrap() {
            let path = entry.unwrap().path();
            let name = path.file_name().unwrap().to_string_lossy().to_string();
            let sig = dir.join(format!("{name}.sig"));
            if name.ends_with(".sig") || name.ends_with(".pub") || !sig.exists() {
                continue;
            }
            let signature = std::fs::read_to_string(&sig).unwrap();
            assert_eq!(signed_as(&std::fs::read(&path).unwrap(), &signature, &key, &version), Ok(()), "{name}");
            let older = semver::Version::parse("0.0.1").unwrap();
            assert!(signed_as(&std::fs::read(&path).unwrap(), &signature, &key, &older).is_err(), "{name} taken as another version");
            eprintln!("taken as {version}: {name}");
            checked += 1;
        }
        assert!(checked > 0, "no bundle with its signature in {}", dir.display());
    }

    #[test]
    fn code_is_taken_only_for_this_shell_on_this_platform() {
        let entry = json!({ "shell": "this-shell", "manifest": "https://x/m.json", "signature": "sig", "archive": "https://x/a.tar.gz" });
        let release = json!({ "version": "1.0.1", "code": { platform_key(): entry } });
        assert_eq!(code_for(&release, "this-shell"), Some(("https://x/m.json".into(), "sig".into(), "https://x/a.tar.gz".into())));
        assert_eq!(code_for(&release, "another-shell"), None);
        assert_eq!(code_for(&json!({ "version": "1.0.1", "code": { "plan9-mips": entry } }), "this-shell"), None);
        assert_eq!(code_for(&json!({ "version": "1.0.1" }), "this-shell"), None);
    }
}
