---
status: in progress
area: research
changes: [0254, 0271]
---
# 0812 · Kokoro on an iPhone

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0881](0881-kokoros-model-a-choice-for-the-device.md).
<!-- /made -->

> What it would take to bring Kokoro's voices to the iPhone app, which [0254](0254-read-aloud-and-voices.md)'s step 5
> and [0695](0695-reading-on-in-the-background.md) left for later (*Kokoro on an iPhone*). Beside
> [0811](0811-cloud-voices-on-an-iphone.md), which brought the cloud voices there.

**Status: proposed, for the owner to decide.** The owner, 15 December 2026: *"Evaluate what it would take to bring
kokoro there. It's an important feature."* Researched that day. Step 1, the spike on a phone, done the same day
([below](#step-1-the-spike-on-a-phone)): **B works**, with the 8-bit model (`model_q8f16.onnx`) on one core, paced in
the background; whether to go on is the owner's.

## How Kokoro reads now

A component of the host's, under Node only (`runtimes`): English pronounced by misaki-js (pure JavaScript: lexicons, a
tagger, and a small network for a word they lack), the other languages (French, Spanish, Italian, Brazilian
Portuguese, Hindi) by espeak-ng as WebAssembly (GPL-3.0, fetched on its own); `model_fp16.onnx` (163 MB, the
timestamped export, whose `durations` give each word's place) run by onnxruntime-node on the CPU, about four times
faster than it is said on an M2 Pro, holding about 450 MB; ONNX Runtime fetched as the voices are (0271). Under Bare it
was tried on a Mac (0367).

## What an iPhone allows

- **No code fetched** (App Review 2.5.2): ONNX Runtime, or any engine, carried in the app. The model, its voices and
  misaki's data are data an engine reads, fetched as on a computer, with their size said and asked first (4.2.3), as
  the player does now; the phone's `refuseDownloads` would let those through, not the engine.
- **No WebAssembly in the phone's host** (Bare's V8 there runs without a JIT), so neither onnxruntime-web nor espeak's
  WebAssembly; in the page, WebAssembly is slower than real time (2.25× on an M2) and suspended in the background.
- **No GPU in the background**: iOS refuses Metal work from an app it does not show. The CPU reads on; the Neural
  Engine is said to, not documented.
- **No GPL in the App Store**: espeak-ng neither fetched (code) nor carried. **Kokoro on an iPhone is English**, unless
  a pronouncer of other languages that is not GPL is found; the system's voices read the others, as now.
- **Memory**: about 370–450 MB while it reads; fine on a phone of 6–8 GB, tight on 4 GB (iPhone 12, 13).

## The ways

| | What | Days | Added to the app | Against it |
|---|---|---|---|---|
| **A** | ONNX Runtime built as a Bare addon for iOS; Kokoro in the phone's host, as on a computer | 8–12 | ~8–10 MB | an addon built by hand; misaki-js without a JIT; the host kept running while it reads (0811 built that) |
| **B** | ONNX Runtime linked into the app's Rust; Kokoro rendered by the app's player, as it renders the system's voices | 12–16 | ~8–10 MB (25–40 installed) | the most new code; the CPU busy for a third to half of the listening |
| **C** | A public Core ML port (FluidAudio, kokoro-coreml, KokoroANE), in Swift | 8–15, and a fork | 1–3 MB | none gives the words' places (durations); iOS 18 (the app is 17); their GPU parts must be off in the background; young packages; a voice not quite the computer's |
| **D** | Said by the person's Mac or server and sent (0368) | 5–8 | none | only while that device is reached; 0254: a server reads aloud for nobody else |
| **E** | In the page (WebAssembly) | — | — | slower than real time, and stopped in the background |

## Proposed: B

**Kokoro rendered by the app's own player, ONNX Runtime linked into the app, the same model fetched as data, English
only.** The only way that reads on in the background with no help from the page or the host, keeps the computer's
voice and its exact word marks (the same model, the same `durations`), stays clear of the GPL and of 2.5.2, and costs
about 10 MB of download. Expected speed (from figures published for other apps on ONNX Runtime, not measured here):
said in 0.3–0.6 of its time on an iPhone from the A15 on, the first sound in a second or two. (Measured in step 1, on
an A18: 0.25 with the 8-bit model on one core, the first sound in half a second; and 23.5 MB added, not 8–10.)

1. **A spike on a phone first, the go or no-go** (2–3 days): ONNX Runtime's iOS framework linked into the crate, the
   model run (fp16 and fp32) on a recent iPhone and one of 4 GB; its speed, its first sound, its memory, what it adds
   to the app; the Core ML provider on the CPU and Neural Engine alone; the phone locked as it renders. *Done* on an
   iPhone 16 Plus (below); not on a 4 GB phone, nor fp32.
2. **The engine in the build**: the framework pinned (sha256) in `apps/ios/build.mjs`; nothing fetched to run on iOS.
3. **A renderer** beside speech.rs (`kokoro.rs`): the model, its ids and runs, the marks from `durations` (marks.ts
   ported, with its tests' cases). The player renders `host:kokoro:*` itself where the model is there.
4. **Pronouncing**: misaki-rs (MIT) with espeak off, its lexicons read from misaki's data as fetched, and a way for a
   word they lack (misaki-js's network run by the same ONNX Runtime); held to misaki-js on a shared text.
5. **Fetching and the list**: the phone's host offers Kokoro's voices, fetching the model, voices and misaki's data
   alone; the voices listed on the phone as on a computer.
6. **Memory**: let go after a reading, after ten minutes idle, and on the memory warning.

## Step 1: the spike on a phone

In [spikes/read-aloud/kokoro-ios](../../spikes/read-aloud/kokoro-ios/README.md), 15 December 2026: the crate's bench
(ONNX Runtime 1.31.1 from its NuGet package, the `ort` crate 2.0.0-rc.15, static), in an app of its own on an iPhone 16
Plus (A18, 8 GB, iOS 27), over a clause, five sentences and a paragraph (75 s said) in `af_heart`.

- **The same voice**: fp16 gives the Mac's samples and word places (durations within 0.03 frames); the 8-bit models
  move a word's place by at most 1.5 frames (37 ms) on the Mac. How they sound is for the owner's ear.
- **Speed** (seconds taken a second said, one thread, the app in front): fp16 0.60–0.70, rising as the phone warms;
  `model_q8f16` 0.22–0.27, `model_quantized` (int8) 0.24–0.30, steady. More threads buy little: fp16 on two takes
  0.46 of the time but 0.9 CPU-seconds a second; on all, 0.43.
- **First sound**: a clause of 2.2 s rendered in 0.48 s (q8f16, cold), 0.65 s (int8), 0.78–1.3 s (fp16). Loading the
  model: 4 s (q8f16, fp16), 10.6 s (int8: kept off for that alone).
- **Memory**: ONNX Runtime's CPU arena keeps the largest buffers it has used: off, fp16 holds 685 MB after the
  paragraph instead of 1,501 (the same speed), peaking about 1.1 GB; q8f16 holds 407 MB, its resident peak 1.25 GB;
  int8 912 MB, peak 2.7 GB. iOS lets this app have about 3.4 GB on 8 GB, so about 2 GB on a 4 GB phone (untried).
- **Core ML does not help**: its default format takes too little of the model to change the speed (0.43–0.49, from
  0.36–0.44 on the CPU); MLProgram fails on the decoder's iSTFT (a slice with no elements). The CPU it is.
- **Locked, iOS's limit is the CPU, not the speed**: an app in the background that takes over 80% of one core over 60
  s is killed, playing audio or not (`cpu_resource_fatal`). fp16 at full speed died in 48 s; paced to 75% of the
  render's own time, in 59 s (81%, the app's audio counted too). **int8 paced to 60% of the process's whole CPU time
  read on locked**, in the background throughout, rendering 2.3 s a second; the cores were the fast ones, no slower
  than in front. fp16 cannot both stay under the limit and keep up (0.86 s a second at 60%).
- **Size**: the whole of ONNX Runtime adds 23.5 MB to the executable, stripped (8.6 MB compressed), not the 8–10
  guessed; the model as data, 82 MB for q8f16.
- **Disk writes**: iOS warns (no more) after 1 GB of file-backed memory dirtied in a day; about 8 loads of the model
  reached it. One load a reading does not.

So, for B: **`model_q8f16.onnx` (82 MB fetched, not 163), one thread, the arena off; rendered ahead at full speed while
the app is in front, and paced under 60% of one core, counted as iOS counts, while it is not** — still twice as fast
as it is said. The renderer (step 3) does the pacing; memory (step 6) lets the session go between readings.

The owner, the same day: q8f16, fp16 and int8 sound the same to them; *"keep going with whatever is necessary to make
kokoro viable on ios"*. And the spike found the desktop's Kokoro silent for some passages (ONNX Runtime 1.31.1's fp16
on six threads or more gave NaN): fixed on its own, four threads and a one-thread retry, merged.

## Pronouncing and running it on the phone: two routes

**Pronouncing stays misaki-js, in the phone's host.** Under V8 without its JIT, as Bare runs on iOS (`node
--jitless`, `pronounce-timing.ts`): its dictionaries and network loaded in 1.0 s, 201 MB of heap; 8.5 ms a word of
prose (2–3% of the time it takes to say), 136 ms a word no dictionary has (its network). The phone says each word as
the computer does; misaki-rs, the Rust port, spells out a word it lacks letter by letter.

So the host pronounces, and the model runs either:

- **B, in the app's Rust** (as measured above): a renderer the host calls over the channel it has to its app (0391's
  `{ call, service, method, args }`), a new platform service (`onnx`, the host's side) that host-kit hands a component
  as it hands `notify`; ONNX Runtime 1.31.1 linked into the app (23.5 MB). New: the service in platform-kit and
  host-kit, Swift's dispatch, the Rust, the pacing there.
- **A′, in the host, by [@qvac/onnx](https://github.com/tetherto/qvac/tree/main/packages/onnx)**: ONNX Runtime 1.24.2
  as a Bare addon (Apache-2.0, Tether's QVAC, its npm maintainers Bare's maker and Tether's CEO; published by GitHub
  Actions with SLSA provenance; prebuilt for iOS, 20 MB), which the iOS build would make a framework as it does every
  addon (bare-link). Kokoro's component would run on the phone almost as on a computer, the model in a Bare worker
  (its `run` is synchronous) paced there. New: a dependency of another's native code. **Tried and given up** (the
  owner let it be tried, 15 December 2026: `qvac-bench.cjs`, 0.15.1 under Bare 1.39 on the Mac, one thread): its
  ONNX Runtime runs the 8-bit models no faster than fp16 (0.68–0.70 of the time said, q8f16, int8 and fp16 alike,
  against q8f16's 0.27 on 1.31.1), too slow to keep up locked under iOS's limit; and q8f16 gave sentence 3 as NaN,
  all of it, at every optimization level.

**B, then.**

## B as built

The host's reader is the computer's, the app's player plays what it says (0811's way, the host kept running while it
reads), and only the model's runs go to the app:

1. **`platform.onnx` 1.0** (platform-kit, the host's side, none on a server): `open(path, { threads })`, `run(model,
   inputs, outputs)`, `close(model)`, tensors of float32 and int64 carried as base64 over the channel to the app (0391).
   A person part asks for it as system search asks for `platform.searchIndex` (`ctx.service('platform.onnx')`).
   *Built.*
2. **The app's runner** (`apps/tauri/src-tauri/src/onnx.rs`, iOS only): ONNX Runtime 1.31.1 (`ort` 2.0.0-rc.15,
   static), on the threads the host asks for, the CPU arena off; while the app is in the background each run waits until the process's
   whole CPU time since it went there is under 60% of one core. Swift (`Platform.swift`) calls it on a queue of its own;
   `Host.swift` tells it the app's going and coming back. Tried on the Mac (`rust/tests/app_onnx.rs`: the fixture's
   samples as the bench's; paced, 66% of a core). *Built.*
3. **Kokoro's component on the phone** (`voice-kokoro`, `runtimes: node, bare`): a runner chosen by where it is,
   onnxruntime-node in a computer's host, the app's (`deviceRunner`) on an iPhone, where its download holds
   `model_q8f16.onnx` (86 MB) in place of fp16 (163 MB) and its other languages are not offered (espeak is a process).
   It runs there on two threads, a run given as NaN said again on four (below), and a failure if still NaN. The phone's
   host passes it (phone.ts); its bundle has no onnxruntime-node (build.mjs). *Built.*
4. **The build**: NuGet's Microsoft.ML.OnnxRuntime 1.31.1 pinned (sha256) in `apps/ios/build.mjs`, its xcframework
   given to cargo and linked into the app with CoreML, `-lc++ -lz -lsqlite3`. *Built.*
5. **On the phone**: a reading in front and locked, the first sound, memory, the battery. *Not yet.*

   Tried by the owner (15 December): it reads, with pauses between sentences while the phone was busy (a sync loop
   of your settings, fixed apart), and at times stopped for good. Found so far, *built*: the phone kept no passage
   (a feature's cache was asked of the container's top, which iOS does not let be written: the app's
   `Library/Caches`, as Kokoro's folder); and a passage slower than the player's 60 s left to the page alone, which on
   a locked phone is suspended and never answers: the player asks the host again, up to five times, two seconds apart
   (`HOST_TRIES` in `player.rs`), the host joining a request to the passage it is still making. Left: memory and the
   battery.

**NaN by threads** (`nan-survey.ts`, the first 300 sentences of the wiki, ONNX Runtime 1.31.1 on an M-series Mac, a
run given as NaN being silence):

| model | threads | runs NaN of 300 |
|---|---|---|
| q8f16 | 1 | 62 |
| q8f16 | 2 | 0 |
| q8f16 | 4 | 0 |
| fp16 | 1 | 29 |
| fp16 | 4 | 34 (two of them NaN on one thread too) |
| int8 | 1 | 0 |

So the phone runs q8f16 on two threads (not one, as the spike did: a fifth of its runs would be said twice, and a second
session loaded, 400 MB, to say them), four on a retry. The computer's fp16 on four with a retry on one (e2b57a649)
says a tenth of its runs twice and fails on a few: see *Not decided*.

## Not decided

- **Whether to go on after the spike**: the owner's, on its figures above. Left: a 4 GB phone (iPhone 12, 13), and
  the battery over an hour's reading locked. *Settled: the owner went on, and B is built (above).*
- ~~**B or A′**~~: B; A′ tried and given up (above), 15 December 2026.
- ~~**q8f16 or fp16**~~: q8f16; the owner hears no difference (15 December 2026).
- **Other languages on an iPhone**: a pronouncer that is not GPL, or the system's voices for them as now.
- ~~**The computer's model**~~: q8f16 there too (the owner, 15 December 2026). fp16 on four threads gave a tenth of
  runs as NaN, said again on one (itself NaN for a tenth), so a few passages failed; q8f16 on four gave none, is faster,
  and half the download (123 MB, not 200). On four threads, two on a retry; the fp16 folder a computer fetched removed
  once q8f16's is there.
- **The same renderer on a Mac**: Kokoro read in the background with no page, which the Mac does not need today.
  *Known limit.*

## Later

- A build of ONNX Runtime with only Kokoro's operators (about 3–6 MB, against the 23.5 MB the whole of it adds), which
  needs the model in ONNX Runtime's own format, hosted by Kuraa.
- The Neural Engine (Core ML provider, or a Core ML port in place of the engine) if the battery asks for it.
- Kokoro's precision looked at again (the owner, 16 December 2026): the 8-bit model (`model_q8f16`) on the phone and
  the computer, chosen because fp16 gave passages as NaN (silence) on ONNX Runtime 1.31 and is slower and twice the
  download, not for how it sounds. To weigh again, by listening as much as by measuring: the 16-bit model (`model_fp16`)
  once an ONNX Runtime runs it without NaN, at least on computers, where its speed and size matter less. *Done in
  [0881](0881-kokoros-model-a-choice-for-the-device.md)*: measured and heard; a computer's choice, 8-bit by default.
