---
status: done
area: sync
changes: [0099, 0783, 0809]
---
# 0832 · No step taken on a guess

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1106](1106-small-open-items-the-easy-ones.md) and [1136](1136-a-device-that-stops-keeps-only-its-own-edits.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-15), after an audit of the code itself for data integrity (not of the
records). Built: all six steps.**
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
3. **The new on the disk before it is pointed at** (built).
   - A space brought in (`bringSpace`): its files written (and those it deletes put away), then its ref moved. A stop
     between leaves files its ref does not have yet, committed as edits made here and merged with what comes again (the
     same, so nothing); before, its ref ahead of files with the old bytes, which the next sweep committed as edits made
     here, undoing what came.
   - The spaces' files laid out for a branch switched (`switchSpaces`): read for the new branch, a mark left
     (`kuraa/spaces-laying-out.json`, the branches its files may be of), the files written and taken away, and only
     then the spaces said laid out for it and the mark taken away (kept where a file could not be written or taken
     away). A start that finds the mark finishes the switch for the branch checked out, where a file as any branch of
     the mark has it is the switch's, never an edit made here committed onto the old branch; what a switch cut short
     wrote that neither branch has is taken away only as it wrote it.
   - History mended (`history-check.ts`): a whole copy's bytes taken only where they are what their id says; in the
     turn, only what is still not to be read mended; a damaged one's copy written beside the history
     (`kuraa/mending/<id>`) before it is taken out, and let go of once the history has it. A check finds a copy kept
     from a mending cut short and writes it first.
   - Integrating: a room's edits written and not committed, kept for the next start (as `saveUnsaved` keeps them)
     before its file is put back as committed; where they cannot be kept, nothing comes in now.
   - A file renamed or deleted whose room is not open: edits kept for it by a host before written beside it (where it
     goes, or where it was: `name.unsaved.md`, in its space where it is in one), not let go of with it; those this
     device no longer reads as kept left in the room cache (`dropRoom`).
   - A history brought back into its folder (`bringRepositoryIn`): moved in whole under a name of its own
     (`.git.kuraa-bringing-in`), then the pointer let go of and the history named `.git`; a look at the folder that finds
     it beside its pointer (or alone) finishes it (`repositoryState`). A history separated (`separateRepository`)
     copied in the turn of the host that has the original open, its refs before its objects, under a name of its own,
     the original host's lock left out, put on the disk, and only then named and pointed to.
4. **libgit2's writes on a Mac's disk itself** (built; released with the libgit2 builds `es-git-326e273-kuraa.8`, pinned). Its `fsync` was
   plain `fsync`, which on Apple's systems reaches only the drive's cache, written later and in any order: a power cut
   could leave a ref naming an object that never reached the disk. Node's is `F_FULLFSYNC` (libuv's). Kuraa's changes
   to libgit2 itself are a patch of their own now (`packages/git-native/build/libgit2.patch`, applied to libgit2-sys's
   copy on every platform, each change for its own): `p_fsync` asks `F_FULLFSYNC` on Apple's systems (macOS and iOS),
   then `F_BARRIERFSYNC`, then `fsync`, as libuv does; and 0290's one way of comparing paths on Windows, which the build
   made by changing the text, moved into it. The pin says which libgit2.patch a release was built with
   (`release.libgit2Patch`), and CI, packing and a release take only one built with this one; a computer's
   `pnpm install` (`use-pin.mjs`) takes the one pinned before it all the same, saying so: the module is the same to
   the host. So until a release of libgit2 is published with it ("Dependency: libgit2", a new `release.tag`, then
   `release.mjs --pin`), a release of Kuraa refuses, as for a changed es-git.patch, and CI builds libgit2 itself.
   Housekeeping's `durable` is Node's already. `files.ts`'s word that no sync on macOS reaches the disk put right.
