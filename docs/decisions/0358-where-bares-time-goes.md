---
status: done
area: apps
---
# 0358 · Where Bare's time goes, and what the desktop's move would take

[0323](0323-the-host-on-bare-measured.md) measured the host under Bare against Node on a Mac: 10–25% slower, a fifth
of a second later to start, about the same memory, a download 21 MB smaller; and listed five things the desktop's host
does that Bare's does not yet. It did not say where the time went. The owner held the desktop's move (2026-12-04);
this does not change that. It answers four questions asked after it:

1. Why Bare is slower on the same bundle: profiled, not only timed.
2. What 0323 did not measure: Linux (and Windows), typing during live editing, memory over a long session.
3. What each of the five would take, and how big it is.
4. How components from elsewhere could be loaded without Node's resolve hook, in a way that also fits the App Store's
   rule against downloaded code (2.5.2).

**Status: measured; decided (the owner, 2026-12-04): Bare on phones, Node on servers, the desktop decided once the
pieces below are built. The pieces built, the desktop stays on Node for now, to be looked at again (the owner,
2026-12-05; below).** The two fixes for both runtimes are built (§5); the rest is to come, each a change of its own.

## 1 · Where the time goes

### Mostly a start, counted in every step

`measure.ts` starts a process for each step, so each of its rows but the writes includes the runtime's start. Run again
on today's code (MacBook, Apple silicon; Node 24.20.0 as the app carries it, Bare 1.39.0; the computer's load 2.5–5
of 12), medians of three rounds:

| | Node | Bare | | less the start's difference |
|---|---:|---:|---:|---:|
| start, a workspace made | 264 ms | 401 ms | +137 ms | |
| open the large workspace: serving | 645 ms | 783 ms | +21% | ±0 |
| … and its files listed | 897 ms | 988 ms | +10% | −5% |
| 200 files written, ten at a time, and committed | 5.08 s | 5.37 s | +6% | (no start in it) |
| the large workspace joined from a host under Node | 1.72 s | 1.89 s | +10% | +2% |
| memory, opened and listed (resident) | 213 MB | 182 MB | −15% | |
| memory, after the writes | 286 MB | 248 MB | −13% | |

**So 0323's 10–25% is, almost all of it, one fixed cost: Bare starts 0.14 s later**, and each step that starts a
process pays it again. Once started, the host under Bare does the same work within a few per cent of Node: 6% slower
on writes, level on opening and joining.

### The start, taken apart

`profile.ts start` (seven starts each, after one to warm the system's caches): the time from the process starting to
each mark the host's entry (`src/start-main.ts`) says.

| | Node | Bare | |
|---|---:|---:|---:|
| the runtime alone (`-e 0`) | 28 ms | 47 ms | +19 |
| to the entry running (the runtime and the bundle loaded) | 119 ms | 214 ms | +95 |
| to the host's code evaluated | 205 ms | 274 ms | −26 (evaluating: 86 and 60) |
| to serving, a workspace made | 282 ms | 422 ms | +71 (making it and serving: 77 and 148) |

- **The runtime (+19 ms):** `bare` is a launcher with a command line of its own (paparam) in JavaScript before the
  script; an app that embeds Bare (as the iOS app does with bare-kit) does not have it.
- **The bundle (+95 ms):** reading and parsing the 12 MB bundle takes 15 ms, and compiling the host's 10 MB is no
  slower than Node's (71 ms against 88, timed alone). The rest is Bare's module loader linking the bundle and Node's
  globals (`bare-node-runtime/global`: fetch, web crypto, workers, WebSocket, streams, process), which take 135 ms when
  loaded from files (`bare-worker` 48, `bare-fetch` 41, `bare-crypto` 20, `bare-process` 14) but much less from the
  bundle: loading the four the host does not need at its start only when first asked for (`build.mjs --measure
  --lazy-globals`) gained 13 ms. (The default since 0370; `--eager-globals` for the old way.)
- **Evaluating the host's code** is faster under Bare (V8 15.9 against Node 24's 13.6).
- **Making the workspace and serving (+71 ms) is mostly waiting for libgit2's thread** (0266) to start: a second V8
  with the git worker's bundle and Node's globals loaded again in it, where Node starts a worker in a few tens of
  milliseconds. A CPU profile of each start shows the host's own main thread doing the same work under each (116 and
  104 ms of CPU); the difference is time before its code runs, and time spent waiting.

