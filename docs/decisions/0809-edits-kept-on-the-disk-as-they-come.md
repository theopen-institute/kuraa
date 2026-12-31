---
status: in progress
area: sync
changes: [0077, 0136]
---
# 0809 · Edits kept on the disk as they come

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0814](0814-narrower-losses-closed.md), [0818](0818-files-written-whole-everywhere.md), [0823](0823-what-is-kept-found-again.md), [0832](0832-no-step-taken-on-a-guess.md) and [1136](1136-a-device-that-stops-keeps-only-its-own-edits.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-15), after a review of where Kuraa could lose or damage work. Built: steps 1–4 (step 4's first half).**
The review found that an edit the app had taken could be lost when the host stopped before writing it (killed, crashed,
the power cut). The page lets go of its own copy of an edit once the host has it (session's `acked.ts`), and the host
writes the file only once typing has paused two seconds (`flushMs`): typing on without a pause, the file is not written
at all; and while saving is paused (a rebase under way outside the app, no branch checked out, a newer workspace
format) or failing, an open document's edits were kept nowhere but in memory (`saveUnsaved` kept only a room out of its
session), though the person was told they were kept. The owner chose to fix the four findings that could lose anyone's
work first (this record's steps), then the narrower ones, then partial clone's.

## Decided

1. **Each edit on the disk as it comes, until its file holds it** (built). The host keeps a journal of each room it
   writes (`room-journal.ts`, beside the room cache): begun at the first edit after its file was last written — a
   person's, or another device's; the host's own seeding begins none — with the text written then and the room's state;
   then every update the room takes in, the host's own too (one left out could leave those after it unreadable),
   appended and synced to the disk within 100 ms. Once the file holds the room, the journal goes; where edits came
   while it was written, it begins again from the room as it is, on the text just written. A host that starts with a
   journal reads it as edits kept (`readUnsaved`): its updates combined and read by the document's type, then merged
   with the file as edits kept from before a stop always were (an outside change against them where the file moved).
   A journal cut short by a stop reads as far as its last whole update; one the type cannot read is set aside, never
   removed, and said. The journal is the host's, not the page's: it holds every edit that reaches the device that
   writes the file, from any page or device (0077), and holds them while saving is paused or failing.
2. **A store that cannot be read is never taken for empty and written over** (built). Your settings, device settings
   and the hub's small JSON stores read a file each time they change it; a failure to read it (a disk's error, too many
   files open) was taken for no file, and the store written from nothing: every other setting, sealed credential and
   key entry gone, and, your settings being committed, taken from your other computers by the next fast-forward. Now
   only "no such file" is none (`readIfThere`, files.ts), as the records' store and the workspace list had it. Your
   settings, besides, refuse a change where the file is there and cannot be read as settings (it is in git's history);
   device settings, which a person must be able to save, set such a file aside (`settings.json.unreadable-<time>`)
   before writing.
3. **libgit2 puts what it writes on the disk** (built): `GIT_OPT_ENABLE_FSYNC_GITDIR`, which Kuraa never turned on, as
   git's `core.fsync` does (es-git's `enableFsync`, called as libgit2 loads). Before, a commit's new objects could be
   lost to a power cut while the ref naming them was not (Linux's ext4 flushes a rename over a file, not a new file).
4. **Edits kept across an update of Kuraa** (built): kept edits are matched by their type alone, not its version: they
   are text, read again by the type as it is now. Matched by version too, every update took them away.

## Later

- Edits kept for a file that is not opened again (renamed or deleted outside the app while the host was stopped, its
  branch gone): written beside where it was as the host starts, as `keepBeside` does for a room whose file went. Left
  by 0814: a kept draft has no file either, and the kept entry does not say which it is; it needs to first. *Done in
  [0823](0823-what-is-kept-found-again.md).*

## Not decided

- Whether the page should also keep its copy of an edit until the host says it is written (a `flushed` naming how far
  the room's edits go), as well as the host's journal: the page cannot tell a room its host writes from one another
  device leads (0077), and an edit carried twice into a room could be merged in twice. *Decided against: the host is in
  charge of an edit once it has it (owner, 2026-12-15); its durability is the host's to see to.*
