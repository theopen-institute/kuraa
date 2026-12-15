---
status: in progress
area: sync
changes: [0099, 0783, 0809]
---
# 0832 · No step taken on a guess

**Status: asked for by the owner (2026-12-15), after an audit of the code itself for data integrity (not of the
records). Built: step 1.**
The audit found Kuraa careful where it was looked at before: files written whole, every branch moved only from where it
was, what other devices send checked before a ref names it, housekeeping taking nothing away until a new pack holds it,
merges that never drop a side, deletions put away. What it found left were places that take a step that loses or undoes
work on a guess: most of them one of two guesses.

- **An error taken for absence.** A file that could not be read (a disk's error, too many files open, a permission) is
  taken for one that is not there, and the next write makes it so: the room journal, the space keyring, the people of a
  device, a server's stores; a file that could not be looked at is committed as deleted, and every device deletes it.
- **A pointer moved before what it points to is there.** A space's ref moved before its files are written, a version
  dropped before its replacement is checked, a folder's history pointed at before it is whole: a stop between the two
  leaves the pointer naming what is not, and the next sweep takes the old for new.

So: **only "no such file" is absence**, every other error a refusal; and **the new written and on the disk, then
pointed at, then the old let go of**. Steps, the most harmful first, each merged as it is built:

## Decided

1. **A server's start takes away only what it knows is a join cut short** (built). It listed its workspaces in a file
   beside them (`.kuraa-workspaces.json`), and at its start took every folder the list does not name for a join cut
   short: taken up where it had a branch and a joined link, else removed whole. A list gone (a copy of the data folder
   that left out files whose names begin with a dot), and every sealed copy (no branch since 0757) and every copy not
   joined by a link went with it. Now a join under way leaves a mark beside its folder (`.joining-<id>`), taken away
   once it is listed or its folder taken away; at the start, a folder with that mark is a join cut short, removed as
   before. A folder without it that is a workspace joined (its link noted, its workspace and secret set) is taken up,
   branch or none: a list lost is made again. Any other — a copy of a workspace held already (0783), a folder the
   server cannot tell — is set aside, never removed: into `.set-aside/<name>-<time>` beside them, and said.
2. **An error is never absence.** `readIfThere` (and an `lstat` of its kind) wherever a store, a journal or a
   file is read before it is written or committed: the room journal and kept edits (`room-journal.ts` `read`,
   `room-cache.ts` `readUnsaved`), the space keyring and sealed packs' state, a device's people (`devicePeople.read`,
   before `settle()`), a server's people, settings, kept settings and push stores, the server devices' passkey lists
   (`serverDeviceOf` never removes a device on a list it could not read), `settings-signed.json` (and its changes in
   turn), a feature's kept files, self-update's good mark; a file that cannot be looked at is never staged as deleted
   (`existsExactly`, `commitPaths`). A store that cannot be read is set aside or refuses, as 0809 has it. A lint rule
   against a file read whose error is taken for null in the host's and the server's code.
3. **The new on the disk before it is pointed at.**
   - A space brought in (`bringSpace`) and spaces laid out after a fetch (`layOutSpaces`): its files written, then its
     ref moved.
   - History mended (`history-check.ts`): the copy's bytes checked against their id, and the damaged version read again
     in the turn, before it is dropped.
   - Integrating: edits written but not committed kept (journal or kept edits) before HEAD's text is put back.
   - A file renamed or deleted whose room is not open: its kept edits read and written beside it, not discarded.
   - A history brought back into its folder (`bringRepositoryIn`): the pointer let go of last; a history separated
     (`separateRepository`) copied in the original's turn, refs before objects, and synced before it is pointed at.
4. **libgit2's writes on a Mac's disk itself.** Its `fsync` is plain `fsync`, which on macOS reaches only the drive's
   cache, in any order; Node's is `F_FULLFSYNC`. The libgit2 Kuraa builds calls `F_FULLFSYNC` on Apple's systems (the
   build changes libgit2-sys's source already), pinned anew; housekeeping's `durable` through Node. `files.ts`'s word that
   fsync on macOS never reaches the disk put right.
5. **Merges that keep both of two names one disk takes for one**: two paths the same but for case or Unicode form, the
   later moved beside (a new merge version); a checkout never writes over a file git ignores without keeping it.
6. **The narrower ones.**
   - A server seals a workspace's plain history only once its sealed packs hold it.
   - A second copy that could not open is not let go of as one out.
   - Deletions made outside the app counted over minutes, not one sweep.
   - A deletion put away that cannot be moved aside is copied aside, never removed.
   - A journal append that fails begins the journal again.
   - Edits that come while the host closes are journaled.
   - `setRefs` checks each object is there.
   - The fetch check's note kept until its refs are put back.
   - A host's lock told stale by the boot's id, not the clock.
   - A pack without its index indexed again, not taken away.
   - A history another folder points to never removed with one of them.
   - iCloud's placeholders never taken for deletions.

## Not decided

- Whether a folder set aside by a server's start is said anywhere but its log (`server list`, the status page).
