---
status: done
area: sync
changes: [0446]
---
# 0864 · Repositories let go of are collected

> Measured on the owner's Mac (2026-12-16/17, 0.32.4): the desktop host's malloc grew some 50 MB an hour, steadily
> (207 → 243 MB in 40 minutes; 135 → 159 MB in 30 minutes after a restart). Its footprint was 670 MB within two hours,
> where 0.23.2 sat at 324 MB after six and a half (0404, 0421).

**Status: built.** With malloc stack logging, nearly all the growth was commits libgit2 read for a revwalk
(`Revwalk.next` → `git_commit_list_parse` → `git_odb_read`): +13 MB, 31,000 blocks in 30 minutes, though the
workspaces open held some 5,000 commits in all. So the same commits were kept many times over: by repositories already
let go of.

The host lets go of a repository it opened often: after `reopenAfter` calls (0446), when a core setting changes, when
memory is short (`letGo`, which the log showed hundreds of times a day), on closing. But es-git frees a repository, and
every wrapper made from it (each walk, with the commits it read; the object cache; the index; its open files), only
when the repository is garbage collected, and has no call that frees one. V8 sees the small wrappers alone, not the
native memory behind them, so a thread whose heap stays small (the git workers) seldom collects in full, and the
repositories let go of piled up. One full collection in each of the host's threads, through the inspector, brought
malloc from 159 MB to 101 MB.

So letting go of memory when it is short gave back nothing until a collection happened to come.

## What changes

- Whenever the host lets go of a repository it opened (`dropOpened` in repositoryLibgit.ts: reopened after its calls,
  a core setting changed, `letGo`, `close`), it asks for a full garbage collection of that thread a little later
  (`collectSoon`, collect.ts): two seconds after, once for all that is let go of meanwhile, and no sooner than 30
  seconds after the last. A full collection takes some tens of milliseconds of the thread.
- `gc()` is made as heldFiles.ts made it for Windows (0289), V8's flag set at run time and the function taken from a
  fresh context; now shared by both (collect.ts). It works in a worker thread too. On Bare (phones) there is none,
  and nothing changes there.

## Not decided

- Whether es-git should tell V8 what each repository holds (napi's external memory), so V8 collects them by itself,
  or free a walk at once (as 0404 did for status lists): either is a new libgit2 build (0281), and either would make
  this collection unneeded.
- The same on phones: Bare has no `gc()` to call. *Known limit.*
