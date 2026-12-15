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

    /// Whether the app's player needs the host (0811): reading, with a voice of the host's, which it asks the host for.
    /// The host is kept from idling in the background while it does.
    pub fn host_needed(&self, needed: bool) {
        self.call("hostNeeded", serde_json::json!({ "needed": needed }));
    }

    /// What the app gives its page of the platform's services (0369): `{ "spelling": "1.0", … }`, or none if the Swift
    /// cannot say. Waited on, so asked before the event loop runs (the Swift answers it on a queue of its own).
    pub fn report(&self) -> serde_json::Value {
        match self.0.run_mobile_plugin::<serde_json::Value>("report", ()) {
            Ok(mut said) => said["report"].take(),
            Err(e) => {
                eprintln!("kuraa-ios: report: {e}");
                serde_json::json!({})
            }
        }
    }

    /// A call of the page's to one of the platform's services (`service.method(...args)`), answered by the Swift: its
    /// value, or why there is none.
    pub async fn platform(&self, service: &str, method: &str, args: serde_json::Value) -> Result<serde_json::Value, String> {
        let call = serde_json::json!({ "service": service, "method": method, "args": args });
        let mut said = self.0.run_mobile_plugin_async::<serde_json::Value>("platform", call).await.map_err(|e| e.to_string())?;
        Ok(said["value"].take())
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
