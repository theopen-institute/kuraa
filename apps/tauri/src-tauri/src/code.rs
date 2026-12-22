// Code-only updates (decision 0145). The app is a shell (this program, its
// pages, Node, git) and code: the host, the web client it serves and the native
// addons it loads (resources/host: kuraa-desktop.mjs, web/, native/; the addons
// the code's since 0280, so a new build of one is not a new shell). A release whose changes
// are all in the code publishes them on their own as well, for each shell they
// run on (its fingerprint, KURAA_SHELL, made by scripts/shell-fingerprint.mjs
// as the app is built), signed with the key full updates are signed with.
//
// Code downloaded is kept in <data>/code/<version>/ (<data>: the app's data
// folder, as the host has it), with what it is (manifest.json: its version, the
// shell it is for, each file's path, size and sha256) and that file's signature.
// At each start the shell runs the newest code there that is newer than its own,
// for this shell, not marked bad, whose manifest's signature is good and whose
// files match it; else the code it carries. Code that did not start is marked
// bad (`bad` in its folder) and not run again.
//
// Its files are read whole and hashed as it is put in place, and the size and
// time each was last written then kept beside them (`checked.json`); a start
// after that hashes them again only where one is not as kept (0613 2H: every
// start had read all of the code, some 100 MB). The manifest's signature is
// still checked at each start, and nothing but the manifest's files may be there.
//
// Code is on trial at each start (`Trial`) until it has run a minute and its hub,
// if asked for meanwhile, has started: its hello does nothing, and the hub starts
// only when asked (`start`), so code that answers hello and then stops, or whose
// hub does not start, had been taken as working, run again at every start, and
// never replaced (the next update looked for only a minute later).
//
// Not in a build without a fingerprint (KURAA_SHELL: run from the repository, the
// tests' build) or a key to check signatures with (no KURAA_UPDATES).
use base64::Engine;
use minisign_verify::{PublicKey, Signature};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

/// This shell's fingerprint, built in (scripts/build.mjs); none: it takes no code on its own.
pub const SHELL: Option<&str> = option_env!("KURAA_SHELL");

const MANIFEST: &str = "manifest.json";
const SIGNATURE: &str = "manifest.json.sig";
const BAD: &str = "bad";
/// Each file's size and the time it was last written, as they were when it was last hashed and found as released.
const STAMP: &str = "checked.json";
/// What a code folder has of its own, beside the code's files.
const OWN: [&str; 4] = [MANIFEST, SIGNATURE, BAD, STAMP];
/// How many versions of code are kept: the one running and the one before.
const KEEP: usize = 2;

/// The code running: its version, and where it is. Chosen without asking where the app's resources are, which the
/// menu (built before Tauri can say) needs the version of.
#[derive(Debug, Clone)]
pub struct Running {
    pub version: String,
    /// Code downloaded: its folder in <data>/code/. None: the code the app carries.
    pub folder: Option<PathBuf>,
}

impl Running {
    pub fn downloaded(&self) -> bool {
        self.folder.is_some()
    }

    /// The folder holding kuraa-desktop.mjs, web/ and native/.
    pub fn host(&self, app: &AppHandle) -> PathBuf {
        self.folder.clone().unwrap_or_else(|| bundled_host(app))
    }
}

static RUNNING: OnceLock<Running> = OnceLock::new();
/// What choosing the code found, for the log once the host keeps it.
static NOTES: OnceLock<Vec<String>> = OnceLock::new();

/// The code this start runs, chosen the first time it is asked for.
pub fn running(app: &AppHandle) -> &'static Running {
    RUNNING.get_or_init(|| {
        let bundled = Running { version: app.package_info().version.to_string(), folder: None };
        let (chosen, notes) = match (SHELL, public_key(app), folder()) {
            (Some(shell), Some(key), Some(dir)) => choose(&dir, shell, &key, bundled),
            _ => (bundled, Vec::new()),
        };
        let _ = NOTES.set(notes);
        chosen
    })
}

/// What choosing the code found (code removed, or not run and why), once.
pub fn notes() -> Vec<String> {
    NOTES.get().cloned().unwrap_or_default()
}

/// The code the app carries.
fn bundled_host(app: &AppHandle) -> PathBuf {
    crate::plain(app.path().resource_dir().unwrap_or_default()).join("host")
}

/// The key code is checked with: the updater's (tauri.conf.json's plugins.updater.pubkey, from build.mjs).
pub fn public_key(app: &AppHandle) -> Option<String> {
    app.config().plugins.0.get("updater")?.get("pubkey")?.as_str().map(String::from)
}

/// Whether this app takes code on its own, and if not, why.
pub fn why_not(app: &AppHandle) -> Option<&'static str> {
    if SHELL.is_none() {
        return Some("built without a shell fingerprint");
    }
    if public_key(app).is_none() {
        return Some("built without a key to check code with");
    }
    if folder().is_none() {
        return Some("no data folder");
    }
    None
}

/// This system, as data_folder_for and logs_folder_for name it.
const OS: &str = if cfg!(target_os = "macos") { "macos" } else if cfg!(windows) { "windows" } else { "linux" };

