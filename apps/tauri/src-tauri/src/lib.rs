// Kuraa as a Tauri app (0127; on iOS, 0399): one crate, two entries.
//
//   desktop  the desktop app (desktop.rs): the window, the hub in the Node it carries, menus, the menu bar, updates;
//            started by main.rs, the program
//   mobile   the iOS app (mobile.rs): started by Xcode's app, which links this crate as a static library
//            (`start_app`, Tauri's mobile entry); its host is the phone's, in a bare-kit worklet (0275), started by
//            its plugin, the app's Swift (apps/ios/plugin)
//
// The desktop's modules are the desktop's alone: on a phone there is no Node to start, no menu bar, no updater (the
// App Store updates it), and no program of the system's that most of them call.

#[cfg(desktop)]
mod bridge;
#[cfg(desktop)]
mod browsers;
#[cfg(desktop)]
mod code;
#[cfg(desktop)]
mod desktop;
#[cfg(desktop)]
mod device;
#[cfg(desktop)]
mod drag_out;
#[cfg(desktop)]
mod haptics;
#[cfg(desktop)]
mod host;
#[cfg(desktop)]
mod keystore;
#[cfg(desktop)]
mod links;
#[cfg(desktop)]
mod memory;
#[cfg(desktop)]
mod menu;
#[cfg(desktop)]
mod notifications;
#[cfg(desktop)]
mod own_windows;
#[cfg(desktop)]
mod people;
#[cfg(desktop)]
mod presence;
#[cfg(desktop)]
mod relaunch;
#[cfg(desktop)]
mod shell;
// The system's voices and the app's player for reading aloud (0254, 0695): a computer's and an iPhone's.
#[cfg(any(desktop, target_os = "ios"))]
mod player;
#[cfg(any(desktop, target_os = "ios"))]
mod speech;
#[cfg(desktop)]
mod spelling;
#[cfg(desktop)]
mod spotlight;
#[cfg(desktop)]
mod strings;
#[cfg(desktop)]
mod testing;
#[cfg(desktop)]
mod trash;
#[cfg(desktop)]
mod bookmarks;
#[cfg(desktop)]
mod tray;
#[cfg(desktop)]
mod updates;
#[cfg(desktop)]
mod window_buttons;
// The words of the app's own first and closing pages, in the person's language (1155).
#[cfg(any(desktop, target_os = "ios"))]
mod words;

#[cfg(desktop)]
pub use desktop::run;
#[cfg(desktop)]
pub(crate) use desktop::{failed_to_start, plain, start_host};

// Android, when it is built (0221's step 11), has an entry of its own.
#[cfg(target_os = "ios")]
mod mobile;
#[cfg(target_os = "ios")]
mod signer_ios;
#[cfg(target_os = "ios")]
mod onnx;
