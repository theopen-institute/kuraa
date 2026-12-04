# 0399 · The iOS app on Tauri

> Settles what [0275](0275-kuraa-on-ios-a-first-app.md) left open (a Swift shell for now, or the Tauri crate's
> mobile entry) and [0369](0369-what-the-platform-offers.md)'s "Tauri on iOS and Android (one shell everywhere)",
> within [0221](0221-a-host-on-phones.md)'s step 8.

**Status: step 2 built.** The owner asked what a Tauri shell would gain over the Swift one, how big a move it is,
had it tried (*"do the spike"*), then: *"okay, start moving forward"*.

## Why

The iOS app's shell is a hundred lines grown to nine hundred (`apps/ios/App`), with a bridge of its own
(`window.kuraaPlatform` over a `WKScriptMessageHandlerWithReply`) beside the desktop app's (`bridge.rs` over Tauri's
`invoke`): each platform service (0369) is written, and given to pages, twice, and a third time in Kotlin for Android
(0221's step 11). As the Tauri crate's mobile entry, the iOS app has the desktop's bridge and its permissions
(capabilities), and Android is mostly the same crate.

What it does not change: the host (a bare-kit worklet) and the page are the same either way, and so is the web view
(WKWebView). The Swift stays, as Tauri's plugins on iOS are Swift: what is moved is where it is called from.

What it costs: the app's executable grows by about 9 MB (11.4 MB against about 2, release); Rust is built for iOS
in each app build; and where Tauri's hooks fall short on iOS, the plugin does the work itself (below).

## What a spike found

On branch `worktree-tauri-ios-spike` (`spikes/tauri-ios/`, not merged): the Swift app's host and page as a Tauri 2.12
app, in the iOS 27 Simulator.

- **The system's wake-ups to sync are registered in time.** Tauri makes its plugins in `Builder::build`, before it
  hands the thread to `UIApplicationMain`: `BGTaskScheduler.register` succeeded before the app finished launching.
- **The web view is the plugin's to set** (`load(webview:)`): no link previews, no insets of its own, no bar above
  the keyboard (the same subclass), the render page a web view of the plugin's own beside it. The page looks as it did.
- **Downloads**: wry decides as the Swift app did (`shouldPerformDownload`, `Content-Disposition: attachment`, a type
  it cannot show); `on_download` keeps the file (the finished event has no path on Apple's platforms: kept by its
  URL), the plugin offers the share sheet.
- **Links elsewhere**: `on_navigation` opens them in their apps. It is told the address only, not whether the frame is
  the page's own: a frame of the page going elsewhere would open in Safari too.
- **New windows are not Tauri's on iOS**: wry answers `createWebViewWith` on macOS only, so `on_new_window` is never
  called and WebKit opens nothing. The plugin puts a `WKUIDelegate` of its own in front of wry's, passing the rest on.
- **`invoke` from the hub's page** at `http://127.0.0.1:*` works with a capability as the desktop's `hub`.
- **BareKit in the plugin's Swift package** builds, if the crate is linked as a static library only: a `cdylib`
  cannot link without BareKit's framework, which Xcode's app embeds.
- **Tauri's CLI is not the build.** `tauri ios build` refuses without a Simulator runtime of Xcode's SDK's version,
  and its Xcode step runs only under it; `apps/ios/build.mjs` builds the Rust library and runs xcodebuild itself, as
  it does now. (`tauri ios init` also installs libimobiledevice with Homebrew, unasked.)
- Start-up is the same (the host serving after 0.4–0.9 s in each); the footprint about 10 MB more.

## The plan

1. **The spike** (above; not merged).
2. **The crate a library, with an iOS entry** (this record, below): nothing changes on a computer.
3. **The iOS app on Tauri**: `apps/ios/build.mjs` builds the crate's static library for the phone and links it in
   the app it makes now (its XcodeGen project, not Tauri's generated one), its entry `start_app`; the Swift
   (`KuraaHost`, the render page, what `Page` and `PageDelegate` did) a plugin of the iOS entry's, in `apps/ios`;
   downloads and links elsewhere through Tauri's hooks, new windows through the plugin's delegate; the page's
   WebKit bridge kept for now. Built for the Simulator, an iPhone and the App Store as now, so the Release workflow's
   ios job and CI: iOS call it as before.
4. **The platform's services on `invoke`**: the iOS app's WebKit bridge gone, the page's `window.kuraaPlatform` the
   desktop's `bridge.js`, each service a command of the plugin's, given by the capabilities.
5. **On the iPhone**: the owner's trial (background rounds, downloads, notifications, the Files app), then TestFlight.

## Step 2: the crate a library, with an iOS entry

- **`src/lib.rs`** declares the crate's modules, the desktop's under `#[cfg(desktop)]` (Tauri's build sets it, or
  `mobile`); **`src/desktop.rs`** is what `main.rs` was, its `main` now `pub fn run()`; **`src/main.rs`** calls
  `kuraa_lib::run()`. The library is `kuraa_lib`, apart from the program `kuraa`, as Windows' debugger files of a
  library and a program of one name collide. No `crate-type`: a computer's build makes no static library; the iOS
  build asks for one (`cargo rustc --lib --crate-type staticlib`).
- **`src/mobile.rs`**, the iOS entry (`tauri::mobile_entry_point`, so `start_app`): its window, on
  `apps/tauri/ios/pages/starting.html` ("Starting Kuraa…"), until step 3 gives it its host.
- **`tauri.ios.conf.json`** (read for an iOS build alone): the identifier `org.kuraa.ios`, the iOS pages, no Node
  (`externalBin`) and none of the desktop's resources.
- **The desktop's dependencies** (dialogs, the updater, single-instance, autostart, deep links, code updates, TLS)
  are for computers alone (`cfg(not(any(target_os = "ios", target_os = "android")))`): `rfd` does not build for iOS,
  and none of the rest is used there.
- **The shell's fingerprint** (0223) leaves out `src/mobile.rs` and `tauri.ios.conf.json`: a change to them changes
  no computer's app (as the Rust tests, 0271). This change itself changes the shell (`main.rs` and `lib.rs`), so the
  next release is a whole-app update.
- **CI: iOS** checks the crate's library for an iPhone (`cargo check --lib --target aarch64-apple-ios`): a change to
  the desktop that breaks the phone's build is seen as it is made.
