---
status: done
area: sync
changes: [0868, 0256]
---
# 0956 · The sealed repository collected by what is kept, and copies of the history taken in once

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1043](1043-a-sealed-commit-here-without-its-trees.md) and [1089](1089-only-what-is-checked-is-deleted.md).
<!-- /made -->

> Changes [0868](0868-sealed-packs-on-refs-of-their-own.md) (item 7: what clears a chain's old line; *Taking a sealed
> ref*: what another chain reaches through its parents; item 5: what a fetch serves) and
> [0256](0256-housekeeping-without-git.md) (Kuraa's own housekeeping: loose objects a pack holds too, and
> packs that hold the same objects again).

**Status: done (2026-12-20).** From the owner's report *"Histories getting large"*: Settings › Disk use showed App
Testing's history at 576 MB for a 48 MB folder.

## What was measured

On a copy of the owner's App Testing (`shared-workspace-75cf37.git`), 2026-12-20:

- **The sealed repository, 274 MB**, all of it loose (2,523 objects, no pack): git's housekeeping (`gc --auto`, at 6,700
  loose objects) had never come, and 235 MB of it was what the refs reach. Each of the six chains of the workspace's
  history reached 229 to 235 MB of it, nine whole packs of several devices under each tip: a chain's commits name other
  chains' commits as parents (0868, item 3), and those name others', back to old whole packs. A whole pack was to let
  its chain's old line go "once nothing reaches the old chain" (item 7), but something always did, most of all a chain
  whose device stopped writing, which never comes to a next whole pack. Each chain's own line, from its tip back by
  first parents to its latest whole pack, with the previous whole pack, came to 96 MB.
- **`pack-logs/`, 140 MB**: the trial's pack logs, which go at 0868's step 7 (not here).
- **The workspace's own history, 162 MB**: 1,610 loose objects (64 MB), 1,336 of them in a pack too; and 16 packs of
  97 MB holding 54,810 entries for 7,925 objects, as five of them were the whole history again (another device's whole
  sealed pack, taken in kept as it came, as a fetched pack is: quarantine.ts keeps any of 100 objects or more as a pack).
  Neither git's housekeeping nor Kuraa's (0256) gathers packs before there are 50.

## Decision

