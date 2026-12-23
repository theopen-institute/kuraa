---
status: done
area: apps
---
# 0369 · What the platform offers, through one interface

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0403](0403-one-manifest-versioned-points.md), [0417](0417-feature-5-shell-and-surfaces.md), [0444](0444-cmd-w-closes-the-tab.md), [0487](0487-file-add-a-workspace.md), [0488](0488-document-menu-always-there.md), [0548](0548-a-device-lists-what-it-can-run.md) and [1017](1017-the-iphones-own-menus.md).
<!-- /made -->

**Status: decided by the owner (2026-12-04, *Decided*, below); steps 1–4 built (*Built*); step 5 decided and built in [0389](0389-saving-battery-and-data.md).**

The owner (2026-12-04), the first of six threads on mobile: *"Design one interface through which Kuraa's features
ask for what the platform offers. … Features would ask what is available rather than which device they are on. Each
platform (the Tauri desktop app, the iOS app, a plain browser, later Android) implements what it can."* It is the
base for an optional component on iOS later (native menus, the share sheet, haptics, the Files app), and, as third
parties will write components, a published contract with a version. The sixth thread (the device's power and network
state) is to go through it; no record of that thread exists yet.

The owner's starting view, to weigh rather than take as given: *"the platform code lives in each app (it is native
and, on iOS, cannot be downloaded), behind one contract, and reports what it has rather than being turned on or off.
What uses it (native menus in place of Kuraa's, haptics, Spotlight indexing) are features or components, turned on
and off as any other in Settings › Components, and offered only where the app reports the service they need — never
keyed on the kind of device."* What follows comes to that view, with two additions: the browser is a platform too
(the page fills in what web standards give), and a few services belong to the host, not the page.

## What is wired ad hoc today

| What | Desktop (Tauri) | iOS app | Browser | How a feature reaches it |
| --- | --- | --- | --- | --- |
| **The app's menu**: Settings, Open Folder, Help, New Document | fixed items in `menu.rs`, emitted to the page | none | none | it does not: `Shell.onPreferences`, `onOpenFolder`, `onHelp`, `onNewDocument` are the core's (`appKeys.ts`); whether `onNewDocument` exists decides ⌘N's keys (`newFiles.ts`) |
| **Choosing a folder** | the system's dialog (`tauri-plugin-dialog`) | the client's FolderPicker (the host's folders) | the same | it does not: `Shell.chooseFolder`, the core's (Settings, Components, Open Folder) |
| **Choosing a file** | the webview's `<input type=file>` | the same (iOS shows its Files picker) | the same | each builds its own input: Import, the theme editor, languages, themes, the client's drop |
| **Saving a file** | `<a download>`, caught by the shell, saved where the system's save dialog says (0127) | `<a download>`, caught as a `WKDownload`, offered in the share sheet (0300) | the browser's downloads | each builds its own link: eight places (Comments, Library, Links, Compile, the theme editor, Preview, Open Elsewhere, Devices); none can tell what became of it |
| **Sharing** | none | only a download's share sheet, above | none | none: invite and publish links go to the clipboard |
| **Opening in another app**: a file | the hub opens it (0301, `open-files.ts`), as it is on this computer (`opensFiles`) | none: `programsHere()` is false under Bare on a phone, so it downloads, so the share sheet | downloads | the core's (`OpenElsewhere.vue`) |
| **Opening in another app**: a link | `window.open` in seven places; the shell sends other addresses to the default browser | the web view has no UI delegate: a link that opens a window probably does nothing, and a plain link may take the page away (not tried; to check on the phone) | a new tab | each calls `window.open` |
| **The spell checker** | the webview's as you type; the editor's own menus ask NSSpellChecker (Mac only) through `Shell.spelling` | the webview's | the browser's | not on the feature context: handed to the editor by `mountText`'s options |
| **The system's voices** (0254) | `Shell.speech` (a Mac's) | none | none | **`ctx.systemSpeech()`**, null where there are none: the one platform service features have, and the precedent |
| **The clipboard** | `navigator.clipboard` | the same | the same | directly, in eight places; it works in every engine Kuraa runs in |
| **Haptics, system search, Shortcuts** | none | none | none | none |
| **Power and network** | none in the page | none in the page | none | none; the host has its own idea of online (`sync-git`) |
| **Which device**: ⌘ or Ctrl in key labels | `navigator.platform` | the same | the same | `ctx.keyLabel`, and its own copy in Files and Office |
| **Which device**: its suggested name | `userAgent` (`deviceName.ts`) | the same | the same | the core's |

**The app's own, not features'**: the connection (`config`), `leave`, `home`, `reconnect`, updates
(`onUpdateReady`, `restartToUpdate`, `onUpdateHeld`, `updateAnyway`), `unsent`, signing in to a server, and on iOS
saving in the background and syncing when woken (0327), the protection class of its folders (0291), the keyboard's bar
(0315) and the safe area (0314). These stay in `Shell` (0009); nothing below changes them.

What the table shows:

- **Each service is said five times**: in `ShellBridge`, in `Shell`, in `resolveShell` copying one to the other, in
  the app's bridge script, and in its Rust. A sixth where it reaches a feature (`systemSpeech` through `featureHost`
  and `features.ts`).
