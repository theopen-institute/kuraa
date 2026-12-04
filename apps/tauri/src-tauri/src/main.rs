// Kuraa's desktop app, the program (src/desktop.rs; the crate is a library too, which the iOS app links: 0399).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    kuraa_lib::run();
}
