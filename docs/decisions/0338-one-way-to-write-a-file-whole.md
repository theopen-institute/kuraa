---
status: done
area: components
---
# 0338 · One way to write a file whole

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0816](0816-files-written-whole-everywhere.md).
<!-- /made -->

> Follows the second review of the core (3 December 2026, kept outside the repository): its section 5 note on
> write-file-atomic ("use that one helper everywhere, with a `mode` option … then `writePrivate` moves onto it too,
> and write-file-atomic can go"), and [0249](0249-what-the-audit-leaves-open.md)'s `JsonStore`. Interprets [0037](0037-host-safety.md) (links are not followed) and
> [0136](0136-what-a-review-of-the-whole-application-found.md)'s settings written whole, for every file the host keeps.

**Status: built.** The owner: *"merge and carry forward"*.

## Why

The host wrote files whole in a dozen ways: each a temporary file beside the file and a rename, some flushed to the disk
first and some not, with temporary names of each one's own (`.tmp`, `.<pid>.tmp`, `.kuraa-saving`), and private files
through write-file-atomic. Those names are not the one the watcher and the leftover sweep pass over (`.kuraa-tmp-`),
so a write in a workspace could be seen as an outside edit, and one cut off left a file behind for good;
write-file-atomic follows a link to write where it points, against 0037. The host already had the one that does it
right, `writeAtomic` (files.ts): the review's advice was to use it everywhere.

## What is built

- **`writeAtomic` takes a `mode`** (0600: readable by its owner alone, from the moment the file is made), besides
  keeping the mode the file had or the one a commit gives.
- **Every hand-made write in the host goes through it**: the hub's list of workspaces, the settings, your store's file
  (twice), the runs' cache, a feature's stored values, the text read of shown files, a format service's file in the
  workspace, a tool's record, the drawings kept (the picture, what it is, and the languages: two of these had been
  written in place).
- **`writePrivate` too** (keys, the seal key, the server's and relay's keys and hints: some 45 callers), keeping what
  write-file-atomic gave it: one file's writes from this process in the order they were made.
- **write-file-atomic gone** from the host's dependencies.
- **`JsonStore`** (json-store.ts; 0249's "a queue per file, each change taking the latest value and writing it
  whole"), on this helper: the invite links a device made and the sources a workspace's text may be sent to (voices)
  were each read, changed and written back with nothing keeping two changes in turn, so one of two made at once was
  lost; both are kept in one now. The settings' saves go in turn too, so the file and what applies say the same.

## Left

The server's self-update (its launcher and service files, written synchronously as it installs), the phone's list of
folders (`host-bare`, synchronous at start) and the desktop app's shell (`apps/tauri` address file) write files of their
own outside the host: none in a workspace, each already a temporary file and a rename; they keep their own. Stores that
already keep their changes in turn by a queue of their own (the names seen, the hub's list, your store, seats) keep it. *Decided against: each is already a temporary file and a rename; they keep their own.*
