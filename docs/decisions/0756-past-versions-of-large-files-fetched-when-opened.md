---
status: done
area: sync
changes: [0401, 0108, 0073, 0222, 0227, 0248, 0256, 0724]
---
# 0756 · Past versions of large files fetched when opened

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0769](0769-packs-that-leave-past-versions-out.md), [0771](0771-one-whole-copy-not-warned-of.md), [0773](0773-no-whole-copy-warned-of-only-where-relied-on.md), [0803](0803-past-versions-fetched-when-opened-experimental.md), [0815](0815-partial-clones-list-kept-whole.md), [0826](0826-history-checked-and-mended.md), [0829](0829-carrying-apart-from-past-versions.md), [0868](0868-sealed-packs-on-refs-of-their-own.md), [0924](0924-every-health-line-said-plainly.md) and [1071](1071-a-copy-made-with-its-whole-history.md).
<!-- /made -->

**Status: decided by the owner (2026-12-14); steps 1–8 built (5b dropped) and merged; off by default and
experimental since [0803](0803-past-versions-fetched-when-opened-experimental.md).** Lifts the hold of
[0401](0401-memory-let-go-large-files-wait-for-libgit2.md) on large files on demand, for past versions only. Tried
first in a spike ([spikes/large-files](../../spikes/large-files/README.md)).

## What was asked

The owner, on workspaces growing:

> "In my ideal world, it would be possible to decide retroactively and on a device-by-device basis that large binary
> files be stored locally or just referenced and fetched from some other remote. I would want to be able to change how
> this works dynamically without destroying the repo's history. I anticipate a world in which large 30mb pdfs are
> frequently moved into and out of a workspace."

Then, on whether to measure first: *"This app is still in prototyping, and I know this will eventually be a problem.
There's no need to measure."* And, the spike's results read: *"Keep going, but don't merge anything yet."*

## What is decided

