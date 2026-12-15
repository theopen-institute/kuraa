---
status: done
area: research
changes: [0254]
---
# 0271 · ONNX Runtime fetched with Kokoro; tests not the shell

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0810](0810-kokoro-on-an-iphone.md).
<!-- /made -->

Changes [0254](0254-read-aloud-and-voices.md) (where the desktop app's ONNX Runtime comes from) and interprets
[0223](0223-the-shell-is-what-it-is-made-from.md) (what the shell's fingerprint takes in).

**Status: built, published and pinned.** `onnxruntime-v1.31.1-kuraa` was published by the workflow's second run
(the first failed at ONNX Runtime's licence, below), every platform's files tried on its own runner (Windows' without
DirectML among them), and pinned for all four platforms; this computer fetched its own from the release as the app
does and ran a model with it. The next release is a whole-app update (the shell no longer carries the runtime).

## Why

An audit of the app's size after 0.20.1 found that release 12 to 22 MB larger than 0.20.0 on every platform but an
Intel Mac, all of it ONNX Runtime, which 0254 put in the app to run Kokoro's voices:

| 0.20.0 → 0.20.1 | Mac (Apple silicon) | Windows | Linux x64 (.deb) | Linux arm64 (.deb) |
|---|---|---|---|---|
| the download | 44.9 → 57.1 MB | 38.5 → 60.6 MB | 54.9 → 73.1 MB | 52.9 → 63.3 MB |

Every copy carried it, and took it again in every whole-app update, whether or not its person ever asked for a voice;
Kokoro's model (160 MB) and voices are already fetched only when first wanted. And being in the app it was in the
shell (0145): a new version of onnxruntime-node made every release a whole-app update.

0254 kept it in the app because the desktop app's Node runs under the hardened runtime, which loads no library of
another team's: Microsoft's library, fetched as the model is, would not load on a Mac. That holds for the library as
npm has it (signed ad hoc), not for a copy Kuraa signs.

## The rule

**ONNX Runtime is fetched with Kokoro's model, from a release of Kuraa's own.** For each platform the app is
released for and onnxruntime-node has a build for (a Mac on Apple silicon, Windows x64, Linux x64 and arm64), its
binding and the library it links, as the app carried them:

- **made** by `packages/voice-kokoro/build/onnxruntime-release.mjs` from onnxruntime-node as installed (its version
  must be `sources.json`'s): a Mac's signed with Kuraa's Developer ID, as `package-mac.mjs` signs the app's own
  libraries, and notarized; each file Brotli-compressed (a Mac's library 45 MB, 8.4 MB packed);
- **tried** before it is published, on a runner of each platform: unpacked, checked, loaded as the app's bundle loads
  it (from a folder given) and run on a model of one node; a Mac's also by a copy of Node signed as the app signs its
  own, under the hardened runtime;
- **published** by the ONNX Runtime workflow (`.github/workflows/onnxruntime.yml`, run by hand) as
  `onnxruntime-v<version>-kuraa`, a pre-release, never the latest, once (0136), as LibreOffice is (0219), with ONNX
  Runtime's licence and third-party notices: from PyPI's Python package of the same version, as the npm package
  carries neither and GitHub had nothing at microsoft/onnxruntime's `v<version>`;
- **pinned** in `packages/voice-kokoro/src/sources.json` (`onnxruntime.platforms`: each file's sha256 and size as
  fetched, and unpacked) by `onnxruntime-release.mjs --pin`.

**In the app**, where its platform is pinned: the host's bundle no longer has the runtime beside it (`stage.mjs`) and
is built to fetch it (`KURAA_ONNXRUNTIME_FETCHED`). Kokoro's sources then list **ONNX Runtime** as a download of its
own before the model (`onnxruntime`, kept in the cache as the model is, in a folder by its version and platform), so
the Components panel and the player show and fetch both; Kokoro is usable once both are there. A platform with no
build (an Intel Mac) says Kokoro cannot run there, as before. The host's bundle of onnxruntime-node loads its binding
from the folder Kokoro gives it (`globalThis[Symbol.for('kuraa.onnxruntime.dir')]`); the binding finds its library
beside it (`@loader_path`, `$ORIGIN`, the addon's folder on Windows). Elsewhere (a host run from the source, the tests)
onnxruntime-node has its own beside it, as before; `KURAA_ONNXRUNTIME` names a folder to use instead.

**Not Windows' DirectML and dxcompiler**, which the app carried: 39 MB of Windows' 70. Kokoro runs on the processor;
`onnxruntime.dll` imports DirectML only when a session asks for it (a delayed import) and loads dxcompiler only for
WebGPU. Left out of the app too, while it carries the runtime.

What it saves, in each whole-app update and each download of the app, once pinned: about 12 MB on a Mac, 17 on Linux
x64, 27 on Windows (each compressed as the app is). A new version of onnxruntime-node is a new release of it and new
pins, which a code-only update brings.

## Tests are not the shell

The shell's fingerprint (0223) took in every file git has under `src-tauri/` and `linux/`, and `package-mac.mjs` on
every platform. 0.20.0's and 0.20.1's shells changed with the Rust tests and their fixtures among the rest (a test of
speech, keys for the updater's tests), which no app carries: cargo builds `tests/` only for `cargo test`, and
`test-keys/` is read only in `#[cfg(test)]` code. Each release changed the shell otherwise too, so none was lost to
it; but a release whose shell changed only in its tests would have been a whole-app update for everyone.

So the fingerprint now leaves out `src-tauri/tests/` and `src-tauri/test-keys/`, and `linux/` (the container
`test-linux.mjs` tests in; no release is built in it), and takes in `package-mac.mjs` only for a Mac. `src/testing.rs`
stays in: a release compiles its parts that are not behind `test-control`. 0223's rule holds, more rather than less:
what is left out is what no app is made from.

## Release notes are not the shell

They never were: a release's notes come in its `latest.json`, which the shell reads when it looks for an update and
passes to the updates window (0262). What the shell carries is the window's renderer (the client's
`releaseNotes.ts`, markdown-it), so a change to how notes are rendered, not to the notes, makes a whole-app update.
0.20.1 was one because it brought that window's notes (0262).

## Where it is

- `packages/voice-kokoro/build/onnxruntime.mjs`: what each platform needs (`runtimeFiles`), the binding loaded from a
  folder given (`bindingPlugin`), and the probe that runs a model; shared by `stage.mjs` and the release.
- `packages/voice-kokoro/build/onnxruntime-release.mjs`: packing, signing, notarizing, trying, pinning.
- `.github/workflows/onnxruntime.yml`: packed on a Mac (the `release` environment's Developer ID and notarizing key),
  tried on four runners, published.
- `packages/voice-kokoro/src/download.ts`: `onnxruntime` among the pinned folders (Brotli-compressed files unpacked as
  they come); `speak.ts` gives the bundle its folder; `index.ts` lists it first and is usable once it is there.
- `apps/tauri/scripts/stage.mjs`: the runtime carried only where it is not pinned; the bundle told otherwise.
- `apps/tauri/scripts/shell-fingerprint.mjs`: `NOT_THE_SHELL`, and `package-mac.mjs` a Mac's alone.

## Tests

`packages/voice-kokoro/test/onnxruntime.test.ts`: the files each platform needs (no DirectML, no Mac library twice),
onnxruntime-node's version `sources.json`'s, and this platform's loaded from a folder of those files alone as the
bundle loads them, running a model. `apps/tauri/test/code-update.test.ts`: the fingerprint unchanged by the Rust tests,
their fixtures and `linux/`, and by `package-mac.mjs` but for a Mac. The workflow's own trial on each platform before
it publishes.

## To do

In the next release's app, on a Mac: Kokoro downloaded from the Components panel (ONNX Runtime with it), and a
passage read.
