---
status: in progress
area: sync
changes: [0401, 0108, 0073, 0222, 0227, 0248, 0256, 0724]
---
# 0745 · Past versions of large files fetched when opened

**Status: decided by the owner (2026-12-14); steps 1–4 and 5a built (4 not yet wired in).** Lifts the hold of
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

1. **A whole copy is a server that reads the workspace**: servers keep every version, and the policy already says
   which keys are servers. In a sealed workspace ([0073](0073-encrypted-spaces.md)) no server reads, so a carrier of a
   space is to be its whole copy (step 8); until then a sealed workspace has none.
2. **No whole copy in reach, no letting go.** A device lets go of a space's past versions only when a whole copy has
   just confirmed it holds them (3). Where the workspace has no server, the setting says that past versions are kept
   on this device, and why.
3. **Let go of version by version, each once a whole copy has confirmed it holds that version.** Not because the
   workspace has a server somewhere.
4. **The last whole copy is the owner's to keep.** Taking a server out of a workspace, or switching it off for good,
   is not stopped. Where devices have let versions go, those versions are then wherever another whole copy or a device
   that never let them go has them. *Was: the last whole copy kept by the policy while devices relied on it; set aside
   by the owner for now (*Not decided*).*
5. **Whole copies show that they hold what they say.** Before letting a version go, a device works out a few answers
   to challenges about it (a hash of a random word and the version), and keeps them. Now and then it asks a whole copy
   one of them. A whole copy that answers wrongly, or not at all, is said to the workspace's Health
   ([0744](0744-a-workspaces-health-in-settings-workspace.md)), and the device fetches back what it let go of while it
   can.
6. **When a device finds no whole copy any more** (the workspace has no server), it fetches back what it let go of
   from any device that still has it. Where there is no room, it says so.
7. **Sealed spaces: a snapshot only from a whole history.** A device that let go of versions never writes a snapshot,
   and a log clears its older packs only after a snapshot that is whole (0073, 3c).
8. **A fetch is checked as a pack is** ([0227](0227-libgit2-in-the-host.md), [0071](0071-network-review.md): nothing
   is fetched by a bare id). The asker names a space, a commit and a path. The whole copy gives the version only if
   the asker may read that space, the commit is in the space's history, and the path there is that version.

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

In **Settings › Host**, beside *Disk use* ([0742](0742-disk-use-in-settings-host.md)): *Past versions of large files:
kept on this device / fetched when opened*, with how much it frees. One setting for the device, for all its
workspaces. It is the same on every kind of device, phones included (no phone special cases, 0221), and the same
default everywhere. Where a workspace has no whole copy, the setting says so for that workspace.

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
   - **6b.** *Built*, but for Health. Each workspace's node keeps its past versions as the setting says
     (`PastVersionsKeeping`): ten minutes after it starts, every six hours, and a minute after the setting changes.
     Fetched when opened: two versions let go of asked of the whole copies by their next challenge, then a round. A
     wrong answer, or none from a whole copy that is reached, is said in the log (*not yet to Health*) and everything
     let go of fetched back. Kept: everything let go of fetched back, a batch of about 64 MB at a time, each checked
     against its id; the list's file goes with its last version, and the device is as one that never let go.
     Nothing where no whole copy is reached: *fetched back from any device that still has it* (*Whole copies* 6) is
     not built, as only whole copies serve past versions.
7. **The setting.** *Built.* Settings › Host, above *Disk use*: *Past versions of large files*, kept on this device
   or fetched when opened (`pastVersions` in the hub's settings, kept at once by `PUT /hub/api/past-versions`, nothing
   opened again), and under it each workspace where there is something to say: what was let go of, a workspace with
   no whole copy reached, or what is being fetched back. *Kept on this device* is the default until the default is
   decided (*Not decided*).
8. **Sealed spaces**: carriers as whole copies, a fetch through a snapshot's blocks (*Not decided*), and snapshots only
   from whole histories. Built with 0073's steps. *Snapshots only from whole histories built* (`sealedPacks.ts`): a
   device whose list is there writes no snapshot, its packs building on the last, and leaves a log's first pack to
   another. Not tried by a test: no device lets go in a sealed workspace until a carrier is its whole copy.

## Not decided

- **The default.** Recommended: *fetched when opened* on every device of a workspace that has a whole copy, so a
  workspace stays light without anyone choosing it; whole copies keep everything.
- **How many whole copies.** The owner's to keep (*Whole copies*). Recommended: the owner's Health says when the
  workspace has no server, or one, while past versions are let go of on this device.
- **A computer as a whole copy, and the last one kept by the policy.** Set aside by the owner for now: a choice of each
  device's in the policy, signed by its person, would name computers that keep everything, and let the policy refuse
  to take out the last whole copy while devices rely on it.
- **How long a fetched version is kept.** Recommended: until housekeeping after 30 days without its being opened.
- **The online copy as a whole copy.** A git server cannot confirm a version or answer a challenge, and whether
  libgit2 can fetch one blob by id from it was not tried. Recommended: not a whole copy. Whole copies are Kuraa devices
  (servers and computers).
- **Marking the repository as git's own partial clone**, so the git program's housekeeping and serving work on a
  device that let go. Needs es-git to tell libgit2 of the extension, and new builds. Recommended: only if such a device
  must run the git program's housekeeping or serve `/git` ([0248](0248-libgit2-the-core-git-beside-it-on-servers.md));
  whole copies, which keep everything, are where `/git` is served.
- **A fetch from a carrier in a sealed workspace.** A carrier cannot read, so it cannot find a version by id.
  Recommended: whoever writes a snapshot adds a sealed index of where each large version is (large files kept whole in
  snapshots, not as deltas). A device that let go reads that index, then fetches only those blocks, as 0073 already
  fetches large packs in part.
- **Current files fetched when opened too.** Not now (*What is decided*). To look at again if devices run short with
  past versions let go of.

## Later

- **Packs that leave let-go versions out**, for an asker that lets them go too: the pack names each it leaves out and
  where a whole copy has it, and the asker lists them as its own let-go versions without having had them.

- **Fetching ahead**: past versions likely to be opened (a document's history being read back) fetched before they are
  asked for.
