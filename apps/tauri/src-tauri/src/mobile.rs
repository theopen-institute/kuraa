// The iOS app's entry (0399): Xcode's app calls `start_app` (Tauri's mobile entry, apps/ios/App/main.m), which runs
// this. Its window, on the page it starts with (ios/pages/starting.html) until the host serves its own; the host is the
// plugin's (apps/ios/plugin: the Swift, given the window's web view as it is made). Here:
//
//   - what the app offers its page of the platform's services (0369, step 4 of 0399): the desktop app's own bridge
//     (src/platform.ts, as build/phone-bridge.js) put in the window, with what the Swift reports, and each method a
//     command below, by the desktop's names (bridge.rs), which capabilities/ios.json gives the host's page alone, and
//     which asks the Swift (its `platform`); but for the system's voices and the player that reads with them in the
//     background (0254, 0695), which are this crate's, as a Mac's (speech.rs, player.rs);
//   - what Tauri's hooks are told: links elsewhere, opened in their own apps, and downloads, offered in the share sheet
//     (new windows are the plugin's: wry answers them on macOS alone).
use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};

use serde_json::{json, Value};
use tauri::{webview::DownloadEvent, AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_kuraa_ios::KuraaIosExt;

/// The page's side of the platform's services (src/phone-bridge.ts, bundled by scripts/stage.mjs).
const PHONE_BRIDGE_JS: &str = include_str!("../../build/phone-bridge.js");

/// What opens in another app: the web (Safari, or the app a link belongs to), mail, calls and messages (as
/// Platform.swift's `Sharing.elsewhere`).
const ELSEWHERE: [&str; 6] = ["http", "https", "mailto", "tel", "sms", "facetime"];

/// Whether an address is the app's own: the page it starts with, the host's on loopback (the page and its render
/// page), or one with no address of its own (a blob, a page the plugin writes).
fn own(url: &Url) -> bool {
    match url.scheme() {
        "tauri" | "about" | "blob" | "data" => true,
        "http" | "https" => matches!(url.host_str(), Some("127.0.0.1" | "localhost" | "tauri.localhost")),
        _ => false,
    }
}

/// A download's own folder (so two of one name never meet), in the app's temporary folder, and its name, never a path.
fn kept_at(asked: &std::path::Path) -> Option<PathBuf> {
    let name = asked.file_name().map(|n| n.to_string_lossy().into_owned()).filter(|n| !n.is_empty()).unwrap_or_else(|| "Download".into());
    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).ok()?.as_nanos();
    let folder = std::env::temp_dir().join("Downloads").join(stamp.to_string());
    std::fs::create_dir_all(&folder).ok()?;
    Some(folder.join(name))
}

/// The page's call, passed on to the Swift (Platform.swift's `pageCall`).
async fn ask(app: &AppHandle, service: &str, method: &str, args: Value) -> Result<Value, String> {
    app.kuraa_ios().platform(service, method, args).await
}

/// A misspelled word's suggestions, or null if it is spelled right (the system's spell checker).
#[tauri::command]
async fn spelling(app: AppHandle, word: String) -> Result<Value, String> {
    ask(&app, "spelling", "suggest", json!([word])).await
}

/// The words of the app's first page in the language chosen (1155), said by the page as it opens; null, its own.
#[tauri::command]
fn keep_words(app: AppHandle, words: Value) -> Result<(), String> {
    crate::words::keep(app.path().app_data_dir().ok().as_deref(), &words)
}

/// A word taken as spelled right from now on.
#[tauri::command]
async fn learn_word(app: AppHandle, word: String) -> Result<Value, String> {
    ask(&app, "spelling", "learn", json!([word])).await
}

