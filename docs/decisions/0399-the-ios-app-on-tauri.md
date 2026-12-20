---
status: in progress
area: apps
---
# 0399 · The iOS app on Tauri

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0966](0966-a-start-timed-and-the-iphones-host-started-first.md).
<!-- /made -->

> Settles what [0275](0275-kuraa-on-ios-a-first-app.md) left open (a Swift shell for now, or the Tauri crate's
> mobile entry) and [0369](0369-what-the-platform-offers.md)'s "Tauri on iOS and Android (one shell everywhere)",
> within [0221](0221-a-host-on-phones.md)'s step 8.

**Status: step 5 begun** (the iPhone trial: what it found fixed, the rest untried; TestFlight with the next release). The owner asked what a Tauri shell would gain over the Swift one, how big a move it is,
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
   desktop's `bridge.js`, each service a command of the plugin's, given by the capabilities. (Built as the desktop's
   bridge code and the crate's commands, which ask the plugin: below.)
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
  the desktop that breaks the phone's build is seen as it is made. (Since step 3, the app's build makes the library.)

## Step 3: the iOS app on Tauri

The app is the crate's iOS entry: its Swift is the entry's plugin, and Xcode's app links the crate.

- **The plugin** (`apps/ios/plugin`, the crate `tauri-plugin-kuraa-ios`, a dependency of the app's crate for iOS
  alone): its Swift package (`ios/`) is the Swift app's, built by cargo (swift-rs) with Tauri's Swift API and BareKit's
  Swift side. `Host.swift` is `KuraaApp.swift`'s `KuraaHost`, its SwiftUI state a callback (`onSaid`); `Platform.swift`
  is as it was; `KuraaPlugin.swift` does what `KuraaApp`, `Page`, `PageDelegate` and `RenderPage` did. Made before
  UIKit starts, it registers the wake-ups to sync, sets the notifications' delegate and hears the app go to the
  background and back; given Tauri's web view, it sets it as `Page` did, starts the host, loads its page with the
  WebKit bridge, and puts the render page under it.
- **The entry** (`src/mobile.rs`): the window, and what Tauri's hooks are told: a link elsewhere opened in its app
  (`on_navigation`), a download kept and offered in the share sheet (`on_download`), each through the plugin. New
  windows are the plugin's (`NewWindows`, in front of wry's UI delegate), as the spike found.
- **Links to Kuraa, Spotlight's results, Shortcuts.** tao's scene delegate passes on a `kuraa:` link opened while the
  app runs, but not one that starts it (in the scene's connection options), nor a Spotlight result (a user activity
  with no web address): the plugin puts a method of its own in front of each of the three (`Arrivals`), as the Mac's
  `spotlight.rs` does with tao's app delegate. The app declares the scene lifecycle (`UIApplicationSceneManifest`),
  which UIKit is to require and which tao takes only where it is declared. The Shortcuts actions (`App/Intents.swift`)
  stay in the app's own sources, where Xcode reads them from, and post their link's action and words to the plugin.
- **Pushes that wake the phone** ([0400](0400-waking-a-phone-to-sync.md), built beside this): the push token and a
  background push are told to the app's delegate, which is tao's, with none of those methods; and UIKit reads which
  methods a delegate has as it is set. So the plugin, made before `UIApplicationMain`, puts its own in
  `UIApplication.setDelegate:`, which adds the three to the delegate's class before UIKit has it (`Push`, only in a
  build given a wake relay). The longer round while charging is registered as the plugin is made, as the short one.
- **The build** (`apps/ios/build.mjs`): the crate built as a static library (`cargo rustc --lib --crate-type
  staticlib`, debug, or release for the App Store) for the Simulator or an iPhone; BareKit's framework fetched from
  bare-kit-swift's release, pinned with its checksum (the plugin's package pins the same version), linked and embedded
  by the app with the addons' frameworks; the frameworks the crate's Rust calls linked by name (a static library
  leaves them to the app); the app's start a `main.m` calling `start_app`. The modes are as they were, so CI: iOS
  (`--check`) and the Release workflow's ios job (`--archive --upload`) call it as before, Rust's target for an iPhone
  added first.
- **The shell**: the crate's manifest, lockfile and `lib.rs` change (the plugin, for iOS alone), so the next release
  is a whole-app update again; the plugin is no part of a computer's app, and not in the fingerprint.
- **Tried in the Simulator** (iOS 27): the host serving in 0.5–2 s, the page and the render page as before, the page's
  bridge answering (spelling, the device's facts), a download offered in the share sheet, a link elsewhere opened in
  Safari, going to the background saving and suspending the host, coming back resuming it, the scene delegate's
  methods taken before its scene connects. `KURAA_TRY_SCRIPT=<script>` (a build for trying it) runs a script in the
  page and logs what it returned.
- **Not tried here**: a link or a Spotlight result reaching the app (the Simulator asks *Open in "Kuraa"?* first,
  which nothing here can answer), Shortcuts' actions, the keyboard over the page (the web view now fills the window
  and WebKit makes room for the keyboard, where SwiftUI made the view smaller above it), the system's wake-ups to sync
  (the Simulator has none), a build for the App Store: the iPhone's trial, step 5.

