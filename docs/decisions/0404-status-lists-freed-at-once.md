---
status: done
area: sync
---
# 0404 · libgit2's status lists freed at once

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1104](1104-small-open-items-the-host.md).
<!-- /made -->

Interprets [0281](0281-libgit2-carried-by-the-app-and-the-server.md)'s carried es-git: an addition to es-git.patch,
and the host using it.

**Status: built.** Needs a new release of the builds, `es-git-326e273-kuraa.3`, published and pinned before a release
of Kuraa carries it.

## What was wrong

The desktop app's host grew by about 35 MB an hour, idle or not, and was seen at 3.7 GB after a day (2026-12-04, with
the Mac swapping). The JavaScript heaps stayed small (the main thread's about 70 MB, the libgit2 threads' under 10 MB);
the growth was native memory, held, not leaked (`leaks` found almost none unreachable). Started with macOS's
allocation logging (`MallocStackLogging=lite`), the host showed where: libgit2's string pools, 16 KB pages from
`git_status_list_new`, two diffs per status list, every list made by es-git's `Repository.statuses()` in the host's
libgit2 thread (`files({ others: true })` and `status()` in `repositoryLibgit.ts`), about a thousand an hour across
the workspaces: from 2 MB to 37 MB of them in 80 minutes, and none freed.

A list is es-git's `Statuses`, which keeps libgit2's list until it, and every entry and iterator taken from it, have
been collected. In the host they never were: no `Statuses` was left in the threads' heaps, yet a full garbage
collection of every thread freed none of the pools. Outside the host, with the same es-git, whether a collection
frees them depended on the shape of the calling code (one branch never taken, `else st.len()`, was enough), so the
cause is in how es-git's objects reach libgit2's through napi-rs, not in what the host does with them. Not chased
further: what the host needs is a list it reads once.

## What changed

- **es-git: `Repository.statusList(options)`** (es-git.patch), the same gathering as `statuses` returning each file's
  path and status as plain values, libgit2's list freed before it returns. 2,000 lists of a workspace: 4,003 pool
  pages held by `statuses`, 3 by `statusList`, with no collection asked.
- **The host lists with it** (`statusList` in `repositoryLibgit.ts`), and with `statuses` where the es-git loaded has
  none: a checkout keeps the build it has until its install fetches the new pin, and an iOS build carries its own.
- **A new release of the builds**, `es-git-326e273-kuraa.3`: the patch changed, so `kuraa.2` is no longer this
  checkout's (pinned.mjs says so), and CI builds es-git in its place until the new one is pinned.

## What it costs

- The fallback to `statuses` is to go once every build carries `statusList` (a release pinned with `kuraa.3`, and
  iOS's frameworks built again).
- Until `kuraa.3` is published and pinned, an install here fetches no libgit2 (use-pin.mjs refuses a pin of another
  patch), and a release cannot be made: the "Dependency: libgit2" workflow is run from a pushed branch, then
  `release.mjs --pin` (0281).

## Left

- Why the host asks for status about every few seconds while nothing is edited: measured, it may be asked less.
  *Done in [1104](1104-small-open-items-the-host.md): Sites listed the files for the page's banners.*
- es-git's `Repository.odb()` keeps 24 bytes a call, never freed: done in [0421](0421-one-object-database-per-repository.md),
  the host asking once per repository opened. *Done in [0421](0421-one-object-database-per-repository.md).*