5. **Merges that keep both of two names one disk takes for one** (built). Two paths the same but for case or Unicode
   form (`Chapter.md` and `chapter.md`, `café.md` composed and decomposed) are two files to git and one to a Mac's or
   Windows' disk: checked out, one wrote over the other. A merge (version 10, `sameOnSomeDisk`) now finds the names it
   adds that a disk would take for one already there or added beside them, keeps the one the first side had (else the
   first by name) and moves each other beside, as `.conflict-<commit>` copies are, saying so. Version 10 merges the
   repository's last 400 merges as 9 did. And a checkout never writes over a file git ignores: a file kept out of git
   here, at a name another device's work adds, is put in the Trash first, as deletions from other devices are (0822),
   in a folder saying it was *ignored here, in the way of a file of that name*; libgit2's checkouts are told not to
   write over ignored files besides (`overwriteIgnored: false`), so one missed stops the checkout rather than goes.
6. **The narrower ones** (built).
   - A server of a sealed workspace lets go of its plain history (its spaces, branches and what it fetched of
     devices') only once a member's device whose sealed logs it carries has said, in the clear as it meets it, a head
     whose history holds each of those refs' commits; until then it keeps them, says so once, and asks again as heads
     are said. It may hold the only copy of what a device sent it before the workspace was sealed.
   - A server's second copy of a workspace (0783) that could not open is kept, said with why, for its owner to let go
     of: what it holds was never read, so not known to be in the copy that is in.
   - Deletions made outside the app are counted over ten minutes, not one sweep: taken away a few at a time, slower
     than a sweep's wait, many are held all the same (0821).
   - A delete whose files cannot be moved aside (another disk, a file held open) copies them aside, then removes them,
     still to be undone; where even a copy cannot be made, the delete stops. A delete given back puts what it cannot
     put back in the Trash, never removes it.
   - A journal append that fails begins the journal again, whole, from the room as it is (which holds what the append
     lost), never going on after a gap.
   - Edits that come while the host closes are journaled: pages stay connected until the relay closes, and the journal
     closes after it.
   - `setRefs` refuses an object not in the history, as `setRef` (libgit2's reference creation) does; a transaction's
     `setTarget` did not ask.
   - The fetch check's note of where a fetch began is kept until its refs are put back, so the next fetch checks from
     there.
   - A host's lock is told stale by the kernel's name for the computer's start (macOS's boot session, Linux's and
     Android's boot_id) where both have one, not by the clock: a clock set an hour on never makes a running holder's
     lock look left from a start before. By the start's time, as before, elsewhere (Windows, a phone).
   - A pack without its index is indexed again by libgit2's indexer, as a fetched pack is, never taken away; only the
     packs housekeeping let go of itself (held open on Windows, now marked `.let-go`) are removed later.
   - A history another folder points to (a workspace listed on the device, or a copy beside it, made in Finder) is
     never removed with one of them; where a list cannot be read, none is.
   - iCloud Drive's placeholders (`.name.icloud`, a file kept in the cloud alone) are never taken for deletions, nor
     committed.

## Not decided

- Whether a folder set aside by a server's start is said anywhere but its log (`server list`, the status page).
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*

## Later

- `existsSync`, which takes any failure to look for nothing there as the rest did, held by the rule too: about 120 uses
  in the host and the server, each looked at as step 2's were. *Done: `kuraa/read-not-absent` holds `existsSync` too;
  of its uses in the host and the server, 45 places ask `isThereFollowing` (only "no such file" is none, any other failure
  thrown) where a wrong "not there" wrote, removed or began afresh (settings read as the defaults and saved over them,
  a device's X-Wing key made anew, a folder put away taken for gone and its links removed, a device that let past
  versions go taken for a whole copy, a server's accounts key made afresh, a sealed copy taken for none or for plain, a
  name taken for free, a copy held taken for none and a second made, the version to go back to pruned); the other 32 say
  why nothing is lost (a log, a program or key looked for, a refusal, what is only shown).*