## Step 4: the platform's services on `invoke`

The page asks the phone's services as a computer's page asks a computer's: one bridge, by the same commands' names,
each given to the page by a capability.

- **One bridge, two entries.** What `bridge.ts` had of the platform (each service's methods, each a command; the
  listeners; `window.kuraaPlatform`) is `src/platform.ts`, which the desktop's `bridge.ts` and the phone's
  `src/phone-bridge.ts` both use. The phone's is that alone: its window shows its own host's page only, so the page is
  given all the app reports (no `OWN_ONLY` to filter), and it is told of events through `window.__kuraaShell.emit`,
  as a computer's page is. `stage.mjs` bundles it as `build/phone-bridge.js`; `apps/ios/build.mjs` stages the bridges
  (`--bridge`) before it builds the crate. The table gains the phone's services, `share.share` and `open.link` /
  `open.file`, and haptics pass the page's weight and notice's kind, which a Mac's trackpad ignores.
- **The crate's commands** (`src/mobile.rs`): `spelling`, `learn_word`, `haptic`, `device_facts`, `notify_show`,
  `notify_allow`, `links_take` (the desktop's names and arguments), and `share`, `open_link`, `open_file` (the phone's).
  Each passes its call to the plugin's `platform` (`{ service, method, args }`), which answers on the main thread as
  the WebKit bridge did (`PlatformServices.pageCall`), and only while the web view shows the host's page (its address
  and port, as the bridge checked). What the page is given (`window.__kuraaPlatform`) is the plugin's `report`, asked
  once as the window is made and put before the bridge, as `desktop.rs` puts the desktop's.
- **The capabilities** name their platforms: `hub`, `app` and `joined` a computer's (`macOS`, `windows`, `linux`),
  and `ios` (new) the host's page on loopback (`http://127.0.0.1:*`, the window `main`), with the ten commands.
  `build.rs` lists the three new commands with the others, so each has its permission.
- **What the app tells the page** (the device's facts as they change, a notification clicked, links waiting) is one
  `PlatformTeller` for the window's web view, which calls `window.__kuraaShell.emit('platform', …)`.
- **The shell**: `bridge.ts` (now through `platform.ts`), `stage.mjs`, `build.rs` and the three computers'
  capabilities change, so the next release is a whole-app update; `build/phone-bridge.js` and `capabilities/ios.json`
  are no computer's, and left out of the fingerprint as `mobile.rs` is.
- **Tried in the Simulator** (with `KURAA_TRY_SCRIPT`): the report as the Swift gives it; spelling's suggestions and
  a word learnt; the device's facts; each kind of tap; links taken; a link to an address no app opens refused by the
  Swift; a command the capability does not give (`system_voices`) refused by Tauri; an event told to a listener, and
  not once it stops listening. The share sheet and Open In… from the page wait for the iPhone (step 5), as nothing here
  taps.

## Step 5: on the iPhone

The owner's trial on their iPhone (2026-12-05), development builds installed from here (`build.mjs --device`). What
it found, each fixed:

- **A black screen, then a crash, after updating from the Swift app**: iOS kept the Swift app's scene, whose delegate
  is SwiftUI's, and tao gives its own only to a scene connecting anew. The plugin now answers tao's delegate for any
  window scene's configuration that names another (`onlyTaoScenes`, logged).
- **A crash now and then**: the search index's replies (Spotlight, 0391) answered on its own queue, where Tauri's
  channel wants the main thread; now on the main queue.
- **Technical text for a moment at start**: the crate built without Tauri's `custom-protocol` feature is a
  development build, which asks a development server for the page and shows Tauri's error until its own is served.
  `build.mjs` builds it with the feature, as `tauri build` does the desktop's.
- **Checkboxes and radio buttons** on a touch screen: a label led by one a centred row with a gap (`style.css`).
- **An outside link's bar** (and the other first bars over a document) below the ⋯, Back and Forward that float over
  its top, not padded around them, where no formatting bar holds them.
- **Tabs always shown**: [0406](0406-no-tabs-for-one-on-a-phone.md), shown only for more than one, as on a computer.

Tried on the iPhone: the app starting, signing in, the host serving and syncing (its files' times in the app's
container), coming back from the background. **Not yet tried**, left for the owner to come back to: the share sheet
and Open In… from the page, an export's download, a notification while in the background, `kuraa:` links (running
and from cold), Spotlight, Shortcuts, the keyboard and the formatting bar, the system's wake-ups to sync; an App Store
build (`--archive`) and TestFlight, which the owner makes with the next release.
