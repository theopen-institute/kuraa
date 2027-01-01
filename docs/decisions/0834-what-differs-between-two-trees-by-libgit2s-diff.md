---
status: done
area: sync
---
# 0834 · What differs between two trees, by libgit2's diff

**Status: built**, released with the libgit2 builds `es-git-326e273-kuraa.8` and pinned; the host's own reading is gone.

## Why

What differs between two trees (`Repository.changes`, and `changesOf` for each commit) is what every merge starts from
(0222: which paths each side changed), and what the history, the summaries of commits and renames read. The host read
it itself: each tree read through libgit2 and parsed in JavaScript, folder by folder, as far as the two trees differ.
libgit2 has a diff of two trees of its own (`git_diff_tree_to_tree`) that reads them in its own code, depends on
nothing but the trees (case is told apart there whatever `core.ignorecase` says, unlike its index: 0290), and was used
already, for renames alone.

## What it is

- **es-git's `Repository.diffTreeEntries(oldTree, newTree)`**, Kuraa's addition (es-git.patch): the trees by their ids,
  libgit2's diff of them (type changes as one change, as diff-tree says them; no renames, no binary check, no file's
  contents read), and each path that differs with what it was and is, as plain values. No object of es-git's is made
  and the diff is freed before it returns (0404, and the finalizer's chain: no wrapper kept with the repository).
- **Each side's mode as its tree stores it**, read from the tree entry (`filemode_raw`), not from the diff's file:
  git2's `DiffFile.mode` knows only git's usual modes and panics at any other (`100600`, as an old history may hold),
  which would stop the host.
- **Each folder found once in a call.** libgit2 caches no tree over 4 KiB (its default), so a path looked up from the
  top read and parsed every large folder over it again: the first build, looking each path up so, took 600 ms for a
  whole tree of 4,000 files that the host's own reading took 20 ms for.
- **The host asks it** (`repositoryLibgit.ts`, `treeChanges`) where the libgit2 it loaded has it, and reads the trees
  itself where not (a libgit2 pinned before this: `TRANSITION(0834, until 0.34)`).

## Measured

On Kuraa's own repository (4,052 files at HEAD), the same lists from both every time, warm:

| | the host's reading | libgit2's diff |
| --- | --- | --- |
| a whole tree, three times (11,549 paths) | 20 ms | 16 ms |
| far apart, three times (5,948 paths) | 31 ms | 18 ms |
| each of 400 commits against its parent | 564 ms | 527 ms |

Faster by 1.1 to 1.8 times, not more: a commit's few changes cost both mostly the reading of its large trees, each
inflated from its pack again, as neither is cached.

## What changes

One thing, and only for a mode written with a zero before it (`0100644`, which objectCheck lets through from old
histories): libgit2 gives the number it is (`100644`), as diff-tree does; the host's reading kept the text as written.
A merge that takes such an entry from a side writes it so: two devices, one on each, would make different trees for
it. No history Kuraa has made holds one (git never writes one).

## Steps

1. es-git's `diffTreeEntries`, its test (diff.spec.ts), the host's use of it and its test against diff-tree and the
   host's own reading (repository-libgit.test.ts). *Built*, with a build of its own.
2. A release of the libgit2 builds with it (the "Dependency: libgit2" workflow), pinned (`release.mjs --pin`): with
   0832's libgit2.patch, which awaited one too. *Done*: `es-git-326e273-kuraa.8`, pinned.
3. At 0.34, the host's own reading taken away (`node scripts/transitions.mjs --due`). *Done.*

## Not decided

- Whether the zero before a mode (*What changes*) is worth `MERGE_VERSION` 11, so that devices on each side of it do
  not make each other's merges again; or left, as no history Kuraa made can hold one.
  *Dropped: the merge version has been raised since ([0851](0851-what-a-busy-device-typed-comes-in-once.md), [0892](0892-merge-version-12-fewer-conflicts-kept.md)).*

## Later

- libgit2's cache of trees (`GIT_OPT_SET_CACHE_OBJECT_LIMIT`, 4 KiB for trees by default) raised, so that a large
  folder is not inflated again at each read: what both ways of reading spent most of their time on. es-git does not
  offer it yet.
  *Measured in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md): 0.29 s in place of 1.13 for 400 commits of 11,122 files, for about 60 MB. Waits for a build of libgit2.*