- **Only the core reaches them**, but for the system's voices. No feature, first-party or not, can add an item to
  the app's menu, share a file, or ask for a tap's feel.
- **A service is judged by the presence of a member, or by the system's name** (`programsHere()`: not Bare, or Bare
  on a computer's system, 0366), not by a report of what is there: an iPad with a keyboard, or Android's Files, cannot
  say it can open a file in another app.
- **The iOS app has no bridge** (no `window.kuraa`): nothing native reaches its page but what it catches (downloads).
- **Nothing is versioned between page and app.** A page from another release meets the app's bridge whenever the
  app joins a host (0127), or a server runs a newer Kuraa; every member being optional is what keeps that working
  today.

## What decides the design

- **The device is where the page is, not where the host is.** A server's host serves pages on Macs and iPhones at
  once; a tap's feel or the share sheet belongs to the device in the person's hand. So the interface is reached
  **from the page**, and only where the host is on that same device (the desktop app's hub, the phone's host, as
  `opensFiles` already is) can the host use it too.
- **Native code comes with the app.** On iOS it may not be downloaded (App Store rule 2.5.2, 0291); on the desktop
  it is the app's Rust. So each app implements the services, released with it; components only use them.
- **The browser is a platform too.** Web standards give some of each service (`navigator.share`, `<a download>`,
  `<input type=file>`, `navigator.vibrate`); the page fills these in itself, so no feature writes its own fallback.
- **The owner's standing rules**: nothing keyed on the kind of device; credentials are settings (a key store, if one
  comes, changes where a setting is kept, not what it is); established libraries first; old paths cut freely.
- **Third parties build on it** (0091, 0196): it is published, versioned, and checked where it runs.

## Options, and the recommendation

### Where it lives

- **A. In the page only.** The app's bridge reports its services; the page wraps them, adds the web's, and offers
  them to features' client halves. Covers everything in the table. Does not cover what must happen with no page open:
  keeping the system's search index up to date, a Shortcut run while Kuraa is in the background, sync slowing down on
  a phone in Low Power Mode.
- **B. In the host only.** The app hands its services to its host (the desktop's stdin pipe, Bare's channel on iOS);
  features reach them through the host. Wrong for most: a server's host would buzz nobody's phone, and a page in a
  browser has no app behind its host.
- **C. One catalog, reached in two places (recommended; decided: the page side first).** The page side as A, first. Later, a host side for the few
  services that must work without a page (system search, Shortcuts, power and network for the host's own pacing,
  perhaps a key store), given by the app to **its own host only** (the desktop's hub, the phone's host), never by a
  server. The same names and types on both sides, so a service is one thing whichever side uses it.

### How a feature finds and calls it

- **1. More optional members on `Shell` and the context**, as `speech` and `systemSpeech` were done. Rejected: five
  or six edits a service, and nothing for a third party to declare.
- **2. One entry on the context, by name (recommended).** `ctx.platform(name)` gives the service typed, or null
  where this device has none. A feature declares each in `uses`, as it does the host's services and other features'
  (0091, 0298): `uses: ['platform.share', 'platform.haptics']`; asking for one not declared throws. `platform` is a
  reserved first-party id, so these are ordinary service names (`ctx.service('platform.share')` gives the same), and
  Settings › Components can say what each component uses.
- **3. Each platform's services as a component** (a built-in `platform` feature providing services, 0298). It is
  how option 2 can be built inside, but a component can be turned off and these cannot, and their implementations
  are native: better a part of the core that reads the app's report.

A sketch of the contract (`@kuraa/feature-kit/platform`; names to settle when built):