### Once started: within a few per cent, and why not level

In one process (`bench.ts`, as 0327 ran it on a phone), the folder not watched (below), 5,000 notes, medians of three
rounds, load about 5:

| | Node | Bare | |
|---|---:|---:|---:|
| JavaScript alone: notes made, as JSON, words counted | 312 ms | 263 ms | −16% |
| 5,000 notes written to the disk | 411 ms | 403 ms | ±0 |
| 5,000 notes staged and committed (libgit2) | 5.01 s | 6.26 s | +25% |
| the workspace opened: serving | 43 ms | 52 ms | |
| … and its files listed | 260 ms | 232 ms | −11% |
| 200 new files, ten requests at a time, each committed | 7.74 s | 8.09 s | +5% |

What is slower is a handful of parts of the runtime, each timed alone (`profile.ts micro`, `src/micro.ts`; medians of
five runs, each of five rounds, load 3–7):

| | Node | Bare | |
|---|---:|---:|---:|
| 500 listings of a folder of 100 (`fs.promises.readdir`, with types) | 39 ms | 129 ms | 3.4× |
| the same, synchronous | 32 ms | 82 ms | 2.6× |
| 20,000 `statSync` | 52 ms | 79 ms | 1.5× |
| 5,000 calls to a worker and back, one at a time (as libgit2's thread is called) | 56 ms | 81 ms | 1.4× |
| 20 calls carrying back 5,000 entries (a listing) | 86 ms | 162 ms | 1.9× |
| 200,000 calls of a Node-API function, numbers in, a boolean out | 6.0 ms | 13 ms | 2.3× |
| … a string in | 22 ms | 30 ms | 1.4× |
| 20,000 3 kB buffers to strings (UTF-8) | 3.7 ms | 5.9 ms | 1.6× |
| 50,000 small `Buffer.concat` and hex | 9.9 ms | 19 ms | 2.0× |

and level or faster under Bare: reading and writing files (sync and async), hashing (SHA-1, SHA-256), libgit2's own
work called in place, HTTP served to a client (2,000 POSTs, 1.08× and 0.87×), timers; plain JavaScript (0.89×),
promises (0.56×), `TextEncoder`/`TextDecoder` (0.58×). Why each is slower:

- **A folder's listing:** bare-fs reads a folder through `opendir`, 32 names a request, each name copied into a
  `Buffer` and then a string, a path joined for each even where it is not used, and a promise for each entry
  (`for await`); Node asks libuv for the whole folder at once (`scandir`). The host lists folders in its watcher's
  scans and its file list.
- **A call to libgit2's thread:** every message between threads is copied by `bare-structured-clone`, which walks the
  value in JavaScript (and encodes it again with compact-encoding); Node uses V8's own serializer, in C++. A call
  costs some 5 µs more; a large answer (a listing of 5,000) some 4 ms more.
- **A Node-API call:** Bare provides Node-API over its own engine interface (`js.h`), a layer more than Node; tens of
  nanoseconds a call, which counts where a step makes thousands of calls: the first commit of 5,000 files (status of
  each, then each staged by name), +25%.
- **Bytes to a string:** V8's own UTF-8 decoding, where Node has a faster path (simdutf) for text that is ASCII.

### Found on the way: the watcher costs Node more than Bare

With the host's watcher on (as it always is), `bench.ts`'s 200 writes took Node 12.3 s (one round 32.6 s) and Bare
7.6 s; with it off, 7.7 s and 8.1 s. The CPU profiles say why: chokidar's rescans of folders (its `_read`, its
`ignored` callback, `lstat` and `path.relative` for each entry) took 8.5 s of Node's main thread and 1.2 s of Bare's.
Both runtimes report the same changes from the system (a probe writing 200 files as the host does, a temporary file
renamed over its name, in a folder of 5,000: 850 events from each, none naming a folder), so the difference is in how
they come and how chokidar reacts, not settled here. In a process started for each step (`measure.ts`) it did not
show (writes 6.3 s and 6.0 s under the profiler). Either way it is the host's own waste, in both runtimes: the
watcher rescans a folder for files the host itself just wrote.