**Every device keeps every commit and tree, and every file that is in the workspace now, whole.** A device may **let go
of past versions of large files**: a version of `LARGE_FILE_BYTES` (1 MiB, the kernel's, 0108) or more that the tip of
no branch it holds has (the workspace's own, each space's). It is fetched when something opens it, from a **whole
copy**: a device that keeps the whole history. Nothing in the history changes: the same commits, ids and signatures. A
device can be changed either way at any time: letting go is done by its housekeeping, and keeping everything again is a
fetch.

A PDF moved into a workspace and out again then weighs on a device only while it is there. The same file added again
costs nothing, as now: the same bytes are the same blob.

**Why this, and not:**

- **Pointer files (git LFS) or a store beside git**: decided as a file is added, not afterwards, and they change what
  is in the history. 0108's reasons hold.
- **Rewriting or squashing history**: commits are signed, and every device would have to take the new history.
- **Shallow history** (a device keeps commits only from some date): merges need what both sides started from, the
  write gate checks signed commits back to the policy, and packs build on commits a device would lack. The size of a
  history is in its files, not its commits (0073's spike: 5,274 commits, a pack of 42 MB, nearly all files).
- **Current files fetched when opened too**: not now. The file list, search, renders, runs and status all expect the
  files on the disk, and what a fault could lose would no longer be only past versions.

## Whole copies: the owner's to keep, each device's checks

If every device let go, a version could be nowhere. **Keeping a whole copy is the workspace owner's responsibility,
not the policy's** (the owner, 2026-12-14: *"I think, for now, ensuring the existance of a full copy should be the
owners responsibility, not something recorded in policy. … It seems simpler."*). Nothing in the policy names a
device's choice or stops the last whole copy leaving. What each device can check by itself, it does, before it lets
anything go.

1. **A whole copy is a full-history device** (*The setting*; 0073 step 6): of what it reads, in plain; of what it does
   not, sealed, as a carrier. *Built*: a server that reads the workspace, as the policy says which keys are servers
   (step 5a), and a person's device of full history, for what it reads; in a sealed workspace
   ([0073](0073-encrypted-spaces.md)), a carrier, a server or a full-history person's device (0073 step 6), which
   proves and gives the blocks of a device's own log that hold a version (step 8). An asker asks the servers first,
   then the other devices it is linked to, and one of current content, or one that let go of some itself, refuses
   (passed over, not said in the log). Each device says in its hello that it keeps the whole history (the offer
   `keep`, beside the work it offers, [0368](0368-work-sent-to-a-device-that-can-do-it.md)), for the owner's Health (9).
2. **No whole copy in reach, no letting go.** A device lets go of a space's past versions only when a whole copy has
   just confirmed it holds them (3). Said nowhere but the owner's Health (9): a device with no whole copy in reach
   keeps its versions, quietly.
3. **Let go of version by version, each once a whole copy has confirmed it holds that version.** Not because the
   workspace has a server somewhere.
4. **The last whole copy is the owner's to keep.** Taking a server out of a workspace, or switching it off for good,
   is not stopped. Where devices have let versions go, those versions are then wherever another whole copy or a device
   that never let them go has them. *Was: the last whole copy kept by the policy while devices relied on it; set aside
   by the owner for now (*Not decided*).* The owner, 2026-12-14: *"It's always the owner's responsibility to maintain
   the existence of a full copy. Put all diagnostics and warnings there only."*
5. **Whole copies show that they hold what they say.** Before letting a version go, a device works out a few answers
   to challenges about it (a hash of a random word and the version), and keeps them. Now and then it asks a whole copy
   one of them. A whole copy that answers wrongly, or not at all, is said to the workspace's Health
   ([0744](0744-a-workspaces-health-in-settings-workspace.md)), and the device fetches back what it let go of while it
   can.
6. **When a device finds no whole copy any more** (the workspace has no server), it fetches back what it let go of
   from any device that still has it. Where there is no room, it says so.
   - **And when its person stops reading a space**, what it let go of there comes back at once: a whole copy gives a
     version only to one who may read its space, and a carrier clears the log of a signer who reads no more. A carrier
     keeps such a log a week first (`UNREAD_GRACE_MS`), for what was let go of to come back.
7. **Sealed spaces: a snapshot only from a whole history.** A device that let go of versions never writes a snapshot,
   and a log clears its older packs only after a snapshot that is whole (0073, 3c).
8. **A fetch is checked as a pack is** ([0227](0227-libgit2-in-the-host.md), [0071](0071-network-review.md): nothing
   is fetched by a bare id). The asker names a space, a commit and a path. The whole copy gives the version only if
   the asker may read that space, the commit is in the space's history, and the path there is that version.
9. **Every diagnostic and warning in the workspace's Health, its owner's** ([0744](0744-a-workspaces-health-in-settings-workspace.md);
   the owner and admins see it). Beside how whole copies answered (5) and what could not come back (6): the whole
   copies the device knows of, servers by their kind and other devices by their `keep`, this one by its setting.
   None, it is failing; one, while the workspace has other devices, which rely on it, it is a warning. Nothing of it in
   Settings › Host, nor anywhere else. *One is no longer a warning, only said in the all-well line
   ([0771](0771-one-whole-copy-not-warned-of.md)); none is failing only where a device let versions go
   ([0773](0773-no-whole-copy-warned-of-only-where-relied-on.md)).*

## How a device lets go and fetches (as the spike found)

- **The host fetches first; libgit2 is not changed.** The host knows what each thing it does will read: a past version
  opened, the versions a merge reads, a file restored, a whole-tree checkout, *Send a copy…*. Before it asks libgit2,
  it fetches what is not on the device, over the peer network, and writes it into the repository as any object.
  libgit2 never fetches. So nothing waits on the network on the host's git thread
  ([0266](0266-libgit2-on-threads-of-its-own.md)), and es-git needs no change and no new builds. A read nobody
  foresaw fails cleanly, as the spike found (`NotFound`, naming the version), and is made a fetch first where it shows.
  *The spike tried an object store plugged into libgit2 that fetched as libgit2 read; it worked, but its fetch would
  have waited on the git thread, the one part it could not try. Fetching first needs neither.*
- **The device's list of what it let go of**: each version's id, type and size, where to ask for it (space, commit,
  path), and its challenges, kept beside the history (~/.kuraa/repositories,
  [0700](0700-a-workspaces-history-beside-its-folder.md)). The host answers a version's size, and whether it is in the
  history, from it (the file list's sizes, `has`), as the spike's store did.
- **A version's id from its tree, not by revparse.** libgit2's revparse of `commit:path` reads the object it names, so
  for a version let go of it finds nothing, as if the file were not in that commit. Where something was let go of,
  `resolve` and `objectAt` read the id from the tree instead (`letGo.ts`).
- **Letting go is housekeeping's** ([0256](0256-housekeeping-without-git.md)): a new pack without those versions, once
  each is confirmed, and the old packs taken away as 0256 takes away packs it gathered. This is the first housekeeping
  that removes something, and it removes only what a whole copy has confirmed.
- **On such a device, Kuraa's own housekeeping and packs, not the git program's.** The git program's `fsck` and
  `repack` fail on a missing version, so its `gc --auto` (`tidy`) would never get through, and its `upload-pack`
  (`serveFetch`) would stop at one, as would its fetch, which checks all a ref reaches. A device that let go (its list
  is there) tidies by 0256, serves and fetches by its own packs (`writePack`, `fetchPack`), and refuses git's
  `upload-pack`. *Was: git's housekeeping turned off by `gc.auto` 0; but 0256 takes `gc.auto` as its own limit, where 0
  is never, so the host instead never starts git's on such a device.* *Marking the repository as git's own partial clone* (`extensions.partialClone`, a
  `.promisor` file beside each pack) would let git's run without fetching, as the spike found, but libgit2 then refuses
  to open it unless told (`GIT_OPT_SET_EXTENSIONS`), a change to es-git: not needed (*Not decided*).
- **A version fetched is kept** until housekeeping lets it go again.

## What else changes

The spike found these. Each is built as a step of its own (*Order of work*).

1. **A whole-tree checkout fetches first.** libgit2's checkout is not all-or-nothing: offline, one stopped partway,
   with files already changed while HEAD and the index stayed. The host would take the folder's difference as edits
   to commit, undoing others' work. `fastForward` and `checkoutBranch` first make sure every version the checkout
   will write is on the device, fetching it if not. If that fails, nothing in the folder changes. *Built (step 2):
   refused where one is not; the fetch comes with step 4.*
2. **Renames by likeness only among versions on the device** (`withRenames`, the history's list). Likeness read a
   deleted 3 MB file to compare it, and failed with an empty error when it could not. A version not on the device is
   paired only by the same content. *Built (step 3).*
3. **A merge reads what both sides started from only where both sides are text** (`merging.ts`). Today it reads it to
   learn whether the file is binary, which the two sides already say. The merge's results do not change. *Built
   (step 1).*
4. **Packs from a device that let go never fetch for another**: packing history for another device would fetch all of
   it through this one. A file whose earlier version was let go of is sent whole, not as a change of it
   (`writeThinPack` reads the base, [0724](0724-thin-packs.md)); a pack that would carry a version let go of fails, and
   the asker takes that history from a whole copy (a device joining, or long away). A thin pack taken in whose base
   was let go of is refused by libgit2's indexer, with nothing left behind: the host asks for it again, once, with no
   change of a version it has (`thin: false`). *Built (step 6).* *Leaving those versions out of the pack*, for an
   asker that lets them go too, is *Later*.
5. **Where no whole copy can be reached**, opening a past version says so. History, sizes, the current files and sync
   go on. *Send a copy…* ([0701](0701-send-a-copy.md)) and anything else that reads every version say what they lack instead of failing
   partway.

## The setting

**It chooses the device's mode, as [0073](0073-encrypted-spaces.md)'s step 6 has them** (the owner, through the
sealed-spaces work, 2026-12-14): *"A full-history device is a whole copy of the workspace: in plain, of what it reads;
sealed, of what it doesn't. A current-content device keeps only what it needs to work, and carries nothing for
others."* *Kept on this device* is full history; *fetched when opened* is current content. 0073 step 6 comes first,
with computers on full history and phones on current content; this setting then chooses, and 0073 step 6 reads it to
know what a device carries. There is no other setting for it: no choice by file, no carrying budget.

In **Settings › Host**, beside *Disk use* ([0742](0742-disk-use-in-settings-host.md)): *Past versions of large files:
kept on this device / fetched when opened*, with how much it frees. One setting for the device, for all its
workspaces. It is the same on every kind of device, phones included (no phone special cases, 0221). **Unset, it is
full history on every device** (the owner, 2026-12-14: *"Default setting is full for everyone."*), phones included:
*fetched when opened* only where a device's person chooses it. Departs from 0073 step 6's phones of current content.

**A version fetched when opened is kept as in a cache** (the owner, 2026-12-14: *"Yes, use it like a cache. 30 days
is good as a default"*): on the device until 30 days after it was last opened (`KEPT_OPENED_MS`; each reading of it
renews it, a day at most), when housekeeping lets it go again, once a whole copy confirms it, as before. Kept in
`<gitDir>/kuraa/opened.json`, apart from the list of what was let go of, whose file says the device let go (no
snapshot, nothing served whole).

## Order of work

1. **A merge reads the base only where both sides are text.** Stands alone. *Built.*
2. **Whole-tree checkouts all or nothing**: what a checkout will write checked to be on the device before it starts,
   refused if not. Stands alone, and fetches first from step 4. *Built.*
3. **Renames by likeness only among versions on the device.** Stands alone. *Built.*
4. **The list, and fetching first**: sizes and presence answered from the list, and a fetch before each read the host
   makes of a version not on the device (past versions, merges, restores, checkouts, *Send a copy…*), through a fetch
   the peer network gives in step 5. *Built* (`letGo.ts`: `fetchingFirst`, the list per history), *not yet wired in*:
   nothing lets a version go before step 6, and the fetch comes with step 5.
5. **Whole copies**: in the policy, confirming, challenges, the last one kept. A fetch over the peer network by space,
   commit and path, checked.
   - **5a.** *Built.* Servers are whole copies where they read the workspace: the policy's `wholeCopy`, beside what a
     server does (`can`), so in a sealed workspace none is until step 8. Past versions asked of them on a stream of the
     link's own (`kuraa-past-versions`, `peers/pastVersions.ts`): `get` sends them, `have` says whether it has them,
     `prove` answers a challenge without sending; each given only where a branch of the space the asker may read
     reaches the commit and its tree has that version at that path. Served only by a whole copy. The node says where
     its workspace's versions come from (`setVersionSource`), its linked whole copies in turn.
   - **5b.** *Dropped:* a computer named a whole copy by its person, and the last whole copy kept by the policy. The
     owner keeps a whole copy (*Whole copies*).
6. **Letting go**: housekeeping, git's own turned off, packs that leave those versions out, a thin pack asked for
   again whole.
   - **6a.** *Built.* Packs as *What else changes* 4 says. Housekeeping takes versions out of the history's objects
     (`dropObjects`, `dropVersions`): a loose one's file, and a pack that holds one written again without it, taken
     away only once the new pack holds the rest. A round (`letGoRound`) finds the past versions of large files no
     ref's tree has now, in what each commit of the branches and spaces changed, each with its space, commit and path;
     reads each, works out its challenges and asks one of the whole copies: only one proved is listed, and only once
     listed taken away. Versions only a merge brought are kept. Every repository the host opens fetches first
     (`repositoryAt`, its repositories for merging too); a device whose list is there tidies, fetches and serves by
     Kuraa's own.
   - **6b.** *Built.* Each workspace's node keeps its past versions as the setting says (`PastVersionsKeeping`): ten
     minutes after it starts, every six hours, and a minute after the setting changes. Fetched when opened: two
     versions let go of asked of the whole copies by their next challenge (and two runs of the blocks lent, 8e), then a
     round. A wrong answer, or none from a whole copy that is reached, is said in the log and to the workspace's Health
     (0744: `pastVersions` among its facts, since Kuraa started; *a device that keeps the whole history answered
     wrongly…*, failing; *…no device … answered…*, delayed), and everything let go of fetched back. Kept: everything
     let go of fetched back, a batch of about 64 MB at a time, each checked against its id; the list's file goes with
     its last version, and the device is as one that never let go. What could not be fetched back is said to Health
     too, failing, until it comes. *Fetched back from any device that still has it* (*Whole copies* 6): any device of
     full history that reads it.
   - **6c.** *Built.* When who reads what changes, what this device let go of in a space its person reads no more is
     fetched back at once (`PastVersionsKeeping.unread`), and a carrier keeps the log of a signer who reads its space no
     more for `UNREAD_GRACE_MS` (a week) before it clears it (*Whole copies* 6).
7. **The setting.** *Built.* Settings › Host, above *Disk use*: *Past versions of large files*, kept on this device
   or fetched when opened (`pastVersions` in the hub's settings, kept at once by `PUT /hub/api/past-versions`, nothing
   opened again), and under it each workspace where there is something to say: what was let go of, a workspace with
   is being fetched back. Unset, full history (*The setting*). The node's mode, which carrying (0073 step 6) and
   whole copies follow, is this setting (`fullHistory`).
8. **Sealed spaces**: carriers as the sealed form of a whole copy. Which devices carry, and what, is 0073 step 6's (a
   full-history device carries every sealed space whole; a current-content device none); this step is how a device
   that let go relies on them. *Built*, tried end to end with a server as the carrier
   (`past-versions-network.test.ts`), but for what 0073's steps 6 and 8 bring (*Later*).
   - **Snapshots only from whole histories.** A device whose list is there writes no snapshot, its packs building on
     the last, and leaves a log's first pack to another.
   - **8a.** Each pack says where it holds its large files whole: its envelope's `large`, each id with its entry's
     offset and length in the pack, read from the pack's index as libgit2 makes it in a quarantine (on a phone too;
     `packEntries.ts`). A device keeps the places in its own log while the pack is kept. Read out under Bare, whose
     zlib is bare-zlib, as under Node (`bare.test.ts`, `pack-entries-probe.ts`); on a phone itself, not yet tried.
   - **8b.** A version read from the few blocks its entry spans (`versionFrom`): fetched where they are not here,
     opened by the space's keys, inflated and checked against its id.
   - **8c.** A carrier proves blocks of a log it keeps: the versions stream's `blocks`, SHA-256 of a word and the
     blocks as sealed, answered only from blocks it holds. A carrier serves nothing else of the stream.
   - **8d.** A round in a sealed workspace: a version held in a pack of a log here is listed with that place
     (`sealed`), its challenges about those blocks as sealed, asked of the carriers; fetched as those blocks. This
     device's own log first, which never rolls once it lets go (no snapshot); else another reader's, its newest
     snapshot that holds it, else a pack of it its log keeps still (`theirs[…].large`, every pack's places, as its
     own are). Only what came before the device's first pack of a space is in others' logs alone: that pack builds on
     what it took of theirs (0757), each after it on its own last, so what it takes in after is in its own too.
   - **8e.** A device that let go keeps none of the blocks a carrier proves it holds (runs of up to 4,096 blocks, each
     by a challenge; how far, `lent`): of its own logs, and of others' it has taken in (`lendLogs`), as their last two
     snapshots would otherwise keep every large file twice over here. The carriers alone keep them then, a personal
     backup holding no logs since 0757 step 4: the audits below ask after them.
     Kept again, it fetches them back. *Departs from 0073 Decided 11* for such a device: it keeps not even the last two
     snapshots, which the carriers keep. Three more challenges kept for each run as it is cleared, and two asked each
     round (`auditLent`): a log a carrier answers for wrongly, or none does, has its blocks fetched back, and is lent
     again only to a carrier that proves them.
   - **8f.** *Built.* **Followed as their logs roll.** As another reader's log takes a snapshot, the versions this
     device let go of that were in that log, or in one that keeps their place no more, are moved to where the snapshot
     holds them (`repoint`), their challenges worked out afresh over its blocks as sealed, here as it was just read:
     before the packs between its two snapshots are cleared, here and by the carriers. A device of full history proves
     the blocks of the logs it reads and writes, as of those it carries. Tried end to end: a version Ada made before
     Bo read her space, let go of on his device, followed into her next snapshot, and read back
     (`past-versions-network.test.ts`).

## Not decided

- **The default.** *Settled by the owner, 2026-12-14*: full history on every device (*The setting*).
- **How many whole copies.** The owner's to keep (*Whole copies*). *Settled by the owner, 2026-12-14*: said in the
  owner's Health alone, which warns at one and fails at none (*Whole copies* 9).
- **A computer as a whole copy, and the last one kept by the policy.** Set aside by the owner for now: a choice of each
  device's in the policy, signed by its person, would name computers that keep everything, and let the policy refuse
  to take out the last whole copy while devices rely on it.
- **How long a fetched version is kept.** *Settled by the owner, 2026-12-14*: as a cache, 30 days after it was last
  opened (*The setting*).
- **The online copy as a whole copy.** A git server cannot confirm a version or answer a challenge, and whether
  libgit2 can fetch one blob by id from it was not tried. Recommended: not a whole copy. Whole copies are Kuraa devices
  (servers and computers). *Settled as recommended: whole copies are Kuraa devices only (policy.ts wholeCopy).*
- **Marking the repository as git's own partial clone**, so the git program's housekeeping and serving work on a
  device that let go. Needs es-git to tell libgit2 of the extension, and new builds. Recommended: only if such a device
  must run the git program's housekeeping or serve `/git` ([0248](0248-libgit2-the-core-git-beside-it-on-servers.md));
  whole copies, which keep everything, are where `/git` is served. *Known limit.*
- **A fetch from a carrier in a sealed workspace.** A carrier cannot read, so it cannot find a version by id.
  *Settled by step 8*: each pack's envelope says where its large files are whole, and a device fetches those blocks.
- **Current files fetched when opened too.** Not now (*What is decided*). To look at again if devices run short with
  past versions let go of.

## Later

- **Clearing the fetched versions kept**, an option to let them go at once, and how long they are kept as a setting
  (the owner: *"we can later add an option to clear these caches"*). *Done in
  [0769](0769-packs-that-leave-past-versions-out.md)* (letting them go at once; how long, still 30 days).

- **With 0073's steps 6 and 8**, before this merges (the owner: *"We won't merge any of this … until that is fully
  in"*; this branch is taken onto them and looked at again):
  - *The workspace's own history sealed* ([0757](0757-the-workspaces-own-history-sealed.md), its step 1): its
    branches the everyone-space, whose id is made from the workspace's; `whereIs` takes `''` as it (built, with main
    merged in). Its first packs that build on another log's snapshot replace step 8's *a log's first pack left to
    another*: a device that let versions go writes no snapshot, so it writes no first pack of a space until it has
    taken another reader's log of it to build on (built).
  - *Places in others' logs*: *Done in 8d and 8f*: listed where another's log holds them, and followed into its
    next snapshot as it rolls.
  - *The let-go device's own log*, which grows without snapshots: carriers keep all of it from its older snapshot on.
    *Done in [0769](0769-packs-that-leave-past-versions-out.md)*: its snapshots leave out what is held for good.
  - *Personal backups without the logs* (0757 step 4): *Done at the merge*: a let-go device's own blocks it
    cleared (8e) are kept by the carriers alone, which the audits ask after; an envelope carries 0757's `data`
    beside `large`, and `pack()` its `shelves` beside this record's rules for a device that let go.

- **Packs that leave let-go versions out**, for an asker that lets them go too: the pack names each it leaves out and
  where a whole copy has it, and the asker lists them as its own let-go versions without having had them. *Done in
  [0769](0769-packs-that-leave-past-versions-out.md)*.

- **Fetching ahead**: past versions likely to be opened (a document's history being read back) fetched before they are
  asked for.