/// The app's data folder: KURAA_USER_DATA, else `kuraa` where the system keeps apps' data (the Electron app's userData,
/// which this app keeps using). Worked out here alone, and given the host it starts as KURAA_USER_DATA (desktop.rs:
/// 0613 2G, where the host had worked it out again by the same rules in TypeScript).
pub fn data_folder() -> Option<PathBuf> {
    data_folder_for(OS, |name| std::env::var_os(name))
}

/// Where the host keeps its log (given it as KURAA_LOGS): on a Mac, with the person's own data, where the system keeps
/// apps' logs (as Electron's app.getPath('logs')); else with the data, in `logs` (data given: the tests and `pnpm try`,
/// whose log the tests read there).
pub fn logs_folder() -> Option<PathBuf> {
    logs_folder_for(OS, |name| std::env::var_os(name))
}

fn logs_folder_for(os: &str, var: impl Fn(&str) -> Option<std::ffi::OsString>) -> Option<PathBuf> {
    let given = var("KURAA_USER_DATA").is_some_and(|v| !v.is_empty());
    if os == "macos" && !given {
        return var("HOME").filter(|v| !v.is_empty()).map(|home| PathBuf::from(home).join("Library").join("Logs").join("kuraa"));
    }
    data_folder_for(os, var).map(|d| d.join("logs"))
}

/// The data folder on a system (`macos`, `windows`, or another), its environment read through `var` (0243): a
/// variable set but empty counts as not set, and XDG_CONFIG_HOME also where it is not absolute, as the XDG spec says.
fn data_folder_for(os: &str, var: impl Fn(&str) -> Option<std::ffi::OsString>) -> Option<PathBuf> {
    let set = |name: &str| var(name).filter(|v| !v.is_empty());
    if let Some(given) = set("KURAA_USER_DATA") {
        return std::path::absolute(PathBuf::from(given)).ok();
    }
    let home = set(if os == "windows" { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)?;
    Some(match os {
        "macos" => home.join("Library").join("Application Support").join("kuraa"),
        "windows" => set("APPDATA").map(PathBuf::from).unwrap_or_else(|| home.join("AppData").join("Roaming")).join("kuraa"),
        // A root, not is_absolute: the same rule on every system the tests run on (a Unix path has no drive letter).
        _ => set("XDG_CONFIG_HOME").map(PathBuf::from).filter(|p| p.has_root()).unwrap_or_else(|| home.join(".config")).join("kuraa"),
    })
}

/// Where code downloaded is kept.
pub fn folder() -> Option<PathBuf> {
    data_folder().map(|d| d.join("code"))
}

/// What a release's code is, as its manifest says.
#[derive(Debug, Clone, PartialEq)]
pub struct Manifest {
    pub version: semver::Version,
    pub shell: String,
    pub files: Vec<File>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct File {
    pub path: String,
    pub size: u64,
    pub sha256: String,
}

/// Whether a file's path is one code may have: relative, plain names separated by `/`, inside its folder, and
/// none of the folder's own (the manifest, its signature, the mark of bad code, the stamp: OWN).
fn safe_path(path: &str) -> bool {
    if path.is_empty() || path.contains('\\') || path.contains(':') || path.starts_with('/') || OWN.contains(&path) {
        return false;
    }
    path.split('/').all(|part| !part.is_empty() && part != "." && part != "..")
        && Path::new(path).components().all(|c| matches!(c, Component::Normal(_)))
}

/// A manifest, if its signature (base64, as `tauri signer sign` writes it) is good with the key (base64, as the
/// updater's configuration has it), and it says what it should.
pub fn read_manifest(bytes: &[u8], signature: &str, key: &str) -> Result<Manifest, String> {
    let b64 = |s: &str| -> Result<String, String> {
        let raw = base64::engine::general_purpose::STANDARD.decode(s.trim()).map_err(|e| format!("not base64: {e}"))?;
        String::from_utf8(raw).map_err(|e| e.to_string())
    };
    let key = PublicKey::decode(&b64(key)?).map_err(|e| format!("the key: {e}"))?;
    let signature = Signature::decode(&b64(signature)?).map_err(|e| format!("the signature: {e}"))?;
    key.verify(bytes, &signature, true).map_err(|e| format!("the signature is not good: {e}"))?;
    // Only now is what it says to be trusted.
    let v: Value = serde_json::from_slice(bytes).map_err(|e| format!("the manifest: {e}"))?;
    let text = |k: &str| v.get(k).and_then(Value::as_str).ok_or_else(|| format!("the manifest has no {k}"));
    let version = semver::Version::parse(text("version")?).map_err(|e| format!("the manifest's version: {e}"))?;
    let shell = text("shell")?.to_string();
    let mut files = Vec::new();
    for f in v.get("files").and_then(Value::as_array).ok_or("the manifest has no files")? {
        let path = f.get("path").and_then(Value::as_str).ok_or("a file without a path")?;
        if !safe_path(path) {
            return Err(format!("a file the code may not have: {path}"));
        }
        let size = f.get("size").and_then(Value::as_u64).ok_or_else(|| format!("{path} has no size"))?;
        let sha256 = f.get("sha256").and_then(Value::as_str).filter(|h| h.len() == 64 && h.bytes().all(|b| b.is_ascii_hexdigit())).ok_or_else(|| format!("{path} has no sha256"))?;
        if files.iter().any(|g: &File| g.path == path) {
            return Err(format!("{path} is listed twice"));
        }
        files.push(File { path: path.into(), size, sha256: sha256.to_ascii_lowercase() });
    }
    if !files.iter().any(|f| f.path == "kuraa-desktop.mjs") {
        return Err("the code has no kuraa-desktop.mjs".into());
    }
    Ok(Manifest { version, shell, files })
}

fn sha256_of(path: &Path) -> std::io::Result<String> {
    let mut file = fs::File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 64 * 1024];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex(&hasher.finalize()))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Every file under a folder (paths with `/`), and whether anything in it is neither a file nor a folder.
fn files_in(dir: &Path) -> Result<Vec<String>, String> {
    let mut out = Vec::new();
    let mut stack = vec![(dir.to_path_buf(), String::new())];
    while let Some((at, prefix)) = stack.pop() {
        for entry in fs::read_dir(&at).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            let name = entry.file_name().to_string_lossy().to_string();
            let rel = if prefix.is_empty() { name.clone() } else { format!("{prefix}/{name}") };
            let kind = entry.file_type().map_err(|e| e.to_string())?;
            if kind.is_dir() {
                stack.push((entry.path(), rel));
            } else if kind.is_file() {
                out.push(rel);
            } else {
                return Err(format!("{rel} is not a file"));
            }
        }
    }
    Ok(out)
}

