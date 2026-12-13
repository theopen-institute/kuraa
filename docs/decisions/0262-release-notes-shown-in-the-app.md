---
status: done
area: apps
changes: [0143, 0261]
---
# 0262 · Release notes shown in the app

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0296](0296-an-update-catches-up.md).
<!-- /made -->

Changes [0143](0143-an-updates-release-notes.md) (an update's release notes, opened in the browser), now that the
notes are written before the release is built ([0261](0261-release-notes-written-before-releasing.md)).

*Extended by [0296](0296-an-update-catches-up.md): the notes of every release since the version running are shown with the update's.*

**Status: built.** When an update is downloaded, its notes are shown in Kuraa itself: in a dialog opened from the
notice's **Release notes**, and in the **Check for Updates…** window. The release's page on GitHub is still a
click away.

The owner: *"When the update notification appears, is it possible for the release notes app to display the release
notes in the app itself, not just in the github repo?"*, and then *"build on the same branch, then merge both"*.

## Why 0143 linked to them, and why that no longer holds

0143 put only a link in `latest.json`: the notes did not exist when the release was built. GitHub generated them for
the draft, and they were rewritten by hand afterwards. Since 0261 the notes are in the release's tag before anything
is built, so the Release workflow can put them in `latest.json` itself.

## What is decided

- **`latest.json` carries the notes**: `notes`, the field Tauri's updater already reads, with the Markdown from the
  tag's message. The manifests job reads them as the draft job does and passes them to `updater-manifest.mjs merge`
  (`KURAA_RELEASE_NOTES_FILE`). `notesUrl` stays beside them. A release whose tag has no notes has no `notes`, and
  the app shows the link alone, as before.
- **The shell passes them on** (`updates.rs`, `text_of`). It cuts them to 32,000 characters, stores them with the
  link, and adds them as `text` to the status the updates window draws, to the page's `update-ready` event, and to
  `update_ready`.
- **The page's notice**: **Release notes** opens a dialog in Kuraa (`ReleaseNotesDialog.vue`, titled "What's new in
  Kuraa 0.21.0"). It has the notes, with **View on GitHub**, **Restart now** and **Close**. The notes scroll and the
  buttons stay in view. Without notes, **Release notes** opens the page in the browser, as before.
- **The updates window** shows the notes between the progress line and the buttons, scrolling once they pass 260
  pixels. The link beside the buttons becomes **View on GitHub**. The notes are set again only when they change, so
  the place scrolled to stays put while the download's progress updates.
- **Shown safely** (`releaseNotes.ts` in the client, also used by the updates window's bridge through
  `@kuraa/client/release-notes`). `latest.json` is not signed: only the downloads are. So the notes are rendered
  with markdown-it, an established library, with HTML turned off: any HTML in them shows as text. An image is shown
  as its description, so nothing is fetched, and only https addresses become links. A link clicked opens in the browser: from the
  dialog as any outside link does, and from the updates window through a new command, `updates_open`. Only the
  updates window may call it, and only for an https address.

## What it costs

- markdown-it in the client, and in the updates window's bridge (about 260 KB, all of it markdown-it). The bridge is
  part of the shell, so this release changes the shell's fingerprint. Installed copies take it as a full update, not
  as code alone (0145), which is true of any change to the shell.
- Only copies that have this change show notes in the app. The first release whose notes are shown this way is the
  one after the release that brings it.
- Notes edited on GitHub after publishing are not what the app shows: it shows the tag's notes. The page has the
  edited ones.

## Tests

- `release-notes.test.ts`: what is shown, and that HTML, images and links other than https are not.
- `update-view.test.ts`: the window's notes and its **View on GitHub**.
- `updater-manifest.test.ts`: `latest.json`'s `notes`.
- `updates.rs`: `text_of`.