/// A tap felt: an impact of a weight, a selection, or a notice of a kind (the Taptic Engine).
#[tauri::command]
async fn haptic(app: AppHandle, kind: String, weight: Option<String>, notice: Option<String>) -> Result<Value, String> {
    match kind.as_str() {
        "impact" => ask(&app, "haptics", "impact", json!([weight.unwrap_or_default()])).await,
        "selection" => ask(&app, "haptics", "selection", json!([])).await,
        "notice" => ask(&app, "haptics", "notice", json!([notice.unwrap_or_default()])).await,
        _ => Err(format!("No tap of the kind {kind}.")),
    }
}

/// The page's menu drawn by iOS at its point (1017): the id of the item chosen, or none.
#[tauri::command]
async fn popup_menu(app: AppHandle, menu: Value) -> Result<Value, String> {
    ask(&app, "popupMenus", "show", json!([menu])).await
}

/// The device's power and network (0389).
#[tauri::command]
async fn device_facts(app: AppHandle) -> Result<Value, String> {
    ask(&app, "device", "facts", json!([])).await
}

/// A notification shown (0391): whether it was.
#[tauri::command]
async fn notify_show(app: AppHandle, notification: Value) -> Result<Value, String> {
    ask(&app, "notify", "show", json!([notification])).await
}

/// Whether the person allows the system's notifications (0391), asked the first time.
#[tauri::command]
async fn notify_allow(app: AppHandle) -> Result<Value, String> {
    ask(&app, "notify", "allow", json!([])).await
}

/// The system's settings of Kuraa's notifications opened (1123): whether they were.
#[tauri::command]
async fn notify_open_settings(app: AppHandle) -> Result<Value, String> {
    ask(&app, "notify", "openSettings", json!([])).await
}

/// The notifications of the page's person taken away (0402, 0479): the Swift says whose the page is.
#[tauri::command]
async fn notify_clear(app: AppHandle, person: Option<String>) -> Result<Value, String> {
    ask(&app, "notify", "clear", json!([person])).await
}

/// The page's person's notification of this tag taken away, if it is still there (0651).
#[tauri::command]
async fn notify_withdraw(app: AppHandle, tag: String, person: Option<String>) -> Result<Value, String> {
    ask(&app, "notify", "withdraw", json!([tag, person])).await
}

/// The links to Kuraa other apps opened since last asked (0391, step 2), taken.
#[tauri::command]
async fn links_take(app: AppHandle) -> Result<Value, String> {
    ask(&app, "links", "take", json!([])).await
}

/// Words, an address or files offered in the share sheet: whether they were shared.
#[tauri::command]
async fn share(app: AppHandle, what: Value) -> Result<Value, String> {
    ask(&app, "share", "share", json!([what])).await
}

/// An address opened in its own app.
#[tauri::command]
async fn open_link(app: AppHandle, url: String) -> Result<Value, String> {
    ask(&app, "open", "link", json!([url])).await
}

/// A file offered to another app (Open In…).
#[tauri::command]
async fn open_file(app: AppHandle, file: Value) -> Result<Value, String> {
    ask(&app, "open", "file", json!([file])).await
}

/// The system's voices (0254, as a Mac's: speech.rs), from iOS 17: each as { id, name, language, quality }. Listed on
/// the main thread, as a Mac's are.
#[tauri::command]
async fn system_voices(app: AppHandle) -> Result<Vec<Value>, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        let _ = tx.send(crate::speech::voices());
    })
    .map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || rx.recv().map_err(|e| e.to_string())).await.map_err(|e| e.to_string())?
}

/// A passage said by a system voice, rendered (as a Mac's: speech.rs): not on the main thread, whose callbacks it waits for.
#[tauri::command]
async fn system_speak(voice: String, text: String) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || crate::speech::speak(&voice, &text)).await.map_err(|e| e.to_string())?
}

/// A reading started in the app's own player (0695), which goes on in the background: as a Mac's (bridge.rs).
#[tauri::command]
fn speech_read(webview: tauri::Webview, reading: Value) -> Result<(), String> {
    // The host asked only at the page's own origin, the phone's host that serves it (0972).
    let start = crate::player::Start::from_json(&reading)?.asking_only(webview.url().ok().as_ref());
    crate::player::read(start, crate::player::teller(webview))
}