### Found on the way: what makes such measurements wrong

- **The first start after a build** loads native addons the build has just copied (bare-pack puts them beside the
  bundle), which macOS checks before it loads a new library: 2–3 s, once. This is 0323's "first start went either
  way", and it put 3 s into the first Bare profile here. `profile.ts` warms each runtime once before it times starts.
- **Resident memory on a Mac** falls as macOS compresses idle pages under pressure from other work (a host's went from
  100 to 60 MB as a virtual machine started beside it); the long session below uses the system's footprint (`footprint`,
  what Activity Monitor shows). measure.ts's and bench.ts's memory rows are resident memory, as 0323's were.
- **Bare's inspector** works as Node's (`node:inspector` is mapped to bare-inspector), so the same CPU profiles are had
  of both; its session is `destroy`ed, not `disconnect`ed.
- **A crash of bare-stream's:** `Readable.from(generator)` piped into a `Writable` made Node's way (`write(chunk,
  encoding, callback)`) threw inside bare-stream (`byteLength` of an entry not there) and, uncaught, ended the process.
  Not in the host's own paths that the tests run; a library or a component that pipes so would end a host under Bare.

### What could be won back, and at what cost

| | gains | cost |
|---|---|---|
| libgit2's thread started as the process starts, while the host's code loads (both runtimes) | most of the +71 ms | small: the host's entry and `repositoryThreaded.ts` |
| Node's globals not needed at the start loaded when first asked for | 13 ms | small (`build.mjs`); a global asked for by a library in an unusual way must still work |
| no command-line launcher: the desktop app starting Bare as an embedder | 19 ms | part of the desktop's move (gap 5) |
| V8's code cache for the bundle | some of the 71 ms compile, in both runtimes (Node has `module.enableCompileCache`) | upstream for Bare: its loader does not use V8's code cache |
| bare-fs listing a folder at once (`scandir`), no unused path joins | listings 3× → about 1× | a pull request to Holepunch's bare-fs; small |
| the host's messages to libgit2's thread sent as JSON with their buffers moved, not structured-cloned | large answers 1.9× → about 1×; 5 µs a call | small, in `repositoryThreaded.ts` and `libgitWorker.ts` |
| the watcher told what the host itself wrote, so it does not rescan for it | Node's erratic seconds in a burst of writes; some of Bare's | small to medium, in `watch.ts` and the host's writes; for both runtimes |

Taken together: a start some 70 ms later than Node's rather than 140, and the rest within a few per cent. For the
desktop app the start is paid once, when the app opens and its window and web view take far longer; on a phone the
start is already Bare's. **On a Mac, speed is not a reason to hold the move**; what is, is the five gaps (§3). On
Linux the same parts are slower by more (§2), and writes a quarter slower: there the upstream fixes matter.

## 2 · What 0323 did not measure

### Linux

On Linux (arm64, Debian 12 in a container on the Mac's Podman machine: 6 cores, 2 GB; Node 24.22.3 as the image has
it, Bare 1.39.0; the machine's load about 1, the Mac's 3–9 meanwhile), from this branch as archived:

`measure.ts`, medians of three rounds:

| | Node | Bare | |
|---|---:|---:|---:|
| start, a workspace made | 331 ms | 497 ms | +166 ms |
| open the large workspace: serving | 453 ms | 728 ms | +61% |
| … and its files listed | 894 ms | 1.11 s | +25% (+6% less the start) |
| 200 files written and committed | 3.34 s | 4.20 s | +26% |
| the large workspace joined | 1.58 s | 1.98 s | +26% (+15% less the start) |
| memory, opened and listed (resident) | 226 MB | 185 MB | −18% |
| memory, after the writes | 322 MB | 282 MB | −12% |
| the runtime, compressed | 43.6 MB | 16.9 MB | |

The start is 0.2 s later (the runtime alone 56 ms against 22; to the entry 243 against 128; serving 499 against 304),
and on Linux the parts timed alone are slower more widely than on the Mac (`profile.ts micro`, three runs):

