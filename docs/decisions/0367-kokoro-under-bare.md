---
status: done
area: apps
---
# 0367 · Kokoro's voices under Bare

The fourth of the pieces [0358](0358-where-bares-time-goes.md) named before the desktop's runtime is decided (its gap 4,
with espeak's runner, left there by [0366](0366-programs-under-bare-on-a-computer.md)). Kokoro (0254) runs its model
with ONNX Runtime, a Node-API addon fetched for the desktop app (0271), and pronounces its other languages with
espeak-ng, GPL-3.0, in a process of its own: `process.execPath` started on a script written for Node.

**Status: built.** Under Bare on a computer, Kokoro says a passage as under Node: the same words marked, the same
audio, in English and in French. Nothing changes under Node.

## How

- **ONNX Runtime: nothing to change.** The app's bundle loads the binding by a plain `require` of its file, from the
  folder it was fetched to (stage.mjs's `bindingPlugin`, onnxruntime.mjs). Under Bare that `require` loads a Node-API
  addon too, from inside a packed bundle as from a file. (0358 tried `require.addon`; not needed.)
- **espeak: a runner of Kuraa's for Bare.** Under Bare `process.execPath` is Bare, which runs no script written for
  Node. [host-bare's espeak-runner.ts](../../packages/host-bare/src/espeak-runner.ts), packed as `espeak.bundle` beside
  the host's, does what the Node script does: a request a line on its input, one instance of espeak's WebAssembly each,
  its IPA a line each. espeak.ts starts it where the host runs under Bare, told where by `KURAA_ESPEAK_RUNNER` (which
  the host's entry sets, as it sets libgit2's worker); a host under Bare without one says espeak cannot run there.
  espeak stays fetched on its own and run in a process of its own (0254).
- **espeak-ng.js loaded by Bare's loader.** Emscripten's, for Node: it asks for `module` and, through its
  createRequire, `fs`, `path`, `url` and `crypto`. The runner loads it with bare-module's Loader given those, as Bare
  has them filled ([bare-loader.ts](../../packages/host-bare/src/bare-loader.ts), taken out of 0364's host-halves.ts for
  both). Two things Node has that Bare had not, both met in the runner alone:
  - Node tells an ES module by its syntax where no package.json says; Bare does not, and espeak's folder (fetched as
    published) has none. The loader can be given a folder whose `.js` files are modules: a package.json saying so is
    read there, where there is none.
  - espeak-ng.js runs only where `process.release.name` is `node`. The runner's process is espeak's alone, and says it.

Tried: [bare.test.ts](../../packages/host-bare/test/bare.test.ts)'s new case, where Kokoro's model is on the computer
(in French too where its other languages are): one probe ([kokoro-probe.ts](../../packages/host-bare/src/kokoro-probe.ts),
packed as the host is, ONNX Runtime's binding from onnxruntime-node's own folder) run by Node and by Bare, saying the
same. Its time, the model loaded and a passage said, three rounds on this Mac (load 5): English 1.9–2.0 s under Bare,
2.2–2.7 s under Node; French 0.65–0.75 s under Bare, 0.6–0.77 s under Node.

## Not done here

- **Signing.** A signed app's Bare needs the entitlements Node has on a Mac (`allow-jit`,
  `allow-unsigned-executable-memory`), and loading the fetched runtime, signed by another team, is to be checked then:
  the desktop's build and signing, 0358's gap 5.
  *Dropped: the desktop stays on Node ([0358](0358-where-bares-time-goes.md)).*
- **Linux and Windows.** The test runs only where Kokoro's model is, which CI has not; tried on macOS (arm64) alone.
  *Dropped: the desktop stays on Node ([0358](0358-where-bares-time-goes.md)).*