```ts
interface FeatureClientContext {
  /** A service of this device's, or null where it has none. Ask each time: a page may move between apps (a joined host). */
  platform<K extends keyof PlatformServices>(name: K): PlatformServices[K] | null;
}

interface PlatformServices {
  save: SaveService;          // save(file, name): saved, shared, or cancelled
  share: ShareService;        // can({ files?, url?, text? }); share(...): shared or cancelled
  open: OpenService;          // a link in the browser; a workspace file in another app
  pick: PickService;          // files, and folders where the app can
  haptics: HapticsService;    // impact('light' | 'medium' | 'heavy'), selection(), notice('success' | 'warning' | 'error')
  menuBar: MenuBarService;    // the app's menu bar: commands (0091) placed in it by id (Decided, 4)
  popupMenus: PopupMenuService; // a menu of the page's drawn by the system
  spelling: Spelling;         // as editor-kit has it
  speech: SystemSpeech;       // as 0254 has it
  // later: device (power, network: the sixth thread), search, intents, notifications
}
```

**A feature that is nothing without a service says so**: `needs: ['platform.menuBar']` in its definition and its
manifest. On a device that lacks one, it is not started, and Settings › Components says why in its row ("needs the
system's menu bar, which this app does not offer"). It is judged by the page, on each device, so a component on for a
workspace runs on every device that can and on none that cannot, never by the kind of device. That is the owner's
"offered only where the app reports the service they need".

### How a service a platform lacks degrades

Each service has three tiers: **the app's**, **the web's** (the page fills it in, in every app and browser), and
**none** (null). A feature hides what needs a service it does not have, rather than showing it greyed out; a service
partly there says what it can (`share.can({ files: true })`).

| Service | Desktop (Tauri) | iOS app | Browser | None |
| --- | --- | --- | --- | --- |
| `save` | the system's save dialog | the share sheet (Save to Files, AirDrop…) | the browser's download | never none |
| `share` | the system's share menu on a Mac (NSSharingServicePicker); elsewhere the webview's `navigator.share`, if it has one (not yet tried) | the share sheet | `navigator.share` where the browser has it (Safari, Chromium on Windows and Android) | Firefox on a computer, Linux: the feature copies the link instead |
| `open` | the default browser; a file in its app (the hub's, as now) | links in Safari; a file in another app (the system's Open In) | a new tab; a file downloaded | never none for links |
| `pick` | the system's dialogs, folders too | the system's document picker, folders too | `<input type=file>`; folders none (the client's FolderPicker) | never none for files |
| `haptics` | none on most computers (a Mac's trackpad, perhaps) | the system's feedback generators | `navigator.vibrate` where there (Chromium on Android) | most: features do without |
| `menuBar` | the app's menu bar | an iPad's menu bar and ⌘ overlay (UIMenuBuilder) | none | the page's own menus, as now |
| `popupMenus` | the system's menus (Tauri's `Menu.popup`) | iOS's menus (UIMenu) | none | the page draws its own, as now |
| `spelling` | NSSpellChecker on a Mac; later Windows' and Enchant | later UITextChecker | none | the webview's own checking only |
| `speech` | a Mac's voices | later AVSpeechSynthesizer's | none | the host's voices (0254) |

### Versions

- **The feature-facing contract** is published with the feature kit (0196 §3) as a contract of its own, `platform`
  `1.0`, named in a manifest's `contracts`. A new service, or a member of one, is a minor version. Unlike the core's
  contract, a service present at a version may still be absent on a device: that is the point, so presence is always
  checked.
- **Between the page and the app**, the app reports each service it gives with a whole-number version
  (`{ share: 1, haptics: 1 }`), as extension points have (0146). The page uses a service only at a version it knows,
  so a page from another release, on a joined host, uses what both understand. This bridge is internal: only Kuraa's
  apps implement it, though it is written down for an app someone else might build (Linux packages, say).
- **Who may ask.** The Tauri app answers a joined host's page (not its code) only for leaving and the spell checker
  and voices (0127). That becomes a list kept with each service: `share`, `haptics`, `spelling`, `speech` for any
  page; `menuBar`, `popupMenus`, `pick`, the host side's services for the app's own hub's pages only.

### How each app implements it

- **Desktop**: Tauri's own plugins where there is one (`dialog` and `opener`, already used; `clipboard-manager`,
  `notification` when wanted); else a little Rust over the system's own API (the share menu, as the spell checker and
  voices are now). The fixed menu of `menu.rs` keeps the app's own items; Kuraa's come through `menuBar`.
