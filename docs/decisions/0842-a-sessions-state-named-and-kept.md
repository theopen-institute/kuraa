---
status: done
area: run
changes: [0011, 0024, 0320]
---
# 0842 · A session's state named, and kept

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1111](1111-ten-more-open-questions-answered-again.md).
<!-- /made -->

**Status: decided by the owner (2026-12-16).** Asked whether chunks could say which are clean and which need running
again, and whether the state after an expensive chunk (the libraries) could be kept while the chunks below change
often, the owner was given the three steps below and said: *"yes, write the record and build all three steps"*.

## Why

[0024](0024-out-of-date-outputs.md) marks an output out of date when a chunk above it changed, and offers **Rebuild
above**. It asks of a session only which version of each chunk it ran *last*, not in what order nor on what, so:

- a chunk run twice counts as run once: `df <- filter(df, …)` run again filters twice, and nothing says so;
- a chunk run after the ones below it (edit the data, run it again) leaves the session holding something no reading of
  the document makes, and the outputs below say nothing;
- a deleted chunk, and options that change what runs (`eval = FALSE`), change nothing;
- rebuilding always runs on the live session, so the chunks above the first one changed are never run again, but
  what a later chunk did to the session stays in it.

And there is no way back to how the session was after a chunk: to rerun the data with the libraries as they were, R
runs everything from the top, or on top of what it has.

## What is decided

### 1. A chain of keys names a state

Each chunk an engine runs has a **key**: a hash of the key of the chunk above it (of the same engine) and its own code
and the options that change what runs. The chunk above the first has the key `fresh`: a session where nothing has run.
A chunk's key names the state a session reaches by running the document from the top down to it, in order, from a fresh
start. Change a chunk, delete one or insert one, and every key below it changes.

The options are the header's after the engine and label, but for those that only change how output is shown (`echo`,
`results`, `message`, `warning`, `include`, `comment`, `collapse`, `fig.*`, `out.*`, `dev*`, `dpi`): `eval = FALSE`
changes the key, `fig.width = 6` does not.

The page works the keys out (the core's runner, `runs.ts`), and sends with each run its chunk's key and the key above
it (`ChunkRef.key`, `ChunkRef.from`). The host knows no document: it only follows what it is told.

### 2. The host follows which state its session holds

A session holds a state, `at`: `fresh` as it starts or restarts; a chunk's key once that chunk ran in full, without an
error, on the state its key follows from (`at` was its `from`); **none** (null) when it ran on any other state, or
failed or was stopped partway: the session then holds what no reading of the document makes. A line or selection run
by hand leaves `at` as it was, as 0024 left a chunk's step: it is taken as looking, not changing. Each run records the
state its session held as it began (`RunBasis.at`). The session's `at` is in what every client is told of it
(`RunSessionInfo.at`).

An output is **up to date** when its chunk's key as it ran is the chunk's key now, and its session held its `from` as
it began. Otherwise it says why, first of: its code changed (as before); a chunk above changed, never ran or did not run
in full (0024's words, from its steps); the chunks above changed otherwise (one deleted, an option); it **ran out of
order** (its session held something else). An output from before this has no key and is judged as 0024 judged it.

### 3. The page shows it

Each chunk's header shows how its output stands before Run: up to date, out of date (and why, as its title), or not
run; and whether the state after it is kept (below). The document's ⋯ menu offers **Run out of date** beside Run all:
from the first chunk whose output is not up to date to the last, each run from the nearest state the session has or
keeps, so that what is up to date above it is not run again. Rebuild above runs from that state too.

### 4. An engine may keep states, and go back to one

An engine that can says so (`EngineSession.keeps()`), and is then asked, with a run, to keep the state after it under
its key if it completes (`RunRequest.keep`), and to start it from a kept state (`RunRequest.restore`), saying whether it
did (`RunResult.restored`) and which states it keeps now (`RunResult.kept`). The host asks for `restore` itself: a run
whose `from` is not what its session holds, but is kept, or is `fresh`, starts from it. So Run on a chunk below the
libraries, after the libraries and the data ran, starts from the state the libraries left, and runs on what the
document makes; Rebuild above starts from the nearest kept state above. The host keeps, with each kept state, the steps
its session had then, so the steps say what was restored. The kept states are in what clients are told
(`RunSessionInfo.kept`, `keeps`).

**R keeps them by forking.** The driver's process no longer runs code itself: it is a supervisor. It forks a worker that
runs the chunks, and when a chunk completes, the worker forks a copy of itself that waits, holding the state, until it
is asked to fork a new worker or to end. Forking is copy on write: a few milliseconds, whatever the session holds (a
1 GB session forked in 8 ms here), and the copy holds everything in the process, loaded packages, options, the random
seed, open graphics, as no saving to disk could (a package loaded cannot be saved: it is loaded again, and loading is
what is slow). Going back to `fresh` forks the supervisor, which never ran a chunk.

What it costs:

- **Memory.** A copy shares the worker's memory until either writes to it, and R's garbage collector writes to every
  object it marks: in time, each kept state costs about what R held as it was kept. So they are kept within a budget,
  a quarter of the memory the environment gives the session (1 GB of the default 4), and ten at most: past it, the one
  whose chunk ran quickest is let go (never the newest, nor the one the worker came from). A state larger than the whole
  budget is not kept.
- **What forking cannot copy** stays shared: a connection to a database or a socket held by a kept state and by the
  worker is the same connection, and a library running threads of its own may hang in a forked worker. Interrupt and
  Restart still work; a workspace that meets either turns keeping off with `"keep": false` in the `r` section of its
  `.kuraa/run.json`, and its R runs as before, in one process.
- **Not on Windows**, which cannot fork. The only environment Kuraa ships is Podman's, Linux; an R on Windows, run by an
  environment from elsewhere, keeps nothing, and is as before.

Kept states live as long as their session: Restart, a stop after an hour idle, or a host's restart lets them go.

## Steps

1. **Keys, `at`, and outputs judged by them.** run-kit's `ChunkRef`, `RunBasis`, the host's session, the core's
   runner, the code component's words. *Built.*
2. **The page shows it**: the chunk's state and kept mark, Run out of date. *Built.*
3. **R keeps states**: the driver's supervisor, workers and kept states; the engine's `keep`, `restore`, `kept`; the
   host's `restore`. *Built*; tried by the driver's tests and by hand on macOS,
   the browser spec run.spec (Podman) left to CI.

## Not decided

- Whether a chunk's own option should keep or not keep its state (knitr's `cache = TRUE` is close), beside the budget. *Decided against in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md): the budget is enough.*
- Whether "ran out of order" should be quieter where the only runs since were of the chunk itself or below it (editing
  a plot and running it again, where the state above it was not kept): exact now, it may be too loud. *Done in [1111](1111-ten-more-open-questions-answered-again.md).*

## Later

- Kept states saved to disk, as knitr's cache does, so they outlive a restart. *Decided against in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).*
- Which chunks use what another defines (knitr's `autodep`), to say "probably unaffected" of a chunk below a change. *Decided against in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).*
