---
status: done
area: sync
changes: [0266]
---
# 0739 · libgit2 on a few workers, each folder on one

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1099](1099-a-start-held-up-by-its-own-queues.md).
<!-- /made -->

> Changes [0266](0266-libgit2-on-threads-of-its-own.md), whose every call went to one worker (and the few long ones to a
> second).

**Status: built.**

## Why

Measured on the iPhone (2026-12-13), opening five workspaces at once: a git call made directly took at most 20 ms,
the same call through the worker waited up to a second. Each workspace lists its untracked files as it opens, which
runs 200–700 ms in a large one; on one worker, every other workspace's calls of a few milliseconds (a setting, the
branch's tip, where its git folder is) waited behind it, some 9–15 s of waiting in all in the start's second second, a
second in every workspace's opening. Taking one kind of slow call off the start only moved the wait to the next.

## Decided

- **Every call is shared out among a few workers**: one fewer than the processors there are, at most three, at least
  one (`KURAA_GIT_THREADS` sets it). Each folder's repositories go to one of them always (the one with fewest folders as
  it is first opened), so its calls stay in order, and what a worker makes with a repository (a quarantine, one for
  merging) stays on that worker. A repository passed to another folder's call is opened there too.
- The long calls keep their own worker, as before.
- The first worker is started as the host starts (0358), the others as they are first given a folder.

## Measured

On the iPhone, five workspaces opening: each opened in 1.7–2.0 s, from 2.4 s; the page's first requests came in about
as fast or faster; memory in the first ten seconds as before, within what varies from run to run (a peak of 268 and 293
MB against 267).

## Later

- What remains of a workspace's opening is mostly starting to sync (1.0–1.6 s), little of it git. *Known limit.*
