// The iOS app's entry (0399): Xcode's app calls `start_app` (Tauri's mobile entry, apps/ios/App/main.m), which runs
// this. Its window, on the page it starts with (ios/pages/starting.html) until the host serves its own; the host, and
// what the app offers its page, are the plugin's (apps/ios/plugin: the Swift, given the window's web view as it is
// made). Here, what Tauri's hooks are told: links elsewhere, opened in their own apps, and downloads, offered in the
// share sheet (new windows are the plugin's: wry answers them on macOS alone).
use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};

use tauri::{webview::DownloadEvent, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_kuraa_ios::KuraaIosExt;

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

#[tauri::mobile_entry_point]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_kuraa_ios::init())
        .setup(|app| {
            let opener = app.handle().clone();
            let sharer = app.handle().clone();
            // Where each download was asked to go: the finished event has no path on Apple's platforms.
            let kept: Arc<Mutex<HashMap<String, PathBuf>>> = Default::default();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("starting.html".into()))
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
