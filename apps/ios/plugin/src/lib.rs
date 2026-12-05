//! The iOS app's Swift as a Tauri plugin (decision 0399): its host (ios/Sources/Host.swift), what it offers its page
//! (Platform.swift) and what the Swift app's views did (KuraaPlugin.swift), made as the app is built, before UIKit
//! starts. The crate's iOS entry (apps/tauri/src-tauri/src/mobile.rs) adds it, and asks it what Tauri's hooks find
//! (a download to share, a link to open elsewhere).
#![cfg(target_os = "ios")]

use std::path::Path;

use tauri::{
    plugin::{Builder, PluginHandle, TauriPlugin},
    Manager, Runtime, Url,
};

tauri::ios_plugin_binding!(init_plugin_kuraa_ios);

/// The plugin's Swift side.
pub struct KuraaIos<R: Runtime>(PluginHandle<R>);

impl<R: Runtime> KuraaIos<R> {
    /// A download kept, offered in the share sheet (Save to Files, AirDrop, Mail…).
    pub fn share_file(&self, file: &Path) {
        self.call("shareFile", serde_json::json!({ "path": file.to_string_lossy() }));
    }

    /// An address elsewhere, opened in its own app (Safari, Mail).
    pub fn open_url(&self, url: &Url) {
        self.call("openUrl", serde_json::json!({ "url": url.as_str() }));
    }

    /// Not waited on: asked from wry's delegates, on the main thread, where the Swift answers.
    fn call(&self, command: &'static str, args: serde_json::Value) {
        let handle = self.0.clone();
        tauri::async_runtime::spawn(async move {
            if let Err(e) = handle.run_mobile_plugin_async::<serde_json::Value>(command, args).await {
                eprintln!("kuraa-ios: {command}: {e}");
            }
        });
    }
}

/// The plugin's Swift side, from the app or a handle to it.
pub trait KuraaIosExt<R: Runtime> {
    fn kuraa_ios(&self) -> &KuraaIos<R>;
}

impl<R: Runtime, T: Manager<R>> KuraaIosExt<R> for T {
    fn kuraa_ios(&self) -> &KuraaIos<R> {
        self.state::<KuraaIos<R>>().inner()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("kuraa-ios")
        .setup(|app, api| {
            app.manage(KuraaIos(api.register_ios_plugin(init_plugin_kuraa_ios)?));
            Ok(())
        })
        .build()
}
