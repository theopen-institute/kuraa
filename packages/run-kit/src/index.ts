// The contract for running code, as components.
//
// The host knows no language and no place to run code. Both come from components,
// which the operator loads and turns on with flags:
//
//   Engine       a language: how to run its code and report what it produced
//                (engine-r: R through evaluate, as knitr does)
//   Environment  a place processes run, and what they may touch there
//                (env-podman: a locked-down container; others could run them
//                on this computer, or on a remote server)
//   Tool         a toolchain those processes may use, downloaded on request and
//                kept once per computer (tool-tinytex: TeX, for PDFs with LaTeX)
//   Sync         a place the workspace keeps a copy and syncs with, beyond its
//                own devices (sync-git: the online copy). Not about running
//                code, but loaded the same way, so it lives in this contract.
//   ReferenceSource  a place outside the workspace a person keeps what they
//                cite, reached with their own credential (references-zotero:
//                Zotero, by an API key; decision 0177). Loaded the same way.
//   Device       what a person reads, writes or records on away from Kuraa,
//                reached with their own pairing (device-remarkable: a
//                reMarkable, through its cloud; decision 0181). Loaded the same way.
//
// The two never know each other's implementation. They meet only through this
// contract: an engine asks the environment it is given to start a process
// (StartRequest: a command, the folders it needs, a Policy, and optionally how
// to provision a container), and gets back a running process (SandboxProcess:
// its streams, how to interrupt or end it, and how its paths look from inside).
//
// People using the app are trusted with document content only, so the policy
// matters: an environment says whether it enforces it (`sandboxed`), and a host
// uses one that does not only if its operator says so (--allow-unsandboxed).
//
// A component module exports a RunComponent, with engines, environments, tools,
// or several: `export default defineRunComponent({ name, engines, environments })`. Its
// package's manifest requires each kind it brings at the version it was written for
// (`kuraa.run.devices`, …, 0326, 0403), and the host refuses one it does not serve. What runs on Node alone (finding
// a program, the workspace's files) is `@kuraa-writer/run-kit/node`'s. Each kind is a module of its own too
// (`@kuraa-writer/run-kit/devices` and so on: 0326); this entry gives them all.
export * from './base.js';
export * from './code.js';
export * from './syncs.js';
export * from './references.js';
export * from './devices.js';
export * from './voices.js';
export * from './formats.js';