- a folder's listing 8× (sync) and 6× (async), where the Mac's was 2.6× and 3.4×;
- synchronous reads, writes and stats 1.7–2.0×, level on the Mac; asynchronous reads and stats faster (0.7–0.9×);
- hashing 1.4–1.6× (SHA-1, SHA-256: bare-crypto's build), level on the Mac;
- calls to a worker 1.7–2.3×; Node-API calls 1.3–1.5×; libgit2 on its thread 1.0–1.5×, in place level;
- JavaScript 1.08×, promises 0.51×, `TextEncoder`/`TextDecoder` 0.49×, HTTP 1.10×.

So on Linux the writes, which list, stat and hash as they go, are a quarter slower, not 6%. `bench.ts` in one process
said the opposite of its writes (Node 5.5 s, Bare 3.7 s; with the watcher off or on alike, so not the watcher), after a
first commit of 5,000 notes 20% slower under Bare (1.86 s and 2.24 s) and with Node holding 750 MB of the machine's 2 GB
against Bare's 600: not explained here, and not the measure to trust for a host that has run a while. Linux is where
the upstream fixes (bare-fs's listing, its synchronous calls, bare-crypto) would win the most back, and where a server
would run Bare, if it ever did.

### Windows: not here

There is no Windows computer or virtual machine here, and the host has never been packed for Bare on Windows (0323);
`bare-runtime` has Windows builds (`bare-runtime-win32-x64`, `-arm64`). The place for it is CI's Windows runner, with
the Bare tests (0265), when the move is taken up; until then nothing is known of Bare on Windows but that it builds.

### Typing during live editing

`profile.ts typing`: a host on a workspace of 2,000 notes; two pages' connections (Hocuspocus, as the editor's) in one
document's room, from another process; one types 400 characters, 20 a second, each its own change; the time until the
other has each, through the host. Idle, then while files are written meanwhile (five requests at a time, each written
and committed):

| | Node | Bare |
|---|---:|---:|
| idle: median | 2.1 ms | 2.4 ms |
| idle: 95th percentile | 4.2 ms | 3.7 ms |
| idle: 99th | 6.7 ms | 6.2 ms |
| idle: the most | 14 ms | 12 ms |
| busy: median | 0.7 ms | 0.6 ms |
| busy: 99th | 3.3 ms | 3.9 ms |
| busy: the most | 4.5 ms | 5.9 ms |

The same: a keystroke reaches the other page in a few milliseconds under either, while the host writes and commits.
(Faster when busy: an idle computer lets its cores sleep, and waking costs a millisecond or two.) The computer's load
rose to 15 while the busy rounds ran, from other work.

### Memory over a long session

`profile.ts soak --minutes 20`: two hosts side by side, Node's and Bare's, each on its own copy of a workspace of 2,000
notes, each given the same work: a page typing into one document at 10 characters a second (12,000 by the end), a
note of 2 kB written every 2 s (600), the files listed every 10 s; each host's footprint every 15 s. The Mac's load
fell from 24 to 3 meanwhile, from other work.

| footprint | Node | Bare |
|---|---:|---:|
| at 1 minute | 125 MB | 113 MB |
| at 5 | 156 MB | 148 MB |
| at 10 | 153 MB | 182 MB |
| at 20 | 265 MB | 195 MB |
| the most | 279 MB | 195 MB |

Neither stays flat, as neither should quite: the document, the workspace and its history grow all through. Bare's grew
for ten minutes and then levelled off at about 190 MB; Node's rose in steps (to 190 MB at 12 minutes, 225 at 13, 265
at 16), each a larger heap V8 took and kept, and fell back a little between. Nothing here looks like a leak in either,
and twenty minutes cannot rule one out: the measure for that is hours, with heap snapshots of each at its start and
end (`--inspect` under Node, bare-inspector under Bare) compared by what they hold. A host that ran for hours under
Bare would use somewhat less memory than under Node, if these twenty minutes go on as they went.

### How to repeat these

From the repository, with libgit2 built or pinned for the computer (`pnpm install` fetches it):

- `pnpm exec tsx packages/host-bare/measure.ts [--files 5000] [--rounds 3]`: 0323's table.
- `pnpm exec tsx packages/host-bare/profile.ts micro [--runs 5]`: the parts timed alone (`KURAA_MICRO_ONLY=<pattern>`
  for some).
- `… profile.ts start [--runs 7] [--eager-globals] [--existing]`: the start, taken apart; with `--existing`, opening a
  workspace made before rather than making one.