- **iOS**: first a bridge, which it lacks: `window.kuraaPlatform` put in the page by a user script, answered by a
  `WKScriptMessageHandlerWithReply` (the same shape as Tauri's `invoke`); then the system's own frameworks, each a few
  lines (UIActivityViewController, UIImpactFeedbackGenerator, UIDocumentPickerViewController,
  UIDocumentInteractionController, UIMenuBuilder; later CoreSpotlight, App Intents).
- **Considered, not recommended**: **Capacitor** (its bridge and plugins: Share, Haptics, Filesystem, Network…, each
  with a web fallback) is the established library for exactly this, but its runtime wants to own the web view and the
  app's start, where Kuraa's page comes from the Bare host at a loopback address. Its plugins' shapes are a good model
  for ours, and its Swift worth reading. **Tauri on iOS and Android** (one shell everywhere) would make each service a
  Tauri plugin on every platform; it is a move of the iOS app (0275), out of scope here, and this contract leaves it
  open.
- **Android, later**: the same bridge (a WebView's message listener), in Kotlin.

## Which services come first

**Step 1, the catalog, with what exists moved in.** `ctx.platform`, `uses: ['platform.…']`, `needs`, the version
report; `spelling` and `speech` moved in (`Shell.spelling`/`speech` gone, read aloud and the editor changed with them;
`ctx.systemSpeech()` deprecated, *Built*, below); the bridge's members by service, one list, not two.

**Step 2, the iOS bridge**, and links checked on the phone (`open`'s links, fixed there if they are broken).

**Step 3, `save`, `share` and `open`**: the eight hand-made downloads become `save`; publish and invite links get
Share where there is one; a file opens in another app on the phone too, and `opensFiles` is the app's report, not
the system's name. This is what people notice first on a phone.

**Step 4, `menuBar`, `popupMenus`, `pick`, `haptics`.** The System menu bar component (on by default) puts commands
(0091) in the app's menu bar, replacing the four `on…` hooks; `pick` takes `chooseFolder` in. System pop-up menus and
haptics are then components that use these (the iOS component the owner has in mind, offered wherever the app reports
them, a Mac's too). *Decided*, 4.

**Step 5, the device's power and network state**, as the sixth thread decides it means, on both sides: decided and
built in [0389](0389-saving-battery-and-data.md), the first service the host side carries (its budget, told by each
app over its channel to its own host).

**Later, the host side**: the system's search (CoreSpotlight on iOS and macOS, fed by 0196's shared index of the
workspace), Shortcuts (App Intents, which Apple reads from the app as it is built, so a fixed few in the app: open a
document, a new document, add text to one, run a command by its id, with the commands features give as its choices),
notifications, the Files app (a File Provider), a key store for credentials. Weighed, and ordered, in [0391](0391-the-platform-for-the-host.md).

## Decided

The owner (2026-12-04), to the four questions this record asked:

1. **Where it lives**: *"Page now, but set up in a way to make adding host-access later easy."* Option C, the page
   side built alone. What makes the host side easy later, kept from the start:
   - **The services' types are free of the page.** `@kuraa/feature-kit/platform` names no DOM type (bytes, not a
     `Blob`; a path or an address, not an element), so a host half can import the same types.
   - **The catalog does not know its transport.** It is made from the app's report (`{ service: version }`) and one
     call (`service, method, arguments → answer`): in the page `window.kuraaPlatform` (*Built*, step 2), on the host later the
     app's pipe (the desktop) or Bare's channel (iOS), which both exist.
   - **Each service says which sides it may be given on** (`page`, `host`), and who may ask on the page (below).
   - **The names are the same on both halves**: `uses` and `needs` take `platform.<name>` in `ClientFeature` and,
     when the host side comes, in `HostFeature`, whose `uses` already takes names.
2. **`needs`**: *"Yes, that's fine. If it can't be run, the device shouldn't fake it."* A component that needs a
   service this device lacks is not started here, and its row says why. The same holds for the services themselves:
   the page's web tier gives a service only where a standard really does it (`navigator.share`, `navigator.vibrate`
   where the browser has them); a stand-in (copying a link where nothing shares) is a feature's own choice, made in
   the open, never a service that says it shared.
3. **The order**: *"Yes, follow that order."* Steps 1 to 5 as above, the host side after.
4. **The menu bar**: the owner asked whether the menu bar is not platform-specific, which it is: a thing only some
   devices have (a computer, an iPad; not an iPhone, not a browser). So the core draws none of it, and what uses it is
   components, as the starting view had it: *"yes, on by default"*. The service splits in two:
   - **`menuBar`**: the app's menu bar. **System menu bar**, a first-party component that `needs` it, **on by
     default**, puts commands (0091) there, the core's too (Settings, New Document, Open Folder, Help), which replaces
     the four `on…` hooks. Switched off, the page's own menus and keys still do everything.
   - **`popupMenus`**: the page's menus (⋯, a file's, a long press's) drawn by the system. **System pop-up menus**, a
     first-party component that `needs` it, **off by default**.
   - **The app's own items stay the app's** (About, Check for Updates, Quit, Edit's standard items the webview needs
     for ⌘C and ⌘V, Window, Reload): they are the app's, as updates and leaving are, not Kuraa's commands.

   The core then has no interface of its own tied to any platform: it offers the catalog and the commands; components
   decide what to do with them.

## Built

**Step 1: the catalog, with the spell checker and the system's voices moved in** (the feature contract 4.4, the
platform contract 1.0).

