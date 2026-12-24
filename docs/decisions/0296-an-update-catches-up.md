---
status: done
area: apps
changes: [0051, 0127, 0145, 0262]
---
# 0296 · An update catches up, and shows every release's notes

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1018](1018-a-testers-reports-of-23-december.md).
<!-- /made -->

Changes [0051](0051-the-app-updates-itself.md), [0127](0127-a-tauri-shell.md) and [0145](0145-code-only-updates.md)
(when the app looks for updates), and [0262](0262-release-notes-shown-in-the-app.md) (the notes it shows).

**Status: built.** While an update is downloaded and waiting, the app keeps looking. A newer release found meanwhile
is downloaded quietly and takes the waiting one's place. With an update's notes come the notes of every release since
the version running, newest first.

The owner: *"an app will display an update notification, but then if another update comes out after that it won't
show that one. this can lead to needing to update twice. Also, if more than one version is updated, all the release
notes should be shown, serially"*.

## Why it needed two updates

`Updates::check` returned at once while an update was ready, and **Check for Updates…** showed the one ready without
looking. A copy that downloaded 0.22.0 and was not restarted for a week, while 0.23.0 came out, put 0.22.0 in place
when it restarted. It found 0.23.0 a minute later, and the person was asked to restart again.

`latest.json` had only its own release's notes. A copy that went from 0.21.0 to 0.23.0 showed 0.23.0's notes alone,
and nothing said what 0.22.0 had changed. That includes an "Update every device" warning, the one thing a release must
say.

## What is decided

- **Looking goes on while an update is ready** (`updates.rs`). The version compared is the newest of the code running,
  the shell's own and the update ready. A newer release is downloaded as any other: its code alone where it has code
  for this shell, else the whole app. Once it is ready it takes the place of the one ready, and the page's notice and
  the tray say so again for it.
  - **Quietly.** While an update is ready, the status stays "ready" for it. Looking, downloading a newer one, finding
    nothing and failing are written to the log only, so **Restart now** stays offered throughout. Restart now pressed
    during a newer download puts in place the one ready, and the newer one is found after the restart.
  - **Check for Updates…** with an update ready shows it, and looks for a newer one.
  - Putting an update in place clears what is ready only if nothing newer has taken its place meanwhile.
  - Replacing works across kinds. Code ready, then a whole app: the code was for the old shell and goes at the next
    start (0145). A whole app ready, then code for this shell: that code runs on the shell as it is, so the whole app
    is not needed. Two codes: both are kept, and the newest runs.
- **`latest.json` carries earlier releases' notes**: `history`, `[{ version, notes, notesUrl }]`, newest first. It holds
  the releases older than this one that have notes, not pre-releases, 20 at most. The Release workflow's manifests job
  writes each earlier tag's notes (its message below the first line, as for the release's own, 0261) to a folder.
  `updater-manifest.mjs merge` reads that folder (`KURAA_RELEASE_HISTORY_DIR`). `notesUrl` is each release's GitHub
  page.
- **The shell picks those since the version running** (`earlier_of`): the releases newer than the code running and
  older than the update, newest first, each cut to 32,000 characters as the update's own notes are (0262). Releases
  with no notes are left out, and only an https `notesUrl` is kept. They go with the update, as `earlier`, in the
  status, the `update-ready` event and `update_ready`.
- **Shown one after another, newest first.** The **Release notes** dialog
  (`ReleaseNotesDialog.vue`, titled "What's new in Kuraa 0.21.1 to 0.23.0" when there are several) and the updates
  window show each release's notes under its version, which links to its page. A single release's notes are shown as
  before, with no version heading. Newest first is how changelogs read: what is installed comes first.
- **With a hold for servers left behind** ([0293](0293-an-update-that-leaves-a-server-behind.md), built at the same
  time): a held release carries the same notes, so its notice's **Release notes** shows them all too. While an update
  is ready, a newer release that would be held stays quiet like the rest: the one ready is offered, and the hold is
  said after the restart, when nothing is ready.
- **The page's side takes one object.** `onUpdateReady` gives an `UpdateReady` (`version`, `url`, `text`, `earlier`)
  in place of three positional arguments.

## What it costs

- A copy with an update ready downloads again when a newer one comes out. That download is at most once every four
  hours, and only for a newer release. Code updates are about 2 MB.
- `updates.rs`, `shell.rs`, `bridge.rs`, the updates window and its bridge are the shell's, so the release that brings
  this is a whole-app update (0145). Only copies that have it look again while an update is ready and show earlier
  notes. The first release whose `latest.json` has `history` is the next one. Tags from before 0261 have no notes and
  are left out.
- Notes edited on GitHub after publishing are not the ones shown here: the app shows the tags' notes, as 0262 says.

## Tests

- `updates.rs`: `earlier_of` (those between the code running and the update, newest first; without notes, left out;
  pages only https; at most 20).
- `updater-manifest.test.ts`: `history` (older, not pre-releases, with notes, newest first, 20 at most).
- `update-view.test.ts`: the window's notes for several releases, each under its version, its link only to https.
- `tauri.spec.ts`: with 9.9.9's code ready, 9.9.10 is released and Check for Updates… takes it in 9.9.9's place. The
  window shows both releases' notes, and an older one's not. The next start runs 9.9.10. The page's **Release
  notes** shows three releases' notes under their versions, newest first.
