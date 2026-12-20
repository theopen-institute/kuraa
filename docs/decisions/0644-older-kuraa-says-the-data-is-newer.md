---
status: done
area: apps
---
# 0644 · An older Kuraa says the data is newer, and finds its update

> Interprets [0576](0576-this-devices-keys-in-the-key-store.md)'s key files and [0099](0099-servers.md)'s news
> of a newer Kuraa; does for `~/.kuraa` what [0208](0208-what-a-kuraa-must-know.md)'s format file does for a
> workspace.

**Status: accepted; built.** Asked for by the owner (2026-12-11), after the downloaded app (0.25.2, with no newer code
downloaded) opened data the edge build had written: *"Key files: 'newer', not 'damaged'"*, *"The app says it once,
clearly, and finds the update"*, *"Wherever workspaces can't open, the list should say why, in words a writer
understands, rather than appear empty."*

## What happened

Since 0576 (first released in 0.26.5) a device's key files hold `{"publicKey": …, "keyStore": "<name in the Keychain>"}`
and no `secretKey`. 0.25.2's reader knew no `keyStore`, so for every workspace and for your settings it said *"The key
in ~/.kuraa/signing.json is damaged … move it aside to make a new one (its device or computer will be a new one to the
others)."* The window flashed an error and showed an empty list. Nothing was damaged: once 0.27.0 was downloaded and
put in place, everything opened. Moving the key aside, as advised, would have made the computer a new device to every
workspace.

Releases already out cannot be changed. What follows is for the next time older code meets newer data.

## What it is now

**Newer, not damaged.** Every file holding a key or an identity says its form, `"format": 1` (`KEY_FORMAT`,
`newerData.ts`), from now on: device and seat keys (`keys.ts`), the key store's files (`storedKeys.ts`: signing, box,
recovery), your settings' keys (`sealing.ts`) and `person.json`. Releases before ignore the field. A reader calls a file
**damaged** only where it does not parse, or its key does not check out. A file of a later `format`, or one it cannot
use that has a field it does not know (0576's `keyStore`, as 0.25.2 met it), is **a newer Kuraa's** (`NewerData`, kind
`newer-data`): *"… was written by a newer Kuraa than this one, and is left as it is. Update Kuraa to open it: nothing is
lost."* Never a word of moving it aside. A box key, which is made anew where it is damaged, is not where it is newer,
nor are your settings' keys; an identity of a later form is never read as none (which would invite a new one).

**A guard for the whole folder.** `~/.kuraa/format.json` names what a Kuraa wrote there that one from before would
misread (`{"requires": ["keys-in-store"]}`), as a workspace's `.kuraa/format.json` does (0208). Names, not a number:
two branches each adding one never claim the same, and an edge build (which says the last release's version while
running newer code) knows exactly the names its code has, so no version is compared. A hub reads it as it starts,
before any file of the folder: where it names something this Kuraa does not know, the hub opens no workspace and not
your settings, refuses your identity's routes and adding a workspace (409, `newer-data`), and says so once in its log.
Otherwise it writes the names it may write before it writes anything (only adding, and only where that adds one); not
a hub that only reads your settings (`pnpm dev` beside the app, 0582). Raise it by adding a name to `CORE_DATA_FORMAT`
whenever a change to `~/.kuraa` would be misread by the code before it; a change to one key file's form raises
`KEY_FORMAT` as well.

**The update looked for at once.** Newer data, found by the guard or by a reader, is told as the news of a newer Kuraa
is (`heardNewerData`, at most once an hour): the desktop app's shell looks for its update at once (desktop.rs's
`newer`), and a server updating itself does too. The update's own notice (*Restart now*) follows as ever.

**Said once, in place of an empty list.** The hub's list marks the workspaces not open for this (`newer`) and itself
where the folder is newer. Where none opens for it, the window says *Update Kuraa to open your workspaces*, *"Your
workspaces were last opened by a newer Kuraa. Update this one to open them: nothing in them is lost."*, with no button
to add one; the error banner for `newer-data` is not shown beside it. In the workspace menu such a workspace is
*(needs a newer Kuraa)*, and choosing it says the same, never offering to take it off the list. Where every workspace
cannot open for other reasons, the window says *Your workspaces cannot be opened* and lists each with why, in the
page's plain words for errors (0325), rather than *Choose a workspace* over nothing.

## Not decided

- Files in a workspace's own `.kuraa` and the app's data folder are not covered by the guard: the first has 0208's, the
  second holds nothing a release has changed the form of yet. *Answered in the item itself.*
- Whether a release should also say in `format.json` which version wrote it, for the log. Left out: an edge build's
  version says too little. *Decided against: an edge build's version says too little.*