- **The contract**, `@kuraa/feature-kit/platform` (a shared module of the page, published with the feature kit):
  `PlatformServices` (`spelling`, `speech`), `PLATFORM_SERVICES` (each one's version on the app's side, its sides, whether
  any page may ask, its name for people), `makePlatform(report, call, web)` (the catalog: a service the app reports at
  the version this contract speaks, made from calls; else the page's own; else null), `platformLacks`. It names no
  DOM type, and knows no transport: the host side, later, makes the same catalog from the app's channel to it. A
  manifest may name it: `"platform": "1.0"`.
- **The feature contract 4.4**: `ctx.platform(name)`, typed, null where the device has none, throwing for one not in
  `uses` (`'platform.speech'`; `ctx.service('platform.speech')` the same); `ClientFeature.needs`, each taken as used too.
  `ctx.systemSpeech()` is `platform('speech')`, kept, **deprecated**: removing a member is a major version (0196 §3),
  every component's manifest changed for one method; it goes with the next major. The speech types (`SystemSpeech`,
  `SystemVoice`, `SpokenPassage`) are the platform contract's, re-exported under their names.
- **`needs`, not faked**: a client half that needs a service this device lacks, or one this page does not know (a
  newer contract's), is not started here (`activeFeatures`), and its row in Settings › Components says so on every tier
  ("Needs the system's voices, which this device does not offer: not used here."; `feature-lacks-<id>`).
- **The shell**: `Shell.platform` (the catalog) in place of `spelling` and `speech`; `ShellBridge.platform`
  (`{ report, call }`) in place of `spellingSuggestions`, `addToDictionary`, `systemVoices`, `systemSpeak`. The web
  shell makes the catalog in every case (`apps/web/src/shell.ts`): the app's where there is a bridge, the browser's
  (none yet: no web standard does these two) where not.
- **The Tauri app** reports what it really has (`bridge.rs`'s `platform_report`, put in each page before `bridge.js` as
  `window.__kuraaPlatform`): the spell checker and the voices on a Mac (the voices from macOS 14, which renders with
  marks), nothing elsewhere, where before Windows and Linux offered both and answered with nothing. Each service's
  methods are the shell's commands as before (`spelling`, `learn_word`, `system_voices`, `system_speak`).
- **Read aloud** `uses: ['platform.speech']`; the editor's spell checker comes from `Shell.platform`.
- **Tests**: `packages/feature-kit/test/platform.test.ts` (the catalog: versions, failures, the page's own, what is
  lacked), `packages/client/test/features.test.ts` (given, refused, not started, said why); `tauri.spec.ts` and
  `read-aloud.spec.ts` ask through the app's bridge (`window.kuraaPlatform` since step 2).

**Step 2: the iOS app's bridge, and links that leave the page.**

- **The platform is the device's, not the connection's.** Step 1 put it on the desktop app's `window.kuraa`
  (`ShellBridge.platform`); but `window.kuraa` is how a desktop app hands the page its host (its connection, its start
  screen, leaving), which the iOS app has none of: its page reaches its host as a browser's does (`?token=`, 0291). So
  every app now puts its services in the page as **`window.kuraaPlatform`** (`PlatformBridge`, `{ report, call }`,
  in `@kuraa/client`'s shell), apart from `window.kuraa`, and the web shell reads it whichever way the page reaches its
  host. The desktop app's bridge script sets both; `ShellBridge.platform` is gone.
- **The iOS app's side** (`apps/ios/App/Platform.swift`): a user script puts `window.kuraaPlatform` in the page's own
  frame before its scripts, with what the app reports; each call goes to a `WKScriptMessageHandlerWithReply`, which
  answers only the page's own frame at the host's own address (scheme, host and port), else refuses, saying so.
- **Its first service, the spell checker** (`spelling` 1, UITextChecker): a word's suggestions, or null if it is
  spelled right, in the language the person reads first that the checker has (the same, or the same language
  anywhere; else English); a word learnt for good. The editor's own menus (a table's) offer suggestions on an iPhone and
  an iPad as on a Mac. The voices (AVSpeechSynthesizer renders with marks on iOS 17 as on macOS 14) are not yet given:
  read aloud keeps the web view's own speech and the host's voices there.
- **Links that leave the page** (`PageDelegate`, which keeps the downloads too). The web view had no UI delegate, so a
  link opened in a new window (`window.open`, `target="_blank"`: every link out of a document, a release's notes, a
  published page, a bookmark) did nothing, and a plain link elsewhere would have taken the page's place, with no way
  back. Now an address elsewhere (the web, mail, calls, messages) opens in its own app, whether it would have taken the
  page's frame or a new window; one of the page's own host, asked for in a new window, opens in the page. That links did
  nothing before was read from the code, not tried on the phone.

**Step 3: `save`, `share` and `open`** (the platform contract 1.1).

- **The contract** gives three services more, each version 1: `save` (`save(file)`), `share` (`can(what)`,
  `share(what)`: true shared, false the person closed it, a rejection where it failed) and `open` (`link(url)`, and
  `file(file)` where the device offers a file to its other apps). A file is `{ name, type?, data }`, its bytes a
  `Uint8Array` or anything with `arrayBuffer()` (a `Blob`), so the host side, later, hands over the same; to an app it
  goes as `{ name, type, base64 }` (the contract's own encoder: JSON is what every app's channel carries).
- **The page's own** (`packages/client/src/webPlatform.ts`), only what a web standard really does: `save` is the
  page's download (`<a download>`), which the desktop app answers with its save dialog and the iOS app with the share
  sheet (Save to Files…), as before; `share` is `navigator.share`, only where the browser has it (asked first with
  empty files of each name and type whether it shares those; none in Firefox on a computer, nor on Linux); `open.link`
  is a window of its own, which both apps open in the system's browser. A browser has no `open.file`.
- **The iOS app** reports `share` (the share sheet: words, an address, files, a mail's subject from the title) and
  `open` (an address in its own app; a file in Open In…, the apps that open it, failing where none does). Its files
  are kept in a folder of their own until the sheet is closed. It gives no `save`: the page's download already reaches
  the share sheet. The desktop app gives none of the three yet: its webview's download and new windows do what they
  did, and whether its webview has `navigator.share` (WKWebView on a Mac) is not yet tried; a Mac's own share menu
  (NSSharingServicePicker) is for later.
- **The eight downloads made by hand are `save`**, each feature naming `platform.save`: a document's Word copy
  (comments), a library item's file, the outside-Kuraa filter (links), a compiled book, a preview's file and the files
  it was made from, a device's document copy, a theme. Where a device has no `save` (none today) they do nothing.
- **Share** where the device has it: beside Copy link in Publish (the page's address, the document's name as its title),
  beside Copy in Invite people (the link, with how to use it). Publish's Open is `open.link`.
- **A file opens in another app on the phone too**: the open-elsewhere pane, where the host cannot open it itself,
  offers **Open In…** where the device has `open.file`, and saves it where not. Whether the host opens files in this
  computer's apps (`opensFiles`) stays the host's to say: it is the host that runs the program (0368's `programsHere`),
  not the app around the page, so it is not made the app's report, as step 3 first said.
- **Tests**: `platform.test.ts` (the encoder, files carried by name, type and bytes, a failure never a success),
  `webPlatform.test.ts` (the browser's share: none where absent, files of their kinds, closed is false). The share
  sheet and Open In… were built for the Simulator, not tried on the phone.

**Step 4, first part: the menu bar** (the platform contract 1.2, the feature contract 4.6).

- **The contract**: `menuBar` 1 (`set(menus)`, `onChoose(fn)`): Kuraa's items, all at once, each menu named by id,
  the app's own (`app`, `file`, `edit`, `view`, `window`, `help`) where it has one, else one of Kuraa's under its
  label, before Window; `null` a line between items. The app's own items stay the app's (About, Check for Updates,
  Services, Hide, Quit, Your Workspaces, Open Folder, Edit's, Reload and zoom, Window's, Show Log File), as decided.
  The app **tells the page** for the first time: `PlatformListen` (`window.kuraaPlatform.on(service, event, fn)`), which
  `makePlatform` takes as a fourth argument; a menu bar whose choices the page would never hear of is none.
- **The feature contract 4.6** (main had taken 4.5 meanwhile, 0373): `onCommandListChange(fn)`, told when what `commandList()` gives may have changed (by
  each command's id, words and keys), so a menu bar keeps in step with what can be done now.
- **The System menu bar** (`@kuraa/menu-bar`, on by default) `needs` `platform.menuBar`, so it runs only where the app
  reports one, and says so in its row elsewhere. It puts `commandList()` in the menus (`menus.ts`): Settings in the
  app's menu (in File elsewhere), New Document and Close Tab in File, the sidebar, a pane beside and Source in View,
  Back and Forward in a Go menu, the shortcuts in Help, the open document's own (a table, the next conflict, its
  settings) in a Document menu, and every component's commands in Tools, each component's together. Only what can be
  done now is there; chosen, the command is done as Go to file does it (0192). New Document has ⌘N in the menu, as a
  computer's apps have it, the page's ⌥⌘N on the shortcuts sheet.
- **The hooks it replaces**: `Shell.onHelp` and `onNewDocument` are gone, and the desktop app's fixed Settings…, New
  Document and Markdown and Shortcuts items with them. **Two stay the app's**: `onOpenFolder` (⌘O opens a workspace,
  which is the app's, as `home` and `leave` are) and `onPreferences`, which the menu bar icon's Settings… still asks
  (its menu is the app's, 0244). The start screen has no Kuraa items (no page of Kuraa's runs there): its Settings…
  went with the rest.
- **The desktop app** reports `menuBar` on every system; `menu_bar_set` (any page of the window's, a joined host's
  too) puts the items in, rebuilding the menu (`menu.rs`: a line only between items, never two), and a page loading
  takes them away. An item chosen is `kuraa:<id>`, told to the page as the `menuBar` service's `choose`. Keys go as the
  menus write them (`accelerator.ts`: `Mod-Shift-z` → `CmdOrCtrl+Shift+Z`; none for a sequence). The page has a key
  first (the webview gives the menu only those its page leaves), so a key never does a command twice: WebKit's way on
  a Mac, which the old menu's ⌘/ relied on too; on Windows and Linux not yet tried.
- **Tests**: `platform.test.ts` (set, told, stopped; none without `listen`), `menus.test.ts` (where each goes),
  `accelerator.test.ts`, and `tauri.spec.ts` choosing Settings and the shortcuts from the menu bar's items.

**Step 4, second part: choosing** (the platform contract 1.3).

- **The contract**: `pick` 1: `files({ accept, multiple })`, a folder's files (`folderFiles`, each with its `path` in
  the folder) where the device can, and a folder of this device's by its path (`folder(purpose)`) where the app has a
  dialog for the host on it. A file chosen is a `PickedFile` (`name`, `type`, `data`, `path`). `FolderPurpose` is the
  contract's now.
- **Each method the app's, else the page's.** The catalog used to take a service whole from the app or whole from the
  page; now, where both give one, each method is the app's where it gives it and the page's where not (`{ ...page,
  ...app }`), so the desktop app gives `pick`'s `folder` and the page its `files`. A service that is nothing without a
  method (`pick` without `files`) is none.
- **The page's own** (`webPick`): `<input type=file>`, made as it is asked within the click that asks it, which every
  browser and both apps show as the system's picker (an iPhone's shows Files); a folder's files where the browser
  chooses folders (`webkitdirectory`); cancelled, none. No `folder` (a browser's page has no paths of the host's): the
  client's FolderPicker of the host's folders, as before.
- **The desktop app** reports `pick` only to its own pages (bridge.ts leaves it out of a joined host's report, as its
  `choose_folder` answers no other); `folder` is that command, with the dialog's words by purpose. **`Shell.chooseFolder`
  is gone**: Open Folder, Settings' folders and a component from a folder ask `pick.folder`, else the page's picker.
- **The six hand-made inputs are gone**: the add-files picker, a language's file, a theme's file, a theme's fonts
  (`uses: ['platform.pick']`), and Import's file and folder (`uses: ['platform.pick']`; its folder button shown only
  where the device chooses folders). What the app draws reaches the catalog by `usePlatform()` (provided by App.vue).
- **Tests**: `platform.test.ts` (the app's folder with the page's files; none without files); the specs that chose
  files by setting a hidden input's (`import`, `themes`, `languages`) now press the button and answer the picker
  (`tests/e2e/choose.ts`), as `image-files` already did.

**Step 4, third part: the system's pop-up menus** (the platform contract 1.4, the feature contract 4.10).

- **The contract**: `popupMenus` 1: `show({ at, items })`, the menu at a point of the page's (its pixels), each item
  `{ id, label, disabled?, checked? }`, `null` a line; the id of the item chosen, or `null` where it was closed with
  none. Given only where the device can say a menu was closed with none chosen.
- **The feature contract 4.10** (main had taken 4.7 to 4.9 meanwhile, 0375, 0377, 0378): a client half's `popupMenus.draw(menu, ctx)`,
  which draws a menu of the page's another way and says what was chosen, or answers `null` (not drawn: the page draws
  it). The core asks the features in use in order and takes the first that draws it (`drawMenu`); one that throws is
  said and passed over.
