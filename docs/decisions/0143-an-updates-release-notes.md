---
status: done
area: apps
---
# 0143 · An update's release notes

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0262](0262-release-notes-shown-in-the-app.md).
<!-- /made -->

> Follows [0051](0051-the-app-updates-itself.md) (the app updates itself) and
> [0127](0127-a-tauri-shell.md) (the Tauri app's updater). Changed by
> [0262](0262-release-notes-shown-in-the-app.md): where the release has its notes in `latest.json`, the app shows
> them itself, and the page is a link beside them.

**Status: built.** The owner asked for a way to see the release notes from the notice an update
brings and from **Check for Updates…**. Until now, Kuraa said only that version 0.15.0 was ready,
not what was in it.

## What changed

**Where the notes are.** A release says where its notes are, in its `latest.json`: `notesUrl`, beside
`version` and `platforms` (Tauri's updater ignores a field it does not know). The Release workflow's
manifests job writes it (`updater-manifest.mjs merge`): the GitHub release's own page,
`https://github.com/<owner>/<repo>/releases/tag/v<version>`, from `KURAA_UPDATES`; or, for updates
kept in a folder of their own, wherever `KURAA_RELEASE_NOTES` says (an https URL). Without either,
a release has no notes link and Kuraa shows none.

It is a link to the notes, not the notes themselves: the release is a draft until everything is
built, and its notes, generated from the commits, are written over before it is published (that
every device must be updated to keep syncing, for one). The page is what was published, as the
GitHub release shows it.

**Where they open.** In the browser, as any outside link from the app does (`open_outside`), and only
an https address (`notes_of` in `updates.rs` drops any other):

- The page's notice when an update is downloaded: **Restart now** and **Release notes**. The shell's
  `update-ready` event, and `update_ready` asked when the page starts, now carry
  `{ version, notes }`; `onUpdateReady` gives the page both.
- The updates window (**Check for Updates…**): **Release Notes**, a link at the start of the row of
  buttons, while the update downloads and once it is ready. It opens the notes and the window stays
  open (`updates_choose('notes')`); Escape still chooses the quiet button, never this one.

Copies of the Electron app (before 0.14) read the `.yml` files, which have no such field: they show
nothing new.

## Tests

`update-view.test.ts` (the window offers Release Notes when the status has notes, and not when it
has none), `updater-manifest.test.ts` (`latest.json`'s `notesUrl`, from GitHub or
`KURAA_RELEASE_NOTES`, never plain http), `updates.rs` (only an https address is taken from a
manifest), and `tauri.spec.ts` (the window and the page's notice show the link when told of notes).
