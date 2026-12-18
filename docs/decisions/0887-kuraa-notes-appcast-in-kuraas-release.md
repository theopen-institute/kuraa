---
status: done
area: apps
changes: [0872, 0636, 0852]
---
# 0887 · Kuraa Notes' appcast in Kuraa's release, as latest.json is

**Status: built.** Asked for by the owner (2026-12-18), after v0.33.1: *"do it the way Kuraa's updater does"*.

## What happened

0872 had installed copies of Kuraa Notes for Mac look at one address that never changes,
`releases/download/notes-updates/appcast.xml`, and had each release replace the `appcast.xml` in the `notes-updates`
release. GitHub refused it: every release in the repository is *immutable* (GitHub's immutable releases), so once
published it takes no new file. `notes-publish` failed on v0.33.0 and on v0.33.1 with *HTTP 422: Cannot upload assets
to an immutable release*, and `notes-updates` has never held an appcast. No installed copy of Kuraa Notes for Mac has
been told of an update.

Kuraa's own updater never met this. Installed copies of Kuraa look at `releases/latest/download/latest.json`, which
GitHub sends to the newest published release, and each release carries a `latest.json` of its own, put in while it
is a draft. Nothing is replaced: the address stays good because *latest* moves.

## What is decided

1. **Each Kuraa release carries Kuraa Notes' appcast, `notes-appcast.xml`**, beside `latest.json`, named as 0852 names
   what installed copies read (`NOTES_APPCAST`, `apps/tauri/scripts/release-names.mjs`): no version in its name, so
   the address stays good. Installed copies of Kuraa Notes for Mac built from now on look at
   `releases/latest/download/notes-appcast.xml` (`make-app.mjs`, for `KURAA_NOTES_UPDATES=github:<owner>/<repo>`; an
   https folder still holds `appcast.xml`). *Built.*
2. **It is the appcast of the newest published Kuraa Notes release that has one.** Where Kuraa Notes was released with
   this Kuraa, that is this one's, which `notes-mac` signed (0872, unchanged); where it was not, or `notes-mac` failed,
   the last one's, carried forward, so that the latest Kuraa release always has it. Put in Kuraa's draft by `publish`,
   just before it publishes. None for a pre-release, which is never the latest. *Built.*
3. **Kuraa Notes' release is published first, by Kuraa's `publish`**, where `notes-mac` passed: the appcast names its
   zip, which has to be there once installed copies are told of it. Its tag is made then, on the release commit, as
   before. `notes-publish` goes. *Built.*
4. **So Kuraa's `publish` waits for `notes-mac` to end, but not for it to pass** (0636 had it wait for none of Kuraa
   Notes' jobs). It runs where Kuraa's own jobs passed and the run was not cancelled, whatever Kuraa Notes' did; each
   of its Kuraa Notes steps going wrong leaves Kuraa's release to be published all the same. On v0.33.1's run,
   `notes-mac` ended 23 minutes before Kuraa's slowest build: the wait costs nothing as things are. *Built.*

## Why

- The way Kuraa's updater already works, on the same releases, with nothing to keep in step: no branch holding a
  published file, no address apps are not meant to poll (`raw.githubusercontent.com`), and immutable releases kept,
  which also keep each release's updates from being changed once out.
- A pointer that moves (the latest release) rather than a file that is replaced is what an immutable store allows.

## What it costs

- **One more download by hand.** Copies of Kuraa Notes for Mac from 0.33.0 and 0.33.1 look at `notes-updates`, which
  can never hold the appcast: they are never told of an update. The next release in which Kuraa Notes goes out says,
  in its `## Kuraa Notes` notes, to download it once more; from that one on, it updates itself. The empty
  `notes-updates` release is left as it is.
- **A file in each Kuraa release**, under 2 KB, among those for installed copies.