- **The page's menus** (`ContextMenu.vue`: a file's and ＋'s, the sidebar's views, the core's own menu) go to the
  drawer where one draws them, each item by its place, a group's line before it; what was chosen is done as the page's
  own menu does it (focus given back first). Not a menu with icons on its rows (none since 0377 took the workspace menu's sync away), which only
  the page draws; the page's own where the drawer fails.
- **System pop-up menus** (`@kuraa/popup-menus`, **off by default**, as decided) `needs` `platform.popupMenus` and draws
  every menu with the system's: nothing else of its own.
- **The desktop app** reports `popupMenus` on a Mac and on Windows, whose menus return once closed (a Mac's
  `NSMenu`, Windows' `TrackPopupMenu`), not on Linux, whose do not, so a menu closed with none chosen could not be
  told. `popup_menu` (any page of the window's) builds the menu (`popup:<id>`, a check item where checked), shows it at
  the point, scaled by the window's zoom, and answers once it closes: the item chosen (its event reaches the main
  thread before the menu returns, so it is told first) or none. A second menu answers the first with none.
- **Tests**: `platform.test.ts` (the menu handed over as words and a point; only an id taken as chosen),
  `featureHost.test.ts` (the first drawer that draws it; one that fails passed over; none: the page's). The menus
  themselves were not tried by hand: switching the component on in Settings › Components and right-clicking a file
  in the desktop app tries them.

**Step 4, fourth part: haptics** (the platform contract 1.5, the feature contract 4.11).

- **The contract**: `haptics` 1: `impact(weight)` (`light`, `medium`, `heavy`), `selection()`, `notice(kind)`
  (`success`, `warning`, `error`); said and forgotten, a tap the device could not give none.
- **Moments, the feature contract 4.11**: `Moment` is `menu` (a menu opened), `dropped` (set down in its place by a
  drag), `done` (something asked for, done) or `refused` (refused or failed). Anyone says one (`ctx.moment`); every
  feature in use with `onMoment` is told, one that throws said and passed over. What is felt is a component's, as
  decided: the core names moments, never taps.
- **The core says its own**: `menu` when a long press opens a menu (`longPress.ts`; a right-click is felt already,
  as a click); `refused` for a warning or an error said just after the person did something (the page's transient
  activation, `navigator.userActivation`), so one said on its own (the connection lost) is not felt; `dropped` for a
  row dropped in the file list, or files from the computer (the Files component, now 4.11). `done` is for components
  to say; none says it yet.
- **Haptics** (`@kuraa/haptics`, **on by default**: it is felt only where the device can, and changes nothing else;
  the owner may turn it the other way) `needs` `platform.haptics`: a menu a firm tap (`medium`), a drop a light one,
  done and refused a notice's (`success`, `error`).
- **Where it is felt**: the iOS app's `UIImpactFeedbackGenerator`, `UISelectionFeedbackGenerator` and
  `UINotificationFeedbackGenerator` (the phone's Taptic Engine, as System Haptics allows); the desktop app on a Mac,
  the Force Touch trackpad's (`NSHapticFeedbackManager`: a generic tap, an alignment's, a level's change), felt only
  under a finger on it; the page's own, `navigator.vibrate`, only where the primary pointer is a touch screen (a
  computer's browser has `vibrate` with nothing to vibrate, and would pretend): Chromium on Android, not Safari, which
  has none. Windows and Linux report none.
- **Tests**: `platform.test.ts` (said, and a failure swallowed), `webPlatform.test.ts` (only on a touch screen with
  vibration; each feel's pattern), `featureHost.test.ts` (every feature told, the core's moments and a feature's),
  `feel.test.ts`. Not felt by hand: the iPhone's and the trackpad's taps wait for the owner's trying.

**A fix to step 4** (with 0389's step 1): the desktop app's new commands (`menu_bar_set`, `popup_menu`, `haptic`) were
never given a permission (`build.rs`, `capabilities/`), so Tauri refused them from every page: Kuraa's items never
reached the menu bar, nor a menu the system's draw, nor a tap the trackpad. The tests had not seen it, as a test's
choice of a menu item (`testing.rs`) reached the page whether the item was in the menu or not. Now each has its
permission, for the hub's pages and a joined host's (each is any page's, as the contract says); a test's choice of one
of Kuraa's items is refused unless the page put it in the menu bar (the harness waits for it as the page's components
load); and `tauri.spec.ts` asks the trackpad for a tap and checks the report.
