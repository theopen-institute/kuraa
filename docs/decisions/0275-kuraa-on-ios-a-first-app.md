---
status: done
area: apps
---
# 0275 · Kuraa on iOS, a first app

[0221](0221-a-host-on-phones.md)'s step 8, begun: an iOS app that runs Kuraa's host on the phone, as the desktop app
runs it on a computer, and shows its page. Built from the repository (`node apps/ios/build.mjs`) and tried in the iOS
Simulator; not yet on an iPhone.

## What it is

- **The host is the hub**, as the desktop app starts it (`packages/host-bare/src/phone.ts`): every workspace in its
  list, the page served on loopback, workspaces made, opened and joined through the hub's API as on a computer. It runs
  in a bare-kit worklet (Bare, as [0265](0265-the-host-under-bare-in-the-tests.md) tests it), with libgit2 alone
  (`KURAA_GIT=libgit2-alone`), every libgit2 call on its own thread as
  [0266](0266-libgit2-on-threads-of-its-own.md) has it (`bare-worker`, inside the worklet).
- **The app is a shell** (`apps/ios/App/KuraaApp.swift`): it starts the worklet with the host's settings as
  `NAME=value` arguments (its folders, the page, libgit2's thread), waits for the one line the host sends on Bare's
  channel (`{url, token}`, or `{failed}`), and shows `<url>/?token=<token>` in a web view. Everything else the page
  asks the hub, as in a browser.
- **Its folders:** your identity, keys, settings, the list of workspaces and the host's log in Application Support, the
  app's own, never shown; workspaces in Documents, which the Files app shows as Kuraa's (`UIFileSharingEnabled`,
  `LSSupportsOpeningDocumentsInPlace`).
- **An error nothing caught** is said, everything is saved, and the host goes on (`lastResort`, as the desktop app's
  does): under Bare an uncaught exception would otherwise end the app.

## How it is built

`apps/ios/build.mjs`, in five steps:

1. **The host for iOS** (`packages/host-bare/build.mjs --ios`): the hub and libgit2's thread bundled, then packed by
   `bare-pack` for `ios-arm64` and `ios-arm64-simulator` with their addons linked (`--linked`), not beside the bundle
   as on a computer. Every native addon the bundles load (34) is made an `.xcframework` by `bare-link`, found from the
   bundle's own files and resolutions (a package with `"addon": true`).
2. **libgit2 is an addon package** like Bare's own (`@kuraa/git-native`, `"addon": true`): its build for iOS put in
   `prebuilds/<host>/kuraa__git-native.bare`, where `bare-link` takes it, and loaded by `require.addon` under Bare, so
   a sealed bundle (and its worker) finds it.
3. **The page**, apps/web's build, carried in the app.
4. **The Xcode project written**, not kept: XcodeGen (a pinned release, its download's checksum checked) from a spec
   the build writes, with the app's Swift, BareKit (`bare-kit-swift` 2.5.1, the Bare 1.39 the addons are built for) and
   the addons' frameworks. In `build/project`, apart from `build/derived`: on a disk that ignores case, `xcodebuild`'s
   own `info.plist` there is the app's `Info.plist`.
5. **Built** by `xcodebuild`, for the Simulator, or with `--device` for an iPhone (signing needs your Apple team,
   chosen in Xcode).

It needs Xcode with an iOS Simulator runtime, and libgit2 built for iOS (`build-es-git.mjs --target
aarch64-apple-ios`, `--target aarch64-apple-ios-sim`).

## Departs from 0221's step 8

- **A Swift shell, not the Tauri app built for iOS.** The shortest way to try the host on iOS: bare-kit is a Swift
  package, and the shell is a hundred lines. Whether the app stays its own shell or becomes the Tauri crate's mobile
  entry is left until the rest of step 8 (going to the background, invite links, data protection) shows what each costs;
  the host and the page are the same either way. *Settled by [0399](0399-the-ios-app-on-tauri.md): the Tauri crate's
  mobile entry.*
- **The page speaks to the hub, not the app to the host.** 0221 has the app send the host `host.rs`'s messages
  (`start`, `add`, `join`…). The page already does all that through the hub's API, as the desktop app's page does; the
  channel carries only where the page is. Messages are added for what only the app can do (going to the background,
  an invite link opened), when those are built.

## Found by trying it

The Simulator (iOS 26.5): the app starts, its host serves, the page shows Kuraa's welcome; a workspace made, a file
written and committed by libgit2 on its thread, inside the app (the repository sound to the git program); opened in the
page, live editing over the hub's WebSocket.

- **The hub's WebSocket tunnel** to a workspace's host copied the request's `rawHeaders`, which Bare's requests have
  not: the first room opened ended the host. It takes the headers where there are no `rawHeaders` (`hub.ts`).
- **What is asked of a workspace still opening** (0103), as the app's page asks as it starts, waited for ever: Bare lets
  go of a request no one reads, and one piped once it has ended never ends the request it is piped into (Node's
  streams end it). The hub reads its body as it waits, and passes it on whole.
- **A program started with a callback** (`execFile`, the fill for Bare's want of programs: the cloud-folder check's
  `xattr`, under Bare on a Mac) told its callback and also threw: Node's `execFile` listens for its child's error
  itself. The fill now tells only whoever listens.
- **The app's folders move.** iOS gives an app a new container when it is updated or installed again, its files carried
  over, so the list's workspaces, kept by where they are, were all *gone*. The host keeps where its folders were
  (`folders.json`, beside the list) and, finding them moved, takes the list's workspaces that were in them where they
  are now before the hub reads it (`src/folders.ts`). A workspace elsewhere (a folder another app shares, opened in
  place) needs a bookmark iOS keeps, not a path: when opening one is built.

`packages/host-bare/test/bare.test.ts` asks the same of the phone's host under Bare on a computer: a workspace made
through the hub, edited live through its tunnel, and found again with its edit once the app's folders have moved.

## Not yet

- On an iPhone (signing), and a phone syncing with a computer from the app (0263 tried the host under Bare, not the
  app). Signing built in [0291](0291-kuraa-on-an-iphone-and-in-testflight.md). *Done in [0291](0291-kuraa-on-an-iphone-and-in-testflight.md).*
- Going to the background saves and commits; coming back connects again; keys under iOS's data protection: built in
  [0291](0291-kuraa-on-an-iphone-and-in-testflight.md). Invite links open the app (step 8's rest).
  *Partly built in [0291](0291-kuraa-on-an-iphone-and-in-testflight.md); left: an invite link that opens the app.*
- A page for touch and small screens (step 6).
  *Done in [0294](0294-the-page-at-a-phones-width.md), with [0309](0309-a-long-press-for-a-right-click.md), [0315](0315-a-formatting-bar-on-touch-screens.md), [0342](0342-a-long-press-is-one-things.md) and [0345](0345-sheets-pinches-and-what-hover-showed.md).*
- CI for a phone's build (libgit2 alone has its CI job since [0281](0281-libgit2-carried-by-the-app-and-the-server.md)). *Done in [0308](0308-testflight-from-the-release.md).*
