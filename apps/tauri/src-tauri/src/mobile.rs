// The iOS app's entry (0399): Xcode's app calls `start_app` (Tauri's mobile entry), which runs this. So far its window
// alone, on the page it starts with (ios/pages/starting.html); the host, the page and what the app offers its page
// come in the next steps (0399's plan), from apps/ios's Swift.
use tauri::{WebviewUrl, WebviewWindowBuilder};

#[tauri::mobile_entry_point]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("starting.html".into())).build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the app");
}
