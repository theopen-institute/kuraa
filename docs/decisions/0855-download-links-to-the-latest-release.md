---
status: done
area: apps
changes: [0852]
---
# 0855 · Download links to the latest release, its files named without a version

**Status: built.** Changes [0852](0852-a-releases-files-named-one-way.md)'s names for what people download.

The owner (2026-12-16) asked for links on the front page (the README) to the most common downloads, pointing at the
latest release. GitHub serves a release's file at `releases/latest/download/<name>` only by its exact name, and
0852's names held the version (`Kuraa-0.33.0-mac-arm64.dmg`): a link to one would have broken at the next release.

So what people download is named without a version: `Kuraa-mac-arm64.dmg`, `Kuraa-mac-x64.dmg`,
`Kuraa-windows-x64-setup.exe`, `Kuraa-linux-x64.deb`, `.rpm` and `.AppImage`, and the same for `linux-arm64`
(`apps/tauri/scripts/release-names.mjs`). Nothing installed reads those names:

- Windows' installer and Linux's builds are also their updates, named in `latest.json` by their address
  (`releases/download/v<version>/…`), and taken as the version their signed comment says (`version:`, which Tauri's
  bundler writes; 0243), whatever the file is called.
- A Mac's update, whose signed comment says only its file name, keeps the version in it
  (`update-<version>-mac-<arch>.app.tar.gz`); so do the code updates and the servers' archives, which no person
  downloads from a link.

The README links to the Macs' two, Windows', and Linux's three for x64, and to the latest release's page for the
rest. A downloaded file no longer says its version; the app's About window does, and it updates itself.

The links lead nowhere until the first release made with these names is published.
