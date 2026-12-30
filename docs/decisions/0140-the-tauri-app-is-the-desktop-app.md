---
status: done
area: apps
changes: [0051]
---
# 0140 · The Tauri app is the desktop app, and installed copies of the Electron app become it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0852](0852-a-releases-files-named-one-way.md).
<!-- /made -->

> Completes [0127](0127-a-tauri-shell.md): the Tauri app is released, and the Electron app is gone.
> Changes [0051](0051-the-app-updates-itself.md) (what a release builds and how it updates).

The owner, told what was left before the switch (an update key, Windows signing, trying it on Windows,
rehearsing the handover): *"Do everything you can to move things over. I'm eager to go live and don't
need to test windows first. We can troubleshoot that along the way. Signing for windows can come later
too."*

## What a release builds

The Release workflow builds `apps/tauri` (`scripts/build.mjs`) on five runners: macOS on Apple silicon and
on Intel, Windows, and Linux on x64 and Arm (Ubuntu 22.04, whose glibc the builds then need). On a Mac
it is signed with the Developer ID (`MAC_CERTIFICATE_P12`, imported into a keychain of the job's own) and
notarized with Apple's API key, as the Electron app was; on Windows it is unsigned for now
(`RELEASE_UNSIGNED` names `win`, as it did). Each update is signed for the Tauri updater with
`TAURI_SIGNING_PRIVATE_KEY`, whose public half (`TAURI_UPDATER_PUBKEY`, a variable) is in every copy built.
The app is started once (`scripts/smoke.mjs`) before anything is added to the draft. The server's jobs are
as they were.

The app's version is `apps/tauri/package.json`'s (`pnpm release` sets it; `tauri.conf.json`, the server's
build and the release's tag check read it).

## How installed copies of the Electron app become it

They update as they always have, through electron-updater, from the release's `latest-mac.yml`,
`latest.yml`, `latest-linux.yml` and `latest-linux-arm64.yml`. Those now name the Tauri app's builds, by
their sha512 (`updater-manifest.mjs`: each build job writes its part, the manifests job merges them, with
the Tauri updater's `latest.json`):

- **macOS**: the zip (`package-mac.mjs` makes it as electron-builder did, both processors in one
  `latest-mac.yml`). Squirrel.Mac takes it because the Tauri app has the same identifier
  (`org.kuraa.desktop`) and is signed with the same Developer ID; the program and the data folder are the
  same too.
- **Windows**: the NSIS installer, which electron-updater runs silently. Its hooks
  (`src-tauri/windows/hooks.nsh`) first uninstall the Electron app from `%LOCALAPPDATA%\Programs\kuraa`,
  silently and in place, so its shortcuts and its entry in Apps & features go before this app's are made,
  and then, as electron-updater asks with `--force-run`, start the app. The data (`%APPDATA%\kuraa`) stays.
  The Electron builds were unsigned, so electron-updater checks no publisher.
- **Linux**: an AppImage replaces itself with the Tauri AppImage; a `.deb` or `.rpm` installs the Tauri
  package, also named `kuraa`, which upgrades the old one (through pkexec, asking for a password, as
  before).

From then on the Tauri app updates itself from `latest.json` (0127).

## The Electron app removed

`apps/desktop` is gone, with its tests (`desktop.spec.ts`, the electron-builder configuration's), Electron's
packages and their build permissions. What the Tauri app used of it moved into `apps/tauri`: the script
that fetches git (`scripts/fetch-git.mjs`, into `apps/tauri/vendor/git`), its pages (`pages/`: the starting
page, the launcher, the closing page, the updates window's), the updates window's view and words
(`src/update-view.ts`, `src/strings.ts`) and their tests, with the release script's.

## The rehearsal

The Tauri workflow (every push and pull request) now also builds the app as the Release workflow does,
unsigned and with an updater key made for the run, starts it, and merges every platform's part into
`latest.json` and the `.yml` files; Linux on Arm is tested there too. What it cannot rehearse: the
signing and notarizing, and an installed Electron copy taking the update. Those are tried by the first
release, on Windows first by its users (the owner chose not to wait).

## Not done

- Windows signing (Azure Trusted Signing, through `KURAA_WINDOWS_SIGN_COMMAND`).
  *Settled: said in [0707](0707-kuraa-under-the-agpl.md) too, and kept there.*
- Spell suggestions on Windows and Linux in the editor's own menus; an icon (0127).
  *Settled: the icon is made ([0141](0141-the-app-icon.md)); the suggestions are [0127](0127-a-tauri-shell.md)'s.*
- `apps/tauri` keeps its name. *Decided against: renaming it, the choice made here.*
