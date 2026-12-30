---
status: done
area: apps
changes: [0739, 0741, 1096]
---
# 1099 · What a start waits for behind something else: git's threads, and the page's six connections

> Changes [0739](0739-libgit2-on-a-few-workers.md), whose threads were started as they were first needed, and
> [0741](0741-the-workspace-shown-opened-first.md), whose early answers were asked for behind the late ones.

**Status: asked for by the owner (2026-12-29), after [1096](1096-no-picture-of-the-last-screen.md). Built, and measured on
a Mac. Not yet on an iPhone.**

## Where it stood

1096 left two waits, from the owner's iPhone's log: half a second from the page served to the hub serving, and another
from there until the files were shown, though [0741](0741-the-workspace-shown-opened-first.md) has the file list
answered before the workspace is open.

- **Git's threads were started one after another.** The first started early (as the host's code is read), the second
  and third only as a second and third folder was asked about, each waited for as it started.
- **The file list waited for a connection.** A browser opens six to one address. As the page starts it asks more than
  six things that wait for the workspace to open, and they held all six; the file list, which could be answered, was
  not even sent.

## What is decided

1. **All of git's threads are started early**, together, where there is a git worker to start (the iPhone's host).
   *Built* (`libgitEarly.ts`).
2. **While a workspace is opening, the page sends at most two of the questions that wait for it**, and the rest once
   one of those is answered; what is answered early goes at once. *Built* (`openingLane.ts`). For every device, as the
   six connections are every browser's.

## What it gave

On a Mac, with the iPhone's host in the same runtime: from the page served to the hub serving, 66 ms from 232. With the
host held to slow cores, the files are shown before the workspace has opened, where they had come after it.