/// A passage the page rendered for a reading of the player's, or why it could not.
#[tauri::command]
fn speech_give(reading: String, passage: usize, said: Option<Value>, failed: Option<String>) {
    crate::player::give(&reading, passage, said.as_ref().ok_or_else(|| failed.unwrap_or_else(|| "The passage could not be said.".into())));
}

/// The page's word on a reading of the player's: pause, resume, stop, rate, seek, quiet.
#[tauri::command]
fn speech_control(reading: String, what: String, value: Option<Value>) {
    crate::player::control(&reading, &what, &value.unwrap_or(Value::Null));
}

#[tauri::mobile_entry_point]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_kuraa_ios::init())
        .invoke_handler(tauri::generate_handler![
            spelling,
            learn_word,
            haptic,
            popup_menu,
            device_facts,
            notify_show,
            notify_allow,
            notify_open_settings,
            notify_clear,
            notify_withdraw,
            links_take,
            share,
            open_link,
            open_file,
            system_voices,
            system_speak,
            speech_read,
            speech_give,
            speech_control,
            keep_words
        ])
        .setup(|app| {
            // What the Swift gives the page, asked now, before the event loop: put before the bridge in every page the
            // window shows (the host's, which alone is given the commands). And the system's voices, with the app's
            // player (0695), which are the crate's, not the Swift's.
            let mut report = app.kuraa_ios().report();
            if crate::speech::offered() {
                report["speech"] = json!(if crate::player::offered() { "1.2" } else { "1.0" });
            }
            // While the player reads with the host's voice (0811), the host kept from idling in the background, as it
            // asks the host for each passage (Host.swift's `readingNeedsHost`).
            let holder = app.handle().clone();
            crate::player::on_host_needed(Arc::new(move |needed| holder.kuraa_ios().host_needed(needed)));
            let opener = app.handle().clone();
            let sharer = app.handle().clone();
            // The first page's words, in the language last chosen here (1155).
            let words = crate::words::kept(app.path().app_data_dir().ok().as_deref());
            // Where each download was asked to go: the finished event has no path on Apple's platforms.
            let kept: Arc<Mutex<HashMap<String, PathBuf>>> = Default::default();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("starting.html".into()))
                .initialization_script(format!("document.documentElement&&document.documentElement.classList.add('in-app');window.__kuraaPlatform={report};window.__kuraaWords={words};\n{PHONE_BRIDGE_JS}"))
                // A link elsewhere in the page's frame would take the page away, with no way back: opened in its own app.
                // (Told of any frame's, not only the page's: a frame of the page going elsewhere opens there too.)
                .on_navigation(move |url| {
                    if own(url) || !ELSEWHERE.contains(&url.scheme()) {
                        return true;
                    }
                    opener.kuraa_ios().open_url(url);
                    false
                })
                // What the page saves (an export, a compiled book, a render's files): kept, then offered in the share
                // sheet, as an iPhone has no Downloads folder of a browser's. wry decides what is one, as the Swift app did
                // (Content-Disposition: attachment, a type it cannot show).
                .on_download(move |_, event| {
                    match event {
                        DownloadEvent::Requested { url, destination } => match kept_at(destination) {
                            Some(file) => {
                                *destination = file.clone();
                                kept.lock().unwrap().insert(url.to_string(), file);
                            }
                            None => return false,
                        },
                        DownloadEvent::Finished { url, path, success } => {
                            let file = kept.lock().unwrap().remove(url.as_str()).or(path);
                            match (success, file) {
                                (true, Some(file)) => sharer.kuraa_ios().share_file(&file),
                                (_, Some(file)) => {
                                    eprintln!("kuraa: a download failed: {url}");
                                    let _ = file.parent().map(std::fs::remove_dir_all);
                                }
                                _ => {}
                            }
                        }
                        _ => {}
                    }
                    true
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the app");
}
