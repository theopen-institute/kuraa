---
status: done
area: apps
changes: [0140, 0145, 0223]
---
# 0852 · A release's files named one way, and only those something reads

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0855](0855-download-links-to-the-latest-release.md), [0887](0887-kuraa-notes-appcast-in-kuraas-release.md) and [1108](1108-ten-open-questions-answered.md).
<!-- /made -->

**Status: built.** Ends [0140](0140-the-tauri-app-is-the-desktop-app.md)'s handover of the Electron app's copies;
moves [0223](0223-the-shell-is-what-it-is-made-from.md)'s list of the shell's files into
[0145](0145-code-only-updates.md)'s code manifest.

The owner (2026-12-16) found a release's files grown to shocking numbers: v0.32.3 had 59, named in four ways
(`Kuraa-0.32.3-mac-arm64.dmg`, `Kuraa_0.32.3_amd64.deb`, `Kuraa-0.32.3-1.x86_64.rpm`,
`kuraa-server-0.32.3-darwin-arm64.tar.gz`), with three names for one processor (x64, amd64, x86_64) and two for
another (arm64, aarch64). GitHub cannot hide a release's files, so the release carries fewer, each named so that what
it is for can be read from its name. Asked about a universal Mac app, the owner chose to keep one build per processor.

## What goes

Nothing reads 25 of the 59 (download counts showed one each, the release checking itself):

- **14 `.sig` files** beside the desktop builds and the code manifests. Tauri's updater, and the app's own check of a
  code update, read each signature from `latest.json`, where `updater-manifest.mjs` and `code-package.mjs` already
  put it. The server archives' 6 `.sig` stay: a server reads its archive's beside it (`apps/kuraa/src/selfupdate.ts`).
- **The Electron app's 6**: `latest-mac.yml`, `latest.yml`, `latest-linux.yml`, `latest-linux-arm64.yml` and the two
  Macs' `.zip`. Copies of Kuraa before 0.14 no longer update; none has asked since 0.31. A Mac's app is still zipped
  to be notarized, and the zip thrown away.
- **5 `.shell.json`**: what each platform's shell fingerprint took in, which `shell-changes.mjs` compares against the
  next release's. It goes into the code manifest as `shellFiles` (about 7 KB beside its 88; the app reads past it).
  `shell-changes.mjs` still reads the file of a release before this one (a `TRANSITION` until 0.34).

So 34 files, where there were 59: 9 for people to install, 12 for servers (6 archives, 6 signatures), and 13 for
installed copies (`latest.json`, 2 Macs' whole apps, 5 platforms' code and its manifest).

## How each is named

`apps/tauri/scripts/release-names.mjs` names them all, and the release workflow uploads only what it names:

| For | Named | v0.33.0, for example |
|---|---|---|
| people, to install | `Kuraa-<version>-<os>-<arch>.<kind>` | `Kuraa-0.33.0-mac-arm64.dmg`, `Kuraa-0.33.0-windows-x64-setup.exe`, `Kuraa-0.33.0-linux-arm64.deb` |
| servers | `kuraa-server-<version>-<os>-<arch>.tar.gz` and `.sig` | `kuraa-server-0.33.0-linux-x64.tar.gz`, `kuraa-server-0.33.0-mac-arm64.tar.gz` |
| installed copies | `latest.json`, `update-<version>-<os>-<arch>.<kind>` | `update-0.33.0-mac-arm64.app.tar.gz`, `update-0.33.0-linux-x64.code.tar.br` |

- **One word for each system and processor:** `mac`, `windows`, `linux`; `arm64`, `x64`, whatever Tauri's bundler
  called them. The Linux and Windows builds are copied under these names by `updater-manifest.mjs part`, into
  `bundle/downloads/` beside a Mac's.
- **The version between dashes in each name:** a Mac's update is taken only as the version its signed comment's file
  name holds ([0243](0243-the-audits-small-findings.md)); `update-0.33.0-mac-arm64.app.tar.gz` holds it as
  `Kuraa-0.33.0-…` did.
- **`update-` for what is not to be opened**, so the files people want come first and those for installed copies
  together after them.
- **The servers' archives say `mac` and `windows` too**, not Node's `darwin` and `win32`. Installed servers look for
  their archive by name (`apps/kuraa/src/selfupdate.ts`), so one on a Mac or Windows would have stopped updating; the
  owner said none runs there yet. The Linux ones keep their names. Inside, each archive's native parts stay under
  Node's name (`native/darwin-arm64/`), where the program looks for them.
- **`latest.json` stays where it is**: every installed copy asks for `releases/latest/download/latest.json`.

Below its notes, each release's page says which file to download, for which computer (the `draft` job).

## Not decided

- Whether to keep building for Intel Macs: macOS 26 is the last for them. Dropping them takes 6 files (the `.dmg`,
  the `update-…app.tar.gz`, the code and its manifest, a server archive and its `.sig`). *Decided against: the owner
  keeps building for Intel Macs (2026-12-16).*
- Whether servers are worth releasing for Macs and Windows (8 of the 34 files): none has been downloaded but by the
  release itself. *Settled by the owner (2026-12-30): Linux alone, in [1108](1108-ten-open-questions-answered.md).*
