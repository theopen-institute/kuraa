---
status: done
area: sync
---
# 0724 · Thin packs: a changed file sent as its change

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0756](0756-past-versions-of-large-files-fetched-when-opened.md) and [1151](1151-a-change-undone-in-a-folder.md).
<!-- /made -->

Interprets [0227](0227-libgit2-in-the-host.md)'s packs between devices and
[0281](0281-libgit2-carried-by-the-app-and-the-server.md)'s carried es-git: an addition to es-git.patch, and the host
using it. Step 3 of [0073](0073-encrypted-spaces.md) asked for it.

**Status: built**, its builds released as `es-git-326e273-kuraa.4` and pinned (2026-12-13). Mended the same day (*A change
undone*, below), its builds released as `es-git-326e273-kuraa.5` and pinned.

## What was wrong

0073's spike measured Kuraa's packs at about 33 times git's thin ones for this repository's prose: a median of 133 KB a
commit against git's 2.7 KB. libgit2's pack builder makes no thin packs. Where the receiver has the commits a pack
builds on, it still sends each changed file whole, and each tree on its path, because it takes no delta base from
outside the pack. Every device fetching by packs (`kuraa-pack`, 0227) paid this, and so would sealed packs, which
carriers keep for good.

## What changed

- **es-git: `Repository.writeThinPack(want, have, path)`** (es-git.patch, `src/thinpack.rs`).
  - It walks the commits `want` reaches less those `have` reaches. Each tree is compared with its first parent's tree
    at the same path, so an entry the parent holds unchanged is not sent.
  - Each changed object is sent as a delta (REF_DELTA) on the parent's object at the same path, if the delta is at
    most half its size. Otherwise it is sent whole.
  - The deltas come from libgit2's own delta encoder (`delta.c`), which its pack builder uses too, linked in the same
    library. The pack itself (version 2, zlib, SHA-1 trailer) is written by Kuraa.
  - A base is always in the pack or reachable from a `have`: it is a parent of a commit in the walk. The `have`s are
    the commits the serving device already counts only where the asking device may read (0227). So a delta names only
    what the asker has or is sent.
- **The host writes thin packs** (`writePack` in `repositoryLibgit.ts`) wherever the asker has commits. Where the
  es-git loaded has no `writeThinPack`, it writes the whole pack, as before. A checkout keeps the build it has until
  its install fetches the new pin, and an iOS build carries its own.
- **Nothing changes on the receiving side.** libgit2's pack writer indexes a pack against the object database, so it
  completes a thin pack from the objects the device already has, as `git index-pack --fix-thin` does. Devices on an
  older Kuraa take thin packs too. The test repository that uses the git program (`programRepository.ts`) asks for
  `--thin` and `--fix-thin`, as git's own fetch does.
- **A new release of the builds**, `es-git-326e273-kuraa.4`. The patch changed, so `kuraa.3` is no longer this
  checkout's. Published by the "Dependency: libgit2" workflow from a branch of its own, every platform built and tried,
  and pinned (`release.mjs --pin`).

## Measured

`packages/host/spike/sealed/thin-sizes.ts`, over the same commits of this repository's prose as 0073's spike: Kuraa's
packs a median of 2,663 bytes a commit, git's thin packs 2,671 bytes (0.99 times).

`packs.test.ts`, between every pair of the two gits: a file of 6,000 words with two words changed is sent within 4,000
bytes. Without thin packs it was 29.7 KB.

## A change undone (mended 2026-12-13)

Found by 0073's step 3a test. A file made and taken away again before the other device asked: the tree went back to
one that device had, through a parent of its own. The walk sent that tree again, as a delta of the tree with the file,
which it sent as a delta of the very tree the device had. libgit2's indexer takes an object in the pack before the
device's own, so resolving either waited on the other, and its `commit` held a lock for good: the host's git thread
stopped, and every git call behind it (a pack taken, a ref read) with it. Nothing failed and nothing was said.

- **What the receiver has is not sent again.** `thinpack.rs` marks each version a parent of the receiver's has at a
  place (a parent not in the pack: the walk gives parents first) and leaves those out. A delta on one takes it from
  the receiver's objects. Every base left in the pack is then one before it, so no chain ends where it starts.
- `packs.test.ts`, between every pair of the two gits: a file made and taken away again is fetched, and the tree is
  whole. With `kuraa.4` it waits for good.
- **A new release of the builds**, `es-git-326e273-kuraa.5`, published as `kuraa.4` was (every platform built and tried)
  and pinned before it was merged: no install fetches a libgit2 for a patch no release pins. No Kuraa release carried
  `kuraa.4`.

## What it costs

- The fallback to the whole pack is to go once every build carries `writeThinPack` (a release pinned with `kuraa.4`,
  and iOS's frameworks built again).
- A pack of 100 objects or more is kept as it came, and libgit2 appends to it the bases it lacked,
  as git's `index-pack --fix-thin` does: on disk, as git keeps a fetch.

## Later

- Deltas against the same path in the first parent only. A file renamed or moved, or changed differently in a merge's
  other parent, is sent whole. git looks for bases more widely. For this repository's prose the packs are already
  git's size; workspaces that move files often may gain from it.