/// Whether the files in a folder are the manifest's, each its size and sha256, and nothing else there.
pub fn check_files(dir: &Path, manifest: &Manifest) -> Result<(), String> {
    for f in &manifest.files {
        let path = dir.join(&f.path);
        let meta = fs::symlink_metadata(&path).map_err(|_| format!("{} is missing", f.path))?;
        if !meta.is_file() || meta.len() != f.size {
            return Err(format!("{} is not as it was released", f.path));
        }
        if sha256_of(&path).map_err(|e| e.to_string())? != f.sha256 {
            return Err(format!("{} is not as it was released", f.path));
        }
    }
    only_the_codes(dir, manifest)
}

/// Whether nothing is in a folder of code but the manifest's files and the folder's own.
fn only_the_codes(dir: &Path, manifest: &Manifest) -> Result<(), String> {
    for rel in files_in(dir)? {
        if !OWN.contains(&rel.as_str()) && !manifest.files.iter().any(|f| f.path == rel) {
            return Err(format!("{rel} is not the code's"));
        }
    }
    Ok(())
}

/// The code's files as they are now (0613 2H), against the manifest they are of (its sha256): each one's size and the
/// time it was last written, in nanoseconds. None where one is missing or not a file.
fn stamp_of(dir: &Path, manifest_bytes: &[u8], manifest: &Manifest) -> Option<Value> {
    let mut files = serde_json::Map::new();
    for f in &manifest.files {
        let meta = fs::symlink_metadata(dir.join(&f.path)).ok().filter(fs::Metadata::is_file)?;
        let written = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_nanos().to_string();
        files.insert(f.path.clone(), json!([meta.len(), written]));
    }
    Some(json!({ "manifest": hex(&Sha256::digest(manifest_bytes)), "files": files }))
}

/// The stamp kept as the files were hashed and found as released. Kept or not, the code runs (it is hashed again).
fn keep_stamp(dir: &Path, manifest_bytes: &[u8], manifest: &Manifest) {
    if let Some(stamp) = stamp_of(dir, manifest_bytes, manifest) {
        let _ = fs::write(dir.join(STAMP), stamp.to_string());
    }
}

/// Whether the code's files are as they were when they were last hashed and found as released: the stamp kept then is
/// theirs now. Enough, at a start, in place of hashing them again: the folder is the person's own, in their data,
/// which only what runs as them can change (and what runs as them can change their data, their settings and their
/// shell's start-up as well); what happens to a file by mischance (a disk's error, a copy cut short, an editor) changes
/// its size or its time; and the manifest the stamp is of is checked against its signature at every start all the same.
fn as_stamped(dir: &Path, manifest_bytes: &[u8], manifest: &Manifest) -> bool {
    let Some(kept) = fs::read(dir.join(STAMP)).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else { return false };
    stamp_of(dir, manifest_bytes, manifest).is_some_and(|now| now == kept)
}

/// A folder of code as kept, if it is all it should be: its manifest signed, for this shell, its files as listed (as
/// stamped when they were last hashed, else hashed again and stamped).
fn check_folder(dir: &Path, shell: &str, key: &str) -> Result<Manifest, String> {
    let bytes = fs::read(dir.join(MANIFEST)).map_err(|_| "no manifest".to_string())?;
    let signature = fs::read_to_string(dir.join(SIGNATURE)).map_err(|_| "no signature".to_string())?;
    let manifest = read_manifest(&bytes, &signature, key)?;
    if manifest.shell != shell {
        return Err("made for another shell".into());
    }
    if dir.file_name().and_then(|n| n.to_str()) != Some(&manifest.version.to_string()) {
        return Err("kept under another version's name".into());
    }
    if as_stamped(dir, &bytes, &manifest) {
        only_the_codes(dir, &manifest)?;
        return Ok(manifest);
    }
    check_files(dir, &manifest)?;
    keep_stamp(dir, &bytes, &manifest);
    Ok(manifest)
}

