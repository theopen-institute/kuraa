---
status: done
area: sync
---
# 0266 · libgit2 on threads of its own

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0739](0739-libgit2-on-a-few-workers.md).
<!-- /made -->

[0260](0260-a-host-with-libgit2-alone.md) left this before libgit2 is the default: es-git's calls are synchronous, so
each holds the thread it is made on, the host's, which also relays live editing and answers the page. The git program
never did: its work is in processes of its own. Measured on a writing workspace of 3,000 files and 2,000 commits (an M2
Pro), libgit2 held the host's thread for as long as each call took, the git program for at most a few milliseconds:

| A call | libgit2, in place | the git program |
| --- | --- | --- |
| A pack of everything (a device's first copy) | 360 ms | 22 ms (the thread: 2 ms) |
| Every file in the workspace staged, to commit one (`commitAll`) | 230 ms | 36 ms (3 ms) |
| 3,000 files read | 140 ms | 336 ms (5 ms) |
| The zip | 134 ms | 99 ms (4 ms) |
| 100 merge bases | 105 ms | 675 ms (1 ms) |
| Status, history, a path's log, what 300 commits changed | 1–41 ms | 7–15 ms (0–2 ms) |

On a phone, slower, and on larger workspaces, more.

## Every call on a thread of its own

The owner asked for every call, not only the slow ones, to go to a dedicated worker: so the host's thread is never
held by git, whatever turns out slow on a phone, and no list of slow calls is kept true. A call costs some 15 µs more
under Node and 25 µs under Bare (measured: a ref read, 27–29 µs in place), and many at once about 5–10 µs each.

- **`repositoryThreaded.ts`**: where libgit2 is the git (`KURAA_GIT=libgit2` or `libgit2-alone`), `repositoryAt` gives
  a repository whose every call goes to a worker, by message: every method of `Repository` (LibgitRepository's, the
  same names); what it returns made again here (bytes as Buffers, `NotHere` as itself, an error's code kept); a
  repository the worker makes (a quarantine's, one for merging) as a handle; a callback (a commit's signing, a fetch's
  progress) called here and its answer sent back; a stream (`takePack`'s) sent a piece at a time, as the worker asks.
  Serving git to git (a stream, the git program's, 0248) stays here, with the program beside it.
- **Two workers, not one.** A single one makes its calls one after another: a first copy's pack of a large workspace,
  seconds, would hold up every quick read behind it. So the few long calls with plain arguments (a pack made or taken
  in, housekeeping, the zip, objects unpacked) go to a second, which opens the same repository for itself (libgit2 is
  safe so, a repository each; the host already makes git calls at once, as processes, and orders its writes itself).
- **`libgitWorker.ts`**: the worker's side, under Node `worker_threads` and under Bare `bare-worker` (the same names,
  through bare-node-runtime's map). A worker is let go of (unref) while it has no call out, so it never keeps a process
  alive, and kept while it has.
- **Where no worker can start**, libgit2 runs in place, as before; `KURAA_GIT_THREAD=0` asks for that. A worker's module
  is found by `KURAA_GIT_WORKER`, else beside the source (development and tests, by tsx); the host under Bare
  (host-bare, 0265) packs it as a second bundle beside the host's.

With them, on the same workspace, the host's thread was held at most 6 ms (3,000 files' bytes taken in), every other
call 0–3 ms; how long each took was the same.

## Found on the way

- **`commitAll` read every file.** Staging the whole workspace as `.` had libgit2 read each file and ask JavaScript of
  each (230 ms for 3,000, one changed). Now what status says changed is staged by name: 61 ms (the git program, 36).
- **A pack's last piece could be lost** (0263's reader): racing its stream's iterator against its `end` dropped the last
  piece where the stream ended before it was taken, as it did once a pack was read slowly (on a worker). The reader now
  takes the stream's pieces and end as they come (`data`, `end`), into a queue of its own, pausing the stream while a
  megabyte waits.
- **A refused fetch was waited on for ever.** A device that refuses a fetch by packs (one just taken out) closes the
  stream at once; the fetching side made its reader only after reading its own refs, which on libgit2's thread takes a
  moment longer, and a close come before it was never heard: the fetch waited its ten minutes, every later fetch from
  that device behind it, and the host's closing behind them. The reader is made as the stream is had, and one already
  ended or destroyed is ended. (The peers' tests, with libgit2 alone on its threads: 50 of 50 in 106 s, as in place.)
- **What the threads hold is let go of.** A repository the host opened and no longer holds (most are never closed:
  the collector freed them) is closed on the threads too (`FinalizationRegistry`); a quarantine and its repository,
  once dropped; the second thread opens a repository once, not at each long call.
- **libgit2 under Bare is this package's addon** (`@kuraa/git-native`, `prebuilds/<platform>-<arch>/kuraa__git-native`,
  written by its build): Bare's packer carries it beside each bundle, and a worker's bundle (sealed, loading only the
  addons it knows) may load it; an iOS app's linker would make it a framework as every other addon (`bare-link`).

## Not yet

- **The desktop app's and the server's builds** bundle no worker: they ship no libgit2 yet (it is not their default).
  When it is, each bundles `libgitWorker.ts` beside the host (or names it, `KURAA_GIT_WORKER`), as host-bare does. *Done: `scripts/host-shared.mjs` bundles the worker beside the app's host (`stage.mjs`) and the server's (`build-server.mjs`).*
- **On iOS**: a worker in a bare-kit worklet, not yet tried. *Done in [0275](0275-kuraa-on-ios-a-first-app.md).*
