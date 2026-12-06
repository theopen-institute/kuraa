// The kit for running programs (0427 §6).
//
// The host knows no language and no place to run code. Both come from features, which contribute to the core's points
// for running code from their host halves (`defineHost({ id, contributes: [contribute(ENGINES, …)] })`, `"scope":
// "device"`); the core is their broker, and the operator says which features a host has, and turns running on:
//
//   Engine       a language: how to run its code and report what it produced
//                (engine-r: R through evaluate, as knitr does)           kuraa.run.engines
//   Environment  a place processes run, and what they may touch there
//                (env-podman: a locked-down container; others could run them
//                on this computer, or on a remote server)               kuraa.run.environments
//   Tool         a toolchain those processes may use, downloaded on request and
//                kept once per computer (tool-tinytex: TeX, for PDFs with LaTeX)  kuraa.run.tools
//   Renderer     documents rendered with no environment (render-pandoc:
//                pandoc.wasm and Typst, 0107)                            kuraa.run.renderers
//
// They never know each other's implementation. They meet only through this kit: an engine asks the environment it is
// given to start a process (StartRequest: a command, the folders it needs, a Policy, and optionally how to provision a
// container), and gets back a running process (SandboxProcess: its streams, how to interrupt or end it, and how its
// paths look from inside).
//
// People using the app are trusted with document content only, so the policy matters: an environment says whether it
// enforces it (`sandboxed`), and a host uses one that does not only if its operator says so (--allow-unsandboxed).
//
// Each feature's manifest requires the point it contributes to at the version it was written for (0403), and the host
// passes over a contribution to one it does not serve. What runs on Node alone (finding a program, the workspace's
// files) is `@kuraa-writer/run-kit/node`'s. Devices are still a run component's (`defineRunComponent`, `./devices`)
// until 0427's Devices merge.
export * from './base.js';
export * from './code.js';
export * from './devices.js';