/// The code to run from what is kept in `dir`, or the bundled; and what was found, for the log. Removes what is
/// of no more use: unfinished downloads, code no newer than the app's own or for another shell, code that is no
/// longer as released, and all but the newest few.
pub fn choose(dir: &Path, shell: &str, key: &str, bundled: Running) -> (Running, Vec<String>) {
    let mut notes = Vec::new();
    let Ok(entries) = fs::read_dir(dir) else { return (bundled, notes) };
    let own = semver::Version::parse(&bundled.version).ok();
    let mut kept: Vec<(semver::Version, PathBuf)> = Vec::new();
    let remove = |path: &Path, why: &str, notes: &mut Vec<String>| {
        notes.push(format!("[code] removed {}: {why}", path.file_name().unwrap_or_default().to_string_lossy()));
        let _ = fs::remove_dir_all(path);
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if !path.is_dir() {
            continue;
        }
        if name.ends_with(".partial") {
            remove(&path, "an unfinished download", &mut notes);
            continue;
        }
        let Ok(version) = semver::Version::parse(&name) else { continue };
        if own.as_ref().is_some_and(|own| version <= *own) {
            remove(&path, "the app's own is as new", &mut notes);
            continue;
        }
        kept.push((version, path));
    }
    kept.sort_by(|a, b| b.0.cmp(&a.0));
    let mut chosen = None;
    let mut valid = 0;
    for (version, path) in kept {
        if valid >= KEEP {
            remove(&path, "older than the code kept", &mut notes);
            continue;
        }
        let bad = path.join(BAD).exists();
        match check_folder(&path, shell, key) {
            Ok(_) => {
                valid += 1;
                if bad {
                    notes.push(format!("[code] not running {version}: it did not start before"));
                } else if chosen.is_none() {
                    chosen = Some(Running { version: version.to_string(), folder: Some(path.clone()) });
                }
            }
            Err(why) => remove(&path, &why, &mut notes),
        }
    }
    match chosen {
        Some(running) => {
            notes.push(format!("[code] running {} (downloaded), on the app's {}", running.version, bundled.version));
            (running, notes)
        }
        None => (bundled, notes),
    }
}

/// Whether a version's code, kept in `dir`, did not start here.
pub fn is_bad(dir: &Path, version: &str) -> bool {
    dir.join(version).join(BAD).exists()
}

/// Mark code as not starting: it is not run again, nor downloaded again (the app starts with its own next time).
pub fn mark_bad(running: &Running) {
    if let Some(folder) = &running.folder {
        let _ = fs::write(folder.join(BAD), "it did not start\n");
    }
}

/// How long code runs, at each start, before it is taken as working here.
pub const TRIAL: Duration = Duration::from_secs(60);
/// How long code on trial is given to answer hello, from its start (0613 M6): code that never answers, nor stops, had
/// never been marked bad, and showed "Opening your workspaces…" at every start until a newer release came.
pub const HELLO_WITHIN: Duration = Duration::from_secs(2 * 60);
/// How long code on trial is given to start its hub, once asked (0613 M6).
pub const HUB_WITHIN: Duration = Duration::from_secs(5 * 60);

/// Whether the code running has shown, this start, that it works: it has answered hello, run a minute, and its hub,
/// if asked for in that minute, has started (however long that takes). Until then, its stopping unasked, or its hub
/// not starting, is its not starting. Each start of code downloaded is on trial again: code that worked yesterday
/// and stops today as it starts (on a workspace it cannot open, say) gives way to the app's own as well.
pub struct Trial {
    state: Mutex<TrialState>,
}

struct TrialState {
    /// When the host was started: its hello is waited for from then (HELLO_WITHIN).
    begun: Instant,
    /// When it answered hello: its minute runs from then, not from the host's start, which may be slow the first time
    /// (a Mac looking over native code new to it), so a hub asked for as it starts is on trial however long that took.
    answered: Option<Instant>,
    hub: Hub,
    passed: bool,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Hub {
    NotAsked,
    /// Asked to start, then.
    Asked(Instant),
    Started,
}

/// What a failure on starting comes to.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Failed {
    /// Code downloaded, on trial: marked bad, and the app starts again with its own.
    RunOwn,
    /// The app's own code, on trial: there is nothing to go back to, so a release that fixes it is looked for at once.
    LookNow,
    /// Code that had shown it works: said, as any failure is.
    Say,
}

impl Default for Trial {
    fn default() -> Self {
        Trial::new()
    }
}

impl Trial {
    /// On trial from the host's start, its minute counted from its hello.
    pub fn new() -> Trial {
        Trial::begun_at(Instant::now())
    }

    /// On trial from `begun`, the host's start.
    fn begun_at(begun: Instant) -> Trial {
        Trial { state: Mutex::new(TrialState { begun, answered: None, hub: Hub::NotAsked, passed: false }) }
    }

    /// Passed, if it has by `now`: kept, so a hub asked for later (from the launcher, an hour on) is not on trial.
    fn settle(s: &mut TrialState, now: Instant) {
        if !s.passed && !matches!(s.hub, Hub::Asked(_)) && s.answered.is_some_and(|at| now.duration_since(at) >= TRIAL) {
            s.passed = true;
        }
    }

