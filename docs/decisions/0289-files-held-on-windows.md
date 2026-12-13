---
status: done
area: sync
---
# 0289 · Files held on Windows

Interprets [0227](0227-libgit2-in-the-host.md)'s quarantine for packs (taken in, checked, then kept or taken away), and
the tests of [0281](0281-libgit2-carried-by-the-app-and-the-server.md)'s libgit2, on Windows.

**Status: built**, found by the libgit2 workflow's Windows tries before 0.22.0.

## What was wrong

On Windows a file open anywhere cannot be renamed or deleted, nor the folder holding it; Linux and macOS take it away
from under the handle. Two hold a repository's files a while after Kuraa is done with it:

- **libgit2's repositories** (es-git) close their files only once garbage collected: es-git has no call that frees one.
- **The git program's long-lived processes** (cat-file), stopped but not yet gone.

So a pack's quarantine (`incoming-…` beside the objects) could not be taken away once checked, nor a large pack moved
out of it into the workspace's objects: a pack taken in on Windows failed, and the folder was left. The tests'
temporary folders could not be removed either (EPERM, EBUSY).

## What changed

- **`heldFiles.ts`**: on Windows, what is refused for a file still held (EBUSY, EPERM, EACCES, ENOTEMPTY) is tried
  again, up to twelve times over about three seconds, garbage collected between so that libgit2's repositories no
  longer referred to close their files. Elsewhere it is tried once, as before.
- **The quarantine closes its repository before it moves a large pack**, and its moves and its removal are tried
  again so. A removal that still fails is left, not a failure of the pack: its objects are kept already.
- **Incoming folders an hour old or more are swept** when a quarantine is made: one left by a removal that failed, or
  by a host stopped part way.
- **The tests close their repositories and remove their folders the same way.**

## What it costs

- On Windows, a pack's keeping can wait up to a few seconds for a file to be let go of; a forced collection now and
  then. Nothing elsewhere.