1. **The sealed repository is collected by Kuraa, by what is kept**, not by git's reachability. It keeps:
   - each chain's own line: from its ref's tip back by first parents to its latest whole pack, inclusive;
   - each previous whole pack on `refs/sealed-before/…`, that commit alone (as item 7 has it);
   - of the commits of other chains these name as parents (item 3), each **whose chain no ref here holds** (let go of,
     or never taken: until this chain's next whole pack it alone keeps what that one left, as item 7 says), or **holds
     behind it** (by the number its device signed: it is that chain's next, to be taken), with its own line back to
     its whole pack, and so on through what those name;
   - and each commit's trees and blobs, the `large/…` copies of binary files (item 6) among them: a whole pack names
     every copy its history still reaches, so a copy no kept commit names is no one's, and goes, and
     `sealed-copies.json` forgets it (a pack that leaves the file out again seals it again).

   A commit of a chain held here that the chain's line has passed (made whole since) is not kept, whoever names it:
   that chain's whole pack holds what it left. So a chain whose device stopped writing keeps its own line and nothing of
   anyone else's older than their whole packs. Everything else goes: packs holding anything not kept are written again
   without it, kept loose objects packed, loose ones not kept taken away once an hour old (a fetch writes each object as
   it comes, before a ref names it). Sealed objects are sealed, so the pack is written stored: no delta and no deflate
   find anything in them, and looking for them took 8 s of 9 (`keepOnly`, a repository's own, housekeeping.ts).
2. **When.** Soon after this device writes a whole pack, and after it takes another's chain made whole since what it
   held (the old line let go of); once loose objects come to about 2,000 (as git's `gc --auto` packs them, which it no
   longer does here: its repack fails at the first parent taken away); and once, two minutes after the sealed repository
   is first opened, where the last collection was more than a day ago or never (`sealed-collected.json`). No sooner than
   ten minutes after the last. In the order of the chains' writing and reading, so nothing it takes away is written or
   read meanwhile but by a fetch, whose objects are young. Letting go of a chain no longer read (0868, step 3) is not
   built; when it is, it asks for a collection too.
3. **What a device serves is what it keeps.** A fetch of sealed refs (item 5) brings the kept commits the asking device
   does not hold, not every commit the refs reach: each have counts as its line (from it back to its whole pack),
   nothing more, as what it reaches through other chains' commits may have been collected there. A commit's parents
   are followed as far as they are here, by Kuraa's walks, not git's, which stop at a parent taken away, failing: in
   serving, in fetching, in taking (a chain is forward where what is held is on its line), in reading (another chain's
   commit named is read already where its device's number is no later than what was read of it; one not here, or not
   whole here, is passed over, as its own chain brings what it left). Taking a chain checks its own line as before;
   another chain's commit in its ancestry is checked where it is here whole, and passed over where it is not.
4. **The workspace's own history**, now and then (each hour at most, as housekeeping runs): loose objects a pack holds
   too are taken away (as git's `prune-packed`), whether or not a git program is beside libgit2 and whether or not past
   versions were let go of (0756): only what a pack's index lists is taken. Where more than half the packs' entries are
   held again by another pack (1,000 at least), all packs are gathered into one, the largest too. And a pack taken in
   that brings fewer than 100 objects this device lacks (another device's whole sealed pack, the history entire) keeps
   those few as objects of their own, not the pack: the source of the five copies. A multi-pack index (git's
   maintenance writes one) is taken away with any pack housekeeping takes away, as git's reads fail on one naming a pack
   that is gone; git makes it again as it needs.
5. **Disk use** (diskUse.ts) counts the files as they are: nothing to change.

## What devices exchange

The messages do not change, nor the protocol: a fetch asks with its tips and is given commits, trees and the blobs it
asks for, as before. What changes is what is given (item 3), and that a device takes a chain whose other chains'
commits it cannot all have. A device of a release before this one, fetching from one that collected, may be given a
chain whose commits name a commit neither holds; its git walk stops there, and that chain is not taken until it is
updated (or the chain is made whole again). All the owner's devices update together; no PROTOCOL raised.

## What it costs

- A chain's thin pack builds on what the commits it names left (item 3). Where such a commit was collected, a device
  new to the space has what it left from that chain's own later whole pack, which holds its device's whole history.
  Not what that device took away since (a branch deleted or forced back): a new device reads this chain's packs after
  that one only once this chain is made whole again. The devices that hold the history already are not touched.
- The first collection of a large sealed repository writes its whole kept content again (App Testing's: 91 MB, 2 s);
  each after a whole pack writes again the pack that held the old line.

## Measured after

On copies of the same repositories:

- **Sealed repository: 274 MB → 96 MB**, one pack of 864 objects (93 commits kept), in 1.9 s; collected again, 0.24 s
  and nothing taken. Every object of the first-parent lines and `sealed-before` checked present by git.
- **Workspace history: 162 MB → 81 MB**: 1,336 loose objects a pack held too taken away (12 MB, 0.2 s), and 16 packs
  with 46,885 entries held again gathered into one of 8,199 objects (67 MB, the large files loose before among them),
  in 5 s; `git fsck` clean, with and without the git program beside libgit2.
- The rest of App Testing's 576 MB is `pack-logs/` (140 MB), which goes at 0868's step 7.

## Steps

1. Collection by what is kept, when, and Kuraa's walks of the sealed repository (items 1 to 3). **Built**, with a test
   of three devices' chains crossing parents, two made whole twice and one gone quiet, carried by a server: collected,
   each line kept whole and nothing else, then taken from the server by a new device and read, and by an old one that
   was never collected; and one of a chain let go of, kept as a kept chain names it.
2. The workspace's own history (item 4). **Built**, with housekeeping's tests of both.