    pub fn answered(&self, now: Instant) {
        let mut s = self.state.lock().unwrap();
        Self::settle(&mut s, now);
        s.answered.get_or_insert(now);
    }

    /// Its hub asked to start (`start`), unless it has started already.
    pub fn hub_asked(&self, now: Instant) {
        let mut s = self.state.lock().unwrap();
        Self::settle(&mut s, now);
        if s.hub == Hub::NotAsked {
            s.hub = Hub::Asked(now);
        }
    }

    /// Its hub not started for a reason not the code's (its data in use by another program, 1000 S1): as if not asked.
    pub fn hub_refused(&self) {
        let mut s = self.state.lock().unwrap();
        if matches!(s.hub, Hub::Asked(_)) {
            s.hub = Hub::NotAsked;
        }
    }

    pub fn hub_started(&self, now: Instant) {
        let mut s = self.state.lock().unwrap();
        s.hub = Hub::Started;
        Self::settle(&mut s, now);
    }

    /// Whether it is still on trial.
    pub fn on_trial(&self, now: Instant) -> bool {
        let mut s = self.state.lock().unwrap();
        Self::settle(&mut s, now);
        !s.passed
    }

    /// Why code still on trial has not started, where it is late (0613 M6): it has not answered hello within
    /// HELLO_WITHIN of its start, or its hub, asked for, has not started within HUB_WITHIN. None while it is in time, or
    /// once it has passed. Its not answering is then its not starting (`failed`).
    pub fn overdue(&self, now: Instant) -> Option<&'static str> {
        let mut s = self.state.lock().unwrap();
        Self::settle(&mut s, now);
        if s.passed {
            return None;
        }
        if s.answered.is_none() && now.duration_since(s.begun) >= HELLO_WITHIN {
            return Some("it did not answer within 2 minutes of starting");
        }
        match s.hub {
            Hub::Asked(at) if now.duration_since(at) >= HUB_WITHIN => Some("its hub did not start within 5 minutes"),
            _ => None,
        }
    }

    /// What a failure (the host stopping unasked, its hello or its hub's start failing) comes to, for the code
    /// running (`downloaded` or the app's own).
    pub fn failed(&self, downloaded: bool, now: Instant) -> Failed {
        match (self.on_trial(now), downloaded) {
            (false, _) => Failed::Say,
            (true, true) => Failed::RunOwn,
            (true, false) => Failed::LookNow,
        }
    }
}

/// Put code downloaded in place, in `dir`/<version>: the manifest (with its signature, checked again here), and
/// the archive (a tar of its files, Brotli-compressed: 0280), unpacked file by file, nothing but what the manifest
/// lists, then checked. Unpacked first into <version>.partial, renamed once whole.
pub fn install(dir: &Path, manifest_bytes: &[u8], signature: &str, archive: &[u8], shell: &str, key: &str) -> Result<Manifest, String> {
    let manifest = read_manifest(manifest_bytes, signature, key)?;
    if manifest.shell != shell {
        return Err("the code is for another shell".into());
    }
    let version = manifest.version.to_string();
    let partial = dir.join(format!("{version}.partial"));
    let _ = fs::remove_dir_all(&partial);
    fs::create_dir_all(&partial).map_err(|e| e.to_string())?;
    let unpacked = (|| -> Result<(), String> {
        let mut tar = tar::Archive::new(brotli_decompressor::Decompressor::new(archive, 64 * 1024));
        for entry in tar.entries().map_err(|e| format!("the archive: {e}"))? {
            let mut entry = entry.map_err(|e| format!("the archive: {e}"))?;
            let kind = entry.header().entry_type();
            let path = entry.path().map_err(|e| e.to_string())?.to_string_lossy().replace('\\', "/");
            let path = path.trim_start_matches("./").trim_end_matches('/').to_string();
            if kind.is_dir() || path.is_empty() {
                continue;
            }
            if !kind.is_file() {
                return Err(format!("the archive has {path}, which is not a file"));
            }
            let Some(listed) = manifest.files.iter().find(|f| f.path == path) else {
                return Err(format!("the archive has {path}, which the manifest does not list"));
            };
            let to = partial.join(&listed.path);
            if let Some(parent) = to.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let mut out = fs::File::create(&to).map_err(|e| e.to_string())?;
            // No more than it says, so a file longer than listed cannot fill the disk.
            let copied = std::io::copy(&mut (&mut entry).take(listed.size + 1), &mut out).map_err(|e| e.to_string())?;
            if copied != listed.size {
                return Err(format!("{path} is not as it was released"));
            }
        }
        fs::write(partial.join(MANIFEST), manifest_bytes).map_err(|e| e.to_string())?;
        fs::write(partial.join(SIGNATURE), signature).map_err(|e| e.to_string())?;
        check_files(&partial, &manifest)?;
        // As hashed now: a start need not hash it again while its files stay so (the folder's rename changes none).
        keep_stamp(&partial, manifest_bytes, &manifest);
        Ok(())
    })();
    if let Err(e) = unpacked {
        let _ = fs::remove_dir_all(&partial);
        return Err(e);
    }
    let at = dir.join(&version);
    let _ = fs::remove_dir_all(&at);
    fs::rename(&partial, &at).map_err(|e| e.to_string())?;
    Ok(manifest)
}

