// The plugin's Swift package (ios/), built for the phone by swift-rs and linked into the crate; no commands of the
// page's (0399's step 3: the page asks the app through its WebKit bridge, Platform.swift, for now).
fn main() {
    tauri_plugin::Builder::new(&[]).ios_path("ios").build();
}
