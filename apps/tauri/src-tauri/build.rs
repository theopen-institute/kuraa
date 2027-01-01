// The app's commands (src/bridge.rs; on an iPhone, src/mobile.rs), each with a
// permission of its own, which the capabilities (capabilities/) give to the pages
// they are for.
//
// The tests' command (test_result) is only in a build with the `test-control`
// feature, and only that build takes the capability that gives it
// (capabilities/test/): a release has neither (0136).
fn main() {
    let test = std::env::var_os("CARGO_FEATURE_TEST_CONTROL").is_some();
    // A pattern of our own: Tauri then leaves it to us to say when to look again.
    println!("cargo:rerun-if-changed=capabilities");
    // The shell's fingerprint, built in (src/code.rs, scripts/build.mjs; decision 0145).
    println!("cargo:rerun-if-env-changed=KURAA_SHELL");
    let capabilities = if test { "./capabilities/**/*.json" } else { "./capabilities/*.json" };
    let commands: &'static [&'static str] = if test { &WITH_TESTS } else { &WITH_TESTS[..WITH_TESTS.len() - 1] };
    tauri_build::try_build(tauri_build::Attributes::new().capabilities_path_pattern(capabilities).app_manifest(tauri_build::AppManifest::new().commands(commands))).expect("the app's build");
}

/// Every command; the last is the tests' alone.
const WITH_TESTS: [&str; 47] = [
    "open_folder",
    "leave",
    "home",
    "choose_folder",
    "open_in_browser",
    "open_window",
    "windows_before",
    "window_shows",
    "update_ready",
    "update_held",
    "update_anyway",
    "restart_to_update",
    "restart_app",
    "restart_host",
    "spelling",
    "learn_word",
    "system_voices",
    "system_speak",
    "speech_read",
    "speech_give",
    "speech_control",
    "menu_bar_set",
    "popup_menu",
    "haptic",
    "device_facts",
    "notify_show",
    "notify_allow",
    "notify_open_settings",
    "notify_clear",
    "notify_withdraw",
    "links_take",
    "updates_ready",
    "updates_choose",
    "updates_open",
    "updates_size",
    "closing_saved",
    "closing_steps",
    "quit_now",
    "keep_words",
    "kept_words",
    "drag_out",
    "drag_out_end",
    "page_console",
    // The iOS app's alone (mobile.rs: its share sheet, Open In…).
    "share",
    "open_link",
    "open_file",
    "test_result",
];
