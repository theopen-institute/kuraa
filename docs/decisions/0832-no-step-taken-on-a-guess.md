---
status: in progress
area: sync
changes: [0099, 0783, 0809]
---
# 0832 · No step taken on a guess

**Status: asked for by the owner (2026-12-15), after an audit of the code itself for data integrity (not of the
records). Built: steps 1 and 2.**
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
2. **An error is never absence** (built). Only "no such file" (`ENOENT`, or a folder on the way that is a file) is
   nothing there: `readIfThere`, `readBytesIfThere`, `readIfThereSync`, `isThere` (and `present`, now the same), and
   `absent(e, none)` for a catch, in `peers/base/files.ts`. Any other failure to read is thrown, and the step that
   would have followed is not taken. A file read but not as what it holds (not JSON, not its shape) is set aside beside
   it (`<name>.unreadable-<time>`) where it is a cache or a store made again (the room journal's head, kept edits, the
   space keyring, sealed packs' state, push subscriptions); where it is the only record of something that matters it
   refuses, saying which file, and nothing is written over it. Where it was taken for none:
   - **Written over, or deleted everywhere.** A file that could not be looked at staged as deleted (`existsExactly`,
     `commitPaths`); a folder replaced whose files could not be read put back as none (`replaceFolder`); the room
     journal and kept edits; a device's people (`settle()` moved nothing); the workspace's format file (written with
     this version's names alone, and committed); `~/.kuraa`'s data format; `info/exclude`; a server's people, settings,
     kept settings and push stores; a relay's key and a server's ACME account key, made anew.
   - **Taken away.** Forgetting someone whose list of workspaces could not be read removed none of them after asking,
     then their whole folder, histories and all (`deviceHub.forget`). A folder that could not be looked at had none of
     its files staged, and its whole deletion committed (`isFolder`, both). A delete held for undo whose files could not
     be read was removed, not put in the Trash, and one that could not be put away was removed with the rest
     (`deleted-files.ts`). A file another device deleted was not linked aside first (0822). A person's comments sent back
     were taken away in the workspace they are from.
   - **Written over in another place.** A move or a rename onto a name taken (`lexists`, both), a file written only where
     none is (`placeExclusive`), a space file edited outside the app brought over, your themes carried over onto those
     there, a nested repository's files committed for everyone (`nestedRepos`), a file to hide from running code left
     unhidden, the git config's mode not kept (its secret open to every user of the computer).
   - **Let in.** The keys revoked (`revoked.json`): a revoked key listed, kept in a move and sealed to again. The devices
     held back (`held-back.json`, 0670): this device's own and a sealed space's keys given to devices not yet confirmed.
     A server device's passkeys given back (one removed since given again) and its last approval (an older word taken).
   - **Undone.** The settings a computer took (0673), a feature's format (migrated again from the first), the moves
     made here (this device's own move taken for a theft), a move to a server under way (begun again), a new settings
     key asked for, `people.json` (an identity made beside the one moved into its folder), `person.json` (recovered
     over: kept aside now, as another's is), the signing key a recovery revokes, a fetch's note (0809), a folder's
     `.git` pointer, `settings-signed.json` (and its changes, one at a time), a feature's kept files, self-update's good mark.
   Also the base's order (`recordStore.order`: the policy judged in another order) and "Delete my keys" (`deleteKeys`:
   said done with the keys left). A lint rule (`kuraa/read-not-absent`) refuses, in the host's and the server's code, a
   `readFile`, `readdir`, `stat` or `lstat` whose `catch` (or `then`'s second function) does not look at the error; where
   nothing is lost by it (a cache, what is only shown, a check that refuses), the line says why: 173 of them now.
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

## Later

- `existsSync`, which takes any failure to look for nothing there as the rest did, held by the rule too: about 120 uses
  in the host and the server, each looked at as step 2's were.
