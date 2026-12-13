---
status: done
area: apps
---
# 0323 · The host on Bare, measured against Node

[0221](0221-a-host-on-phones.md)'s step 7: *the host's integration tests run under Bare too, on Linux, macOS and
Windows in CI … Then the desktop app on Bare, measured against Node (how it starts, how fast it opens and syncs a large
workspace, memory, the download): where it does as well, the desktop app moves to Bare … Where it does not, what falls
short is said here and fixed before.*

**Status: measured; the desktop's move held.** The owner (2026-12-04), after step 4 (0321): *"continue on"*; then,
of the move: *"hold off"* (below).

## The host under Bare, tested on a Mac too

[0265](0265-the-host-under-bare-in-the-tests.md)'s tests (the host packed as an app packs it, run under Bare, asked
from outside: a workspace made and committed by libgit2 alone, live editing, the phone's hub, a workspace joined from a
host under Node and synced both ways) ran on Linux alone, in CI's `libgit2` job. They pass on a Mac, and run there in
CI now (`libgit2 (macos)`): where an iPhone's host is built, and where the desktop app would run it. This was also the
first run under Bare of 0321's crypto interface and programs module: as under Node.

Not on Windows: the host has never been packed for Bare there, and nothing runs it under Bare there until the desktop
app would. Its tests go with that move, if it is made.

## Measured

`packages/host-bare/measure.ts` (`pnpm exec tsx packages/host-bare/measure.ts [--files N] [--rounds N]`): the same
bundle of the host (`build.mjs`: `dist/host.cjs`, which `dist/host.bundle` packs for Bare) started under each in turn,
with libgit2 on its threads, three rounds each, the order changed each round; Node as the desktop app carries it
(nodejs.org's 24.23.0, `apps/tauri/scripts/fetch-node.mjs`), Bare 1.39.0. A workspace of 5,000 notes (24 MB with
its history, packed), copied afresh for each. On a MacBook (Apple silicon), medians:

| | Node | Bare | |
|---|---:|---:|---|
| start, a workspace made | 280 ms | 503 ms | +0.2 s |
| open the large workspace: serving | 589 ms | 729 ms | +24% |
| … and its files listed | 811 ms | 936 ms | +15% |
| 200 files written, ten requests at a time, and committed | 9.5 s | 11.1 s | +17% |
| the large workspace joined from a host under Node (a DHT of its own) | 1.70 s | 1.86 s | +9% |
| memory, opened and listed | 193 MB | 180 MB | −7% |
| memory, after the writes | 256 MB | 221 MB | −14% |
| memory, joined | 197 MB | 211 MB | +7% |
| the runtime | 117 MB | 46 MB | |
| the runtime, compressed (gzip) | 37.5 MB | 16.1 MB | −21 MB |
| the host's code, compressed | 2.1 MB | 2.7 MB | |

The first start after a build (the system looks at a new program and its addons) went either way: 0.46 s and 4.7 s
for Node, 2.5 s and 0.8 s for Bare, in two runs. Not a difference of the runtimes.

So Bare runs the host 10–25% slower than Node on this computer, a fifth of a second slower to start; holds about as
much memory; and is a third of Node's download.

## Found on the way: a write in a large workspace

The first measurement took 1.6 s for each file written into the large workspace, under either runtime (0.13 s in one
of 300 notes): the host's own, not Bare's. Two causes, both libgit2's way of doing what the git program does, fixed:

- **A file staged by its name walked the whole working tree.** `stage` and a commit's tree (`treeWithFiles`) took each
  path as `add -A` takes it, through libgit2's `addAll`, which finds even one named file by walking the working tree;
  and the index's every entry was looked at, in JavaScript, for what was gone under it, three times a commit. A file
  named is now read by itself (`addPath`, where it is tracked or not ignored, as `add -A` takes it); what a folder of
  its name had before, or a file where one of its folders is, taken out by libgit2 natively (`removeAll`, a pathspec
  only where the name has no pattern's characters, else as before); a file gone, by its name. Whether a commit has
  anything to commit (`staged`) looks the named files up in HEAD and the index, not the whole tree. A new file's order
  (0306) lists the workspace once, not twice. 470 ms a write in a workspace of 5,000 files, then 50.
- **A copied workspace re-read every file at each listing.** libgit2 finds what is untracked only by comparing every
  tracked file too, which reads every file whose time and size the index no longer matches: a workspace copied,
  restored from a backup, or synced by a cloud service, until something brings the index up to date, as `git status`
  does. The listing (`files`, which every file made asks for) now does, as `git status` does, where the index is not
  locked by another git. 370 ms a write in a copy of the large workspace, then 57.

Held against the git program in `repository-libgit.test.ts`, which now also stages a folder become a file of its
name, a file become a folder, and a file kept though of a kind ignored, changed.

## What falls short for the desktop app

What the desktop app's host does that the host under Bare does not yet, each to be done before it could move:

- **Components from elsewhere.** Their host halves are given the host's own copies of the shared modules (0196) by
  Node's resolve hook (`module.register`), which Bare has no counterpart of: under Bare, components are loaded another
  way (a bundle's map of names, at their loading), to be designed.
- **Brotli.** The office component and the Kokoro voices (0271) unpack what they download with
  `zlib.createBrotliDecompress`, which Bare's zlib lacks.
- **Components that start programs.** Podman (runs) and espeak (the Kokoro voices) start theirs through Node's
  `child_process`, which under Bare is `bare-subprocess`, a smaller interface, untried with them; or through the host's
  programs module (0321), offered to components.
- **ONNX Runtime** (the Kokoro voices, 0271), a Node-API addon, untried under Bare.
- **The desktop's own host entry** (`apps/tauri/src/host.ts`, the messages `host.rs` sends) and its build
  (`stage.mjs`), packed for Bare; the Bare tests on Windows.
- **Speed:** 10–25% slower, and a fifth of a second to start.

Gained: a download 21 MB smaller (of the app's whole, with libgit2, pandoc's and Typst's tools fetched later: 0135),
and one runtime for the desktop and the phone, as 0221 means them to be.

## Held

The owner (2026-12-04), on the above: *"Hold off on bare on desktop for now."* The desktop app stays on Node; what
falls short is left as listed, for when the move is taken up again.