- `… profile.ts bench [--no-watch] [--profile]`: bench.ts in one process under each; with `--profile`, a CPU profile of
  each (`packages/host-bare/profiles/`, opened by Chrome's DevTools or speedscope) and a summary.
- `… profile.ts measureprofile`: measure.ts's open and writes, profiled throughout. `… profile.ts startprofile`.
- `… profile.ts typing [--chars 400] [--rate 20]`, `… profile.ts soak [--minutes 20]`.
- `… profile.ts summary a.cpuprofile b.cpuprofile`: two profiles side by side.

`KURAA_NODE` names the Node to compare (else the app's, `apps/tauri/scripts/fetch-node.mjs`, else the one running).
Each says the computer's load as it goes; other work moves these numbers, so compare runs taken under like loads, and
not while the test gate's slots are busy. On Linux, in a container: `git archive HEAD > kuraa.tar` in a folder with `packages/host-bare/linux.sh`, then `podman run --rm -v <that
folder>:/in -v kuraa-bare-work:/work docker.io/library/node:24-bookworm sh /in/linux.sh [install] [measure] [micro]
[start] [bench]`: `pnpm install` and each command above in the container, its load said before each.

## 3 · The five gaps, sized

Sizes: small, a day or so; medium, a few days; large, a week or more; each with its tests.

**1. Components from elsewhere** (their host halves given the host's copies of shared modules by Node's
`module.register`). Bare's module loader has what is needed: a `Module.Loader` (bare-module 7) given `builtins` (a map
of names to modules already loaded: the host's copies of the shared modules, which in a bundle are not files) and an
`imports` map (Node's names to Bare's, as the bundle's), reading only through the protocol it is given. So: one
function of the host's, `loadHostHalf(file, shared)`, with Node's way and Bare's behind it (§4). **Medium**: the two
implementations, a component loaded from a folder in the Bare tests (0265), the author's quick reload (0196's
`?fresh=`) as a fresh loader.

**2. Brotli** (the office component and the Kokoro voices unpack what they download with
`zlib.createBrotliDecompress`, which bare-zlib lacks: it has gzip and deflate). Choices: a WebAssembly decoder
(`brotli-dec-wasm`, about 200 KB, maintained) used where the runtime has none; the files published as gzip (larger:
Brotli was chosen at its most for size, 0271, 0280); an addon of Kuraa's own over Google's C decoder. The first:
**small**, one function both components use, Node's own where there is one. (The app's code updates are unpacked by
the shell, in Rust: not affected.)

**3. Components that start programs.** Podman (`env-podman`: `spawn`, `execFile`, `execFileSync`, a process group of
its own killed as one) and espeak (`voice-kokoro`: `process.execPath` started on a script written for Node, espeak's
WebAssembly in a process of its own because espeak is GPL-3.0). Under Bare `child_process` is bare-subprocess:
`spawn` and `spawnSync`, with `detached`, no `execFile`. The host's programs module (0321) is the interface for this;
offered to components (run-kit), with a Bare implementation over bare-subprocess that starts programs where
`programsHere()` (a computer, not a phone). Podman's three calls moved onto it: small, but tried only where Podman runs
(its tests have not run on this Mac since Podman went down). espeak's runner made a small bundle Bare runs
(`bare kuraa-espeak.bundle`), keeping it a process of its own: small. **Medium** together. (Built otherwise for
Podman and the host's own, [0366](0366-programs-under-bare-on-a-computer.md): Node's `child_process` filled from
bare-subprocess, so components are unchanged; espeak's runner left with gap 4.)

**4. ONNX Runtime** (Kokoro's voices, a Node-API addon): **tried here, and it runs.** onnxruntime-node 1.31.1's
binding, loaded under Bare 1.39 by `require.addon`, its JavaScript bundled, ran the probe's model
(`packages/voice-kokoro/build/onnxruntime.mjs`, x squared: "computed 4, 9") on macOS (arm64), its library found beside
it. Left: loading the fetched binding by `require.addon` (the app's bundle patches its `require` today, stage.mjs's
`bindingPlugin`), the Bare entitlements on a Mac as Node has them (`allow-jit`, `allow-unsigned-executable-memory`;
loading a library signed by another team, as the fetched runtime is, to be checked), and Linux and Windows. **Small**.
(Built, [0367](0367-kokoro-under-bare.md): the app's plain `require` of the binding loads it under Bare unchanged;
espeak run by a runner packed for Bare; the entitlements left with gap 5.)

**5. The desktop's host entry and its build.** `apps/tauri/src/host.ts` (300 lines: the shell's messages on stdin, a
log file, `util.parseArgs`, which bare-utils lacks); `stage.mjs` bundling it for Bare as `host-bare/build.mjs` does
(CommonJS, the fills, bare-pack, addons beside it), with libgit2's thread, the shared modules for components (gap 1)
and ONNX Runtime (gap 4); `fetch-node.mjs` fetching Bare's runtime in place of Node's; `host.rs` starting `bare` (or
an embedder of Bare's library); the code-only updates (0145, 0280) carrying the bundle and its addons; signing and
notarizing Bare and its addons on a Mac; the Bare tests on Windows in CI, which have never run. **Large**: a week or
two, most of it Windows, signing and the release's pieces.

Not among the five but met here: bare-fs's slow listing and the bare-stream crash (§1), both upstream's; and
`util.parseArgs` (in 5).

## 4 · Components from elsewhere, without Node, and the App Store

Two problems, one design. **Bare has no `module.register`**: a component's host half, built with the shared modules
left out, needs some other way to be given the host's copies. **And an iOS app may not download code that changes what
it does** (App Store Review Guidelines 2.5.2: apps may not *"download, install, or execute code which introduces or
changes features or functionality of the app"*). The exception (4.7) is for *"HTML5 and JavaScript mini apps and mini
games, streaming games, chatbots, and plug-ins"*, under conditions: the app answers for every one, *"may not extend or
expose native platform APIs or technologies to the software without prior permission from Apple"* (4.7.2), keeps an
index of them with links (4.7.4), a way to report them and age limits (4.7.1, 4.7.5). A host half under Bare on a phone,
reading the workspace's files and the network as it likes, is the code 2.5.2 means, and is not what 4.7.2 allows.

The options:

- **A · Two loaders behind one function.** `loadHostHalf(file, shared)`: under Node, Node's hooks (today's
  `module.register`, or `module.registerHooks`, which runs on the host's own thread, not a loader thread of its own);
  under Bare, a `Module.Loader` given the shared modules as builtins and Node's names mapped to Bare's. A component
  stays an ordinary package (ESM or CommonJS), its manifest as 0196 has it. On iOS the same function loads only host
  halves that came with the app (built into it, as Kuraa's own components are); a component added on the phone brings
  its page half (in WebKit) and what is declarative (a theme: data, not code), and says plainly that its host half is
  not on this device. Cost: medium (gap 1); two ways of loading to keep alike, tested on both.
- **B · The host's own module table.** Components' host halves built by the kit into one file that the host evaluates
  itself, given a `require` that answers only what the host offers: the shared modules, and the host's services in
  place of Node's own modules (its files, its programs module, its fetch). One way on every runtime, and what a
  component can reach is what it is given, which is what a sandboxed tier (0196 §0) and 4.7.2 both want. Cost: large;
  a new major of the contracts; components could no longer use npm packages that need Node's modules unless the host
  offers them; authors debug a kit-built file (source maps).
- **C · Host halves in a thread or process of their own,** spoken to by messages, as libgit2's thread is. Contained
  and runtime-neutral; but a format's and a feature's host half share ProseMirror's schema with the host by identity
  (why the shared modules exist), and every call becomes a message. Cost: very large; a redesign of the contracts.
- **D · No host halves from elsewhere,** anywhere: page halves and declarative components only. Simplest, and against
  the goal that every kind of component can be added by others (0196).

**Recommended: A, shaped so that B can follow.** A is what both problems need now: Bare has the mechanism, and the
phone's rule is a policy of which host halves the function will load, not a second design. Shaped for B: the function
is given, explicitly, the table of what a host half may import (`shared`, and under Bare the map of Node's names),
which under Bare already limits what it reaches to what it is given. Narrowing that table later (to the host's
services alone) is B, without a change to components' manifests. Whether page halves loaded at run time pass App Review
under 4.7, with its index, reporting and age limits, stays undecided (0221's "Not decided"): until then the iOS app
carries the components it offers.

## Decided

The owner, 2026-12-04, on this record:

- **Phones: Bare**, as now (0221, 0327).
- **Servers: Node.** Not for its networking: Bare's is level with Node's (HTTP and live editing, §1, §2; Holepunch's
  peer-to-peer stack is Bare's own). For what servers do and Bare does less well: Linux, where Bare is slowest (§2);
  programs started (Podman, the git program: gap 3); and nothing to gain there from a smaller download or a quicker
  start.
- **The desktop: decided once the pieces are built** that it would need and phones need anyway: components from
  elsewhere through one loading function (gap 1, §4's A, shaped for B: built, 0364), Brotli without Node (gap 2: built, 0365), the programs
  module offered to components (gap 3: built otherwise, 0366), Kokoro's voices (gap 4: built, 0367), the Bare tests on Linux and Windows in CI (Linux's were already there, in the
  libgit2 job's whole suite; Windows' added, warning until they first pass). Then the move is the entry, the build
  and signing (gap 5), about a week.
- **Improving Bare for phones first**, beginning with the two fixes for both runtimes (§5).

Then, 2026-12-05, with gaps 1–4 built: **the desktop stays on Node for now, and the choice is to be looked at
again.** Gap 5 (the entry, the build, starting Bare, code-only updates carrying it, signing on a Mac, Windows) is a
week or two of Kuraa's own build and release work on three systems, kept up after; servers stay on Node whatever the
desktop does, so two runtimes remain either way, and the desktop on Node shares the servers' path. What it would buy,
as measured: a download some 21 MB smaller and a little less memory; level speed once started (0370: 1.03× Node for a
first commit), a start some 0.2 s later, a folder's listing still 1.4–2× slower. Not built now; nothing of gaps 1–4
is undone (phones use them). **Look again when** Bare's tests pass on Windows in CI, bare-fs lists a folder as fast as
Node, or the download's size comes to matter (or Node's does: a release of Node much larger, or dropping a platform
Kuraa needs). Then measure the desktop on Bare against Node again (0323's table) before deciding.

## 5 · The two fixes for both runtimes

**The watcher no longer reads a folder again for each of the host's own writes.** The host writes a file as a temporary
file (`.<name>.kuraa-tmp-<8 hex>`, 0338) renamed over it. Told of the temporary name, chokidar 6 looks at it; by then it
is gone, and a name it never knew that is gone has it read the whole folder again to learn what became of it (its
`reconcileNativeTrigger`: `readDirectory` of the parent). In a folder of 5,000 notes that is 5,000 entries listed,
checked against `ignored` and compared, for every file written. Now the watcher is given the host's temporary names to
ignore (`watchTree`'s `ignore`, from `TEMPORARY_NAME` in files.ts, which the leftover sweep uses too), and chokidar
never looks at them; the file's own name is still told when the rename lands (watch.test.ts, both ways of watching).
`bench.ts`'s 200 writes, the watcher on, on the Mac (load 4):

| | before | after |
|---|---:|---:|
| Node | 12.3 s (one round 32.6 s) | 7.1 s |
| Bare | 7.6 s | 5.8 s |

`measure.ts`'s writes, a process started for them, did not have it and are as they were.

**libgit2's thread starts before the host's code is evaluated.** It started at the first call, and that call waited
for it: a second engine, and the worker's bundle loaded in it. Now each entry (the phone's hub, the host of one
workspace, the desktop's host, the server) imports `@kuraa/host/early` (libgitEarly.ts) before anything else; where a
build names the worker (`KURAA_GIT_WORKER`) it starts it there, while the host's code is evaluated, and the thread
takes it at its first call (one that failed meanwhile is not taken: the call starts another). `startHost` and
`startHub` start it too, for hosts started otherwise. Opening a workspace that exists (`profile.ts start --existing`,
medians of nine starts, two sets each, the starts alternating; load 6–14):

| to serving | before | after |
|---|---:|---:|
| Node | 262, 250 ms | 242, 224 ms |
| Bare | 397, 388 ms | 345, 313 ms |

Some 25 ms sooner under Node and 60 under Bare: Bare's start is now some 90 ms behind Node's rather than 140.
