---
status: proposed
area: research
changes: [0254, 0271]
---
# 0812 · Kokoro on an iPhone

> What it would take to bring Kokoro's voices to the iPhone app, which [0254](0254-read-aloud-and-voices.md)'s step 5
> and [0695](0695-reading-on-in-the-background.md) left for later (*Kokoro on an iPhone*). Beside
> [0811](0811-cloud-voices-on-an-iphone.md), which brought the cloud voices there.

**Status: proposed, for the owner to decide.** The owner, 15 December 2026: *"Evaluate what it would take to bring
kokoro there. It's an important feature."* Researched that day; nothing built.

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
said in 0.3–0.6 of its time on an iPhone from the A15 on, the first sound in a second or two.

1. **A spike on a phone first, the go or no-go** (2–3 days): ONNX Runtime's iOS framework linked into the crate, the
   model run (fp16 and fp32) on a recent iPhone and one of 4 GB; its speed, its first sound, its memory, what it adds
   to the app; the Core ML provider on the CPU and Neural Engine alone; the phone locked as it renders.
2. **The engine in the build**: the framework pinned (sha256) in `apps/ios/build.mjs`; nothing fetched to run on iOS.
3. **A renderer** beside speech.rs (`kokoro.rs`): the model, its ids and runs, the marks from `durations` (marks.ts
   ported, with its tests' cases). The player renders `host:kokoro:*` itself where the model is there.
4. **Pronouncing**: misaki-rs (MIT) with espeak off, its lexicons read from misaki's data as fetched, and a way for a
   word they lack (misaki-js's network run by the same ONNX Runtime); held to misaki-js on a shared text.
5. **Fetching and the list**: the phone's host offers Kokoro's voices, fetching the model, voices and misaki's data
   alone; the voices listed on the phone as on a computer.
6. **Memory**: let go after a reading, after ten minutes idle, and on the memory warning.

## Not decided

- **Whether to go on after the spike**: the owner's, on its figures (speed, memory on a 4 GB phone, battery).
- **Other languages on an iPhone**: a pronouncer that is not GPL, or the system's voices for them as now.
- **The same renderer on a Mac**: Kokoro read in the background with no page, which the Mac does not need today.

## Later

- A build of ONNX Runtime with only Kokoro's operators (about 3–6 MB), which needs the model in ONNX Runtime's own
  format, hosted by Kuraa.
- The Neural Engine (Core ML provider, or a Core ML port in place of the engine) if the battery asks for it.