#[cfg(test)]
mod tests {
    use super::*;

    // A key made for these tests alone (`tauri signer generate -p ""`), and what it signed: never a release's.
    const KEY: &str = include_str!("../test-keys/code.key.pub");

    fn signed(name: &str) -> (Vec<u8>, String) {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("test-keys");
        (fs::read(dir.join(name)).unwrap(), fs::read_to_string(dir.join(format!("{name}.sig"))).unwrap())
    }

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("kuraa-code-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// An archive as code-package.mjs makes one: a tar, Brotli-compressed.
    fn archive(files: &[(&str, &[u8])]) -> Vec<u8> {
        let mut tar = tar::Builder::new(Vec::new());
        for (path, data) in files {
            let mut header = tar::Header::new_gnu();
            header.set_size(data.len() as u64);
            header.set_mode(0o644);
            header.set_cksum();
            tar.append_data(&mut header, path, *data).unwrap();
        }
        let tar = tar.into_inner().unwrap();
        let mut out = Vec::new();
        {
            let mut w = brotli::CompressorWriter::new(&mut out, 4096, 5, 22);
            std::io::Write::write_all(&mut w, &tar).unwrap();
        }
        out
    }

    const FILES: &[(&str, &[u8])] = &[("kuraa-desktop.mjs", b"console.log('9.9.9')\n"), ("web/index.html", b"<!doctype html>\n")];

    fn bundled() -> Running {
        Running { version: "0.14.1".into(), folder: None }
    }

    #[test]
    fn the_data_folder_and_the_log_by_the_systems_rules() {
        let env = |pairs: &'static [(&'static str, &'static str)]| move |name: &str| pairs.iter().find(|(k, _)| *k == name).map(|(_, v)| std::ffi::OsString::from(*v));
        let linux = |pairs: &'static [(&'static str, &'static str)]| data_folder_for("linux", env(pairs)).unwrap();
        // XDG_CONFIG_HOME empty, or not absolute: as not set (the host took an empty one as the current folder).
        assert_eq!(linux(&[("HOME", "/home/ada"), ("XDG_CONFIG_HOME", "")]), PathBuf::from("/home/ada/.config/kuraa"));
        assert_eq!(linux(&[("HOME", "/home/ada"), ("XDG_CONFIG_HOME", "conf")]), PathBuf::from("/home/ada/.config/kuraa"));
        assert_eq!(linux(&[("HOME", "/home/ada"), ("XDG_CONFIG_HOME", "/xdg")]), PathBuf::from("/xdg/kuraa"));
        assert_eq!(linux(&[("HOME", "/home/ada"), ("KURAA_USER_DATA", "")]), PathBuf::from("/home/ada/.config/kuraa"));
        assert_eq!(data_folder_for("macos", env(&[("HOME", "/Users/ada")])).unwrap(), PathBuf::from("/Users/ada/Library/Application Support/kuraa"));
        let win = data_folder_for("windows", env(&[("USERPROFILE", "C:/Users/ada"), ("APPDATA", "")])).unwrap();
        assert_eq!(win, PathBuf::from("C:/Users/ada").join("AppData").join("Roaming").join("kuraa"));
        // The log: a Mac's where the system keeps apps' logs, with the person's own data; with the data where it is given.
        assert_eq!(logs_folder_for("macos", env(&[("HOME", "/Users/ada")])).unwrap(), PathBuf::from("/Users/ada/Library/Logs/kuraa"));
        // (Made absolute where it runs: on Windows /tmp/d is on the current drive.)
        assert_eq!(logs_folder_for("macos", env(&[("HOME", "/Users/ada"), ("KURAA_USER_DATA", "/tmp/d")])).unwrap(), std::path::absolute("/tmp/d").unwrap().join("logs"));
        assert_eq!(logs_folder_for("linux", env(&[("HOME", "/home/ada")])).unwrap(), PathBuf::from("/home/ada/.config/kuraa/logs"));
    }

    #[test]
    fn paths_stay_in_the_folder() {
        for ok in ["kuraa-desktop.mjs", "web/index.html", "web/assets/a.js"] {
            assert!(safe_path(ok), "{ok}");
        }
        for not in ["", "/etc/passwd", "../x", "web/../../x", "web//x", "./x", "C:/x", "web\\x", "manifest.json", "manifest.json.sig", "bad"] {
            assert!(!safe_path(not), "{not}");
        }
    }

    #[test]
    fn a_manifest_is_taken_only_with_a_good_signature() {
        let (bytes, signature) = signed("manifest.json");
        let m = read_manifest(&bytes, &signature, KEY).unwrap();
        assert_eq!(m.version.to_string(), "9.9.9");
        assert_eq!(m.shell, "shell-for-tests");
        assert_eq!(m.files.len(), 2);
        // Changed by a byte: refused.
        let mut changed = bytes.clone();
        let at = changed.iter().position(|&b| b == b'9').unwrap();
        changed[at] = b'8';
        assert!(read_manifest(&changed, &signature, KEY).unwrap_err().contains("not good"));
        // Another's signature: refused.
        let (_, other) = signed("other.json");
        assert!(read_manifest(&bytes, &other, KEY).is_err());
    }

    #[test]
    fn code_is_put_in_place_checked_and_chosen() {
        let dir = temp("install");
        let (bytes, signature) = signed("manifest.json");
        let m = install(&dir, &bytes, &signature, &archive(FILES), "shell-for-tests", KEY).unwrap();
        assert_eq!(m.version.to_string(), "9.9.9");
        assert_eq!(fs::read(dir.join("9.9.9/kuraa-desktop.mjs")).unwrap(), FILES[0].1);
        assert!(!dir.join("9.9.9.partial").exists());
        let (running, _) = choose(&dir, "shell-for-tests", KEY, bundled());
        assert!(running.downloaded());
        assert_eq!(running.version, "9.9.9");
        assert_eq!(running.folder, Some(dir.join("9.9.9")));
        // On another shell (after a full update): not run, and removed.
        let (running, notes) = choose(&dir, "another-shell", KEY, bundled());
        assert!(!running.downloaded());
        assert!(notes.iter().any(|n| n.contains("another shell")));
        assert!(!dir.join("9.9.9").exists());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn code_changed_since_is_not_run() {
        let dir = temp("tampered");
        let (bytes, signature) = signed("manifest.json");
        install(&dir, &bytes, &signature, &archive(FILES), "shell-for-tests", KEY).unwrap();
        fs::write(dir.join("9.9.9/kuraa-desktop.mjs"), "console.log('changed')\n").unwrap();
        let (running, notes) = choose(&dir, "shell-for-tests", KEY, bundled());
        assert!(!running.downloaded());
        assert!(notes.iter().any(|n| n.contains("not as it was released")), "{notes:?}");
        // A file added: the same.
        install(&dir, &bytes, &signature, &archive(FILES), "shell-for-tests", KEY).unwrap();
        fs::write(dir.join("9.9.9/web/extra.js"), "x").unwrap();
        assert!(!choose(&dir, "shell-for-tests", KEY, bundled()).0.downloaded());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn code_is_hashed_again_only_where_a_file_is_not_as_stamped() {
        let dir = temp("stamped");
        let (bytes, signature) = signed("manifest.json");
        install(&dir, &bytes, &signature, &archive(FILES), "shell-for-tests", KEY).unwrap();
        let code = dir.join("9.9.9");
        assert!(code.join(STAMP).exists(), "stamped as it was put in place");
        // A byte changed, its size and its time put back as they were: the stamp is taken at its word, nothing read
        // again (what only something running as the person can do, which could change their data as well).
        let file = code.join("kuraa-desktop.mjs");
        let written = fs::metadata(&file).unwrap().modified().unwrap();
        fs::write(&file, "console.log('9.9.8')\n").unwrap();
        fs::File::options().write(true).open(&file).unwrap().set_modified(written).unwrap();
        assert!(choose(&dir, "shell-for-tests", KEY, bundled()).0.downloaded());
        // Its time not put back: hashed again, and not run.
        fs::File::options().write(true).open(&file).unwrap().set_modified(written + Duration::from_secs(1)).unwrap();
        let (running, notes) = choose(&dir, "shell-for-tests", KEY, bundled());
        assert!(!running.downloaded());
        assert!(notes.iter().any(|n| n.contains("not as it was released")), "{notes:?}");
        // Kept with no stamp (put in place by a shell before this one): hashed, and stamped then.
        install(&dir, &bytes, &signature, &archive(FILES), "shell-for-tests", KEY).unwrap();
        fs::remove_file(code.join(STAMP)).unwrap();
        assert!(choose(&dir, "shell-for-tests", KEY, bundled()).0.downloaded());
        assert!(code.join(STAMP).exists());
        // A stamp of another manifest's is not this one's.
        fs::write(code.join(STAMP), fs::read_to_string(code.join(STAMP)).unwrap().replace("\"manifest\":\"", "\"manifest\":\"0")).unwrap();
        assert!(!as_stamped(&code, &bytes, &read_manifest(&bytes, &signature, KEY).unwrap()));
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn an_archive_with_more_or_other_than_the_manifest_is_refused() {
        let dir = temp("archive");
        let (bytes, signature) = signed("manifest.json");
        let more = archive(&[FILES[0], FILES[1], ("web/evil.js", b"x")]);
        assert!(install(&dir, &bytes, &signature, &more, "shell-for-tests", KEY).unwrap_err().contains("does not list"));
        let changed = archive(&[FILES[0], ("web/index.html", b"<!doctype html>!\n")]);
        assert!(install(&dir, &bytes, &signature, &changed, "shell-for-tests", KEY).unwrap_err().contains("not as it was released"));
        let missing = archive(&[FILES[0]]);
        assert!(install(&dir, &bytes, &signature, &missing, "shell-for-tests", KEY).unwrap_err().contains("missing"));
        assert!(install(&dir, &bytes, &signature, &archive(FILES), "another-shell", KEY).is_err());
        assert!(fs::read_dir(&dir).unwrap().next().is_none(), "nothing left behind");
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn code_that_did_not_start_is_not_run_again_and_old_code_goes() {
        let dir = temp("bad");
        let (bytes, signature) = signed("manifest.json");
        install(&dir, &bytes, &signature, &archive(FILES), "shell-for-tests", KEY).unwrap();
        let (running, _) = choose(&dir, "shell-for-tests", KEY, bundled());
        mark_bad(&running);
        let (running, notes) = choose(&dir, "shell-for-tests", KEY, bundled());
        assert!(!running.downloaded());
        assert!(notes.iter().any(|n| n.contains("did not start")));
        // The app updated in full to as new: the code goes.
        let newer = Running { version: "9.9.9".into(), ..bundled() };
        choose(&dir, "shell-for-tests", KEY, newer);
        assert!(!dir.join("9.9.9").exists());
        // An unfinished download goes too.
        fs::create_dir_all(dir.join("9.9.10.partial")).unwrap();
        choose(&dir, "shell-for-tests", KEY, bundled());
        assert!(!dir.join("9.9.10.partial").exists());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn code_is_on_trial_until_it_has_run_a_minute_and_its_hub_has_started() {
        let at = Instant::now();
        let s = |secs: u64| at + Duration::from_secs(secs);
        // Before hello, and after it: code downloaded that stops, or whose hub does not start, gives way to the app's
        // own; the app's own looks for a release that fixes it.
        let trial = Trial::new();
        assert_eq!(trial.failed(true, s(1)), Failed::RunOwn);
        trial.answered(s(1));
        assert_eq!(trial.failed(true, s(2)), Failed::RunOwn);
        assert_eq!(trial.failed(false, s(2)), Failed::LookNow);
        trial.hub_asked(s(2));
        trial.hub_started(s(5));
        assert_eq!(trial.failed(true, s(30)), Failed::RunOwn);
        // A minute on, its hub started: it works, and a failure is said, as any is.
        assert_eq!(trial.failed(true, s(61)), Failed::Say);
        assert_eq!(trial.failed(false, s(61)), Failed::Say);
        assert!(!trial.on_trial(s(62)));
        // Its hub still starting at a minute: on trial until it has.
        let trial = Trial::new();
        trial.answered(s(1));
        trial.hub_asked(s(1));
        assert_eq!(trial.failed(true, s(90)), Failed::RunOwn);
        trial.hub_started(s(100));
        assert_eq!(trial.failed(true, s(101)), Failed::Say);
        // Its hub not asked for in its first minute (the launcher, a host joined): it has passed, and a hub asked for
        // later is not on trial.
        let trial = Trial::new();
        trial.answered(s(1));
        trial.hub_asked(s(3600));
        assert_eq!(trial.failed(true, s(3601)), Failed::Say);
        // Never answered hello: on trial however long.
        let trial = Trial::new();
        assert_eq!(trial.failed(true, s(600)), Failed::RunOwn);
        // Slow to answer (a first start, its native code looked over): its minute from its hello, so the hub asked for
        // straight after is on trial, and its not starting is its not starting.
        let trial = Trial::new();
        trial.answered(s(90));
        trial.hub_asked(s(90));
        assert_eq!(trial.failed(true, s(91)), Failed::RunOwn);
        let trial = Trial::new();
        trial.answered(s(90));
        assert!(trial.on_trial(s(149)));
        assert!(!trial.on_trial(s(150)));
    }

    #[test]
    fn a_hub_refused_its_data_folder_is_not_the_codes_failing() {
        let at = Instant::now();
        let s = |secs: u64| at + Duration::from_secs(secs);
        // Refused (the kuraa host runs, 1000 S1): never late for it, and past its trial a minute from its hello.
        let trial = Trial::begun_at(at);
        trial.answered(s(1));
        trial.hub_asked(s(2));
        trial.hub_refused();
        assert_eq!(trial.overdue(s(30)), None);
        assert!(!trial.on_trial(s(61)));
        // Asked again while on trial, and failing then: the code's.
        let trial = Trial::begun_at(at);
        trial.answered(s(1));
        trial.hub_asked(s(2));
        trial.hub_refused();
        trial.hub_asked(s(10));
        assert_eq!(trial.failed(true, s(11)), Failed::RunOwn);
        assert!(trial.overdue(s(310)).is_some());
    }

    #[test]
    fn code_on_trial_that_does_not_answer_is_late() {
        let at = Instant::now();
        let s = |secs: u64| at + Duration::from_secs(secs);
        // No hello within two minutes of its start: late, and so not started.
        let trial = Trial::begun_at(at);
        assert_eq!(trial.overdue(s(119)), None);
        assert!(trial.overdue(s(120)).is_some());
        assert_eq!(trial.failed(true, s(120)), Failed::RunOwn);
        // Its hello in time, its hub asked for and not started within five minutes: late.
        let trial = Trial::begun_at(at);
        trial.answered(s(100));
        trial.hub_asked(s(110));
        assert_eq!(trial.overdue(s(409)), None);
        assert!(trial.overdue(s(410)).is_some());
        // Its hub started in time: never late, and past its trial a minute on.
        let trial = Trial::begun_at(at);
        trial.answered(s(10));
        trial.hub_asked(s(10));
        trial.hub_started(s(200));
        assert_eq!(trial.overdue(s(1000)), None);
        // Its hub not asked for within its minute: it has passed, and a hub asked for later is never late.
        let trial = Trial::begun_at(at);
        trial.answered(s(10));
        trial.hub_asked(s(3600));
        assert_eq!(trial.overdue(s(9000)), None);
    }
}
