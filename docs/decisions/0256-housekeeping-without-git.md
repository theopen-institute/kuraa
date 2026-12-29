---
status: done
area: sync
---
# 0256 · Housekeeping without the git program

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0756](0756-past-versions-of-large-files-fetched-when-opened.md), [0956](0956-the-sealed-repository-collected-by-what-is-kept.md) and [1087](1087-settings-written-as-something-changes.md).
<!-- /made -->

[0248](0248-libgit2-the-core-git-beside-it-on-servers.md)'s *What it takes*, item 2: a repository kept in order
where there is no git program to do it, a phone's (and a computer's without git). Where there is one, git's own
housekeeping does it (`gc --auto`), as 0248 says.

## Why it is needed

libgit2 writes every object it makes loose, one file each: each commit's blobs, trees and the commit. Small
fetches between devices are kept loose too (0227). Nothing in libgit2 gathers them, so a phone's repository
would only ever grow in files: slower to read, larger on disk, and slow to copy or back up.

## Only the half that cannot lose anything

`housekeeping.ts` does what git's `repack -d` and `prune-packed` do, and nothing of `prune`:

- **loose objects packed** once there are more than `gc.auto` (git's 6700, counted as git counts them: those in
  one of the 256 folders, times 256);
- **packs gathered into one** once there are more than `gc.autoPackLimit` (git's 50): all but the largest,
  and never one with a `.keep` (or `.promisor`) beside it;
- **an object nothing reaches is kept.** Taking those away is where a mistake loses work (a commit being made
  while it looks, a ref another process is writing), and git's grace periods are years of care. Left to a computer
  with git, or for later.

The new pack is built by libgit2's pack builder (deltas as git finds them) and taken in as a fetched pack is: its
indexer reads every object in it, works out each one's id from what it holds, and writes the index only once all
are sound. So an id in that index is an object the pack holds, whole. Only those are taken away: a loose object's
file, or a gathered pack every one of whose objects the new one holds. The new pack is written to the disk itself
(fsync) first, and a pack's index is taken away before the pack, so no reader finds an index without its pack. An
object the builder cannot read (a file cut short) is left where it is. A pack in use that the system will not let
go of (Windows) is left, and gathered again later. After packs go, the repository is opened again: libgit2 keeps
the packs it found open.

## When

As git does it: after a fetch that brought something (peers/packs.ts, already), and now every fifty commits
the host makes (committer.ts). Git's own `commit` looks each time; looking costs a directory listing, and with the
program a `git gc --auto`, so every fifty. The setting `gc.auto` 0, or `gc.autoPackLimit` 0, turns either off, as
in git.

## Not yet

- **The pack is made whole in memory**, as packs served to devices are (0227); streamed with them.
  *Done in [0804](0804-git-audited.md): written straight into the pack folder.*
- **It runs in the host's process and holds it** while it packs: a phone's first gathering of thousands of
  objects takes a second or two. In a worker, once that is measured to matter. *Done in [0266](0266-libgit2-on-threads-of-its-own.md).*
- **What nothing reaches** stays, packed with the rest (a merge's trees made on the way, a fetch's objects
  refused). How much that is on a phone in use is not measured yet; that measure decides whether a prune of its
  own is worth its risk. *Decided against: measured in 0285, too little builds up to be worth the risk.*
