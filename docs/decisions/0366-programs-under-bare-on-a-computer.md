---
status: done
area: apps
---
# 0366 · Programs started under Bare on a computer

The third of the pieces [0358](0358-where-bares-time-goes.md) named before the desktop's runtime is decided (its gap 3).
The host starts programs through its programs module ([0321](0321-the-hosts-node-only-edges-named.md)): git where a git program is
chosen, the system's opener of files, macOS's `xattr`. A run component's engine starts its own: Podman (`env-podman`:
`spawn` in a process group of its own, ended as one; `execFile` promised; `execFileSync`). Under Bare none started:
`programsHere()` said no for every host under Bare, as a phone's host must, and Bare's `child_process` (bare-subprocess)
has `spawn` and `spawnSync` alone.

**Status: built.** Under Bare on a computer (macOS, Linux, Windows), programs start as under Node: the host's own and a
component's. On a phone (iOS, Android) none, as before. Nothing changes under Node.

## How

**Node's names, filled from Bare's, not a module of Kuraa's offered to components.** 0358 had the programs module
offered to components (through run-kit), with Podman's calls moved onto it. Instead the build puts Node's
`child_process` in under Bare, as it fills what else Bare lacks (0265): a component starts programs Node's way, as one
written for Node does, and runs under either runtime unchanged; no contract grows, and env-podman is as it was. The
programs module stays the host's own one way to start a program (0321), and says whether one starts here.

- [host-bare's child-process.ts](../../packages/host-bare/src/child-process.ts) makes, of bare-subprocess:
  - `spawn`, Bare's, but a program that is not there (or not allowed) said as Node says it, an `error` event with its
    streams there, empty; Bare's throws at once.
  - `execFile`, as Node's: output kept (text, or bytes), `code` the exit status or why it did not start, `timeout`
    and `killSignal`, `maxBuffer`; and its promised form `{stdout, stderr}`, Node's custom one.
  - `execFileSync`, of `spawnSync`: what it wrote, or thrown with `status`, `signal`, `stdout`, `stderr`; its errors
    shown as the process's own unless `stdio` is said, as Node does. **No `timeout`**: Bare's `spawnSync` waits for the
    end, with nothing beside it to stop it (env-podman's `podman info`, for tests and tools, waits as long as Podman
    does).
  - `util.promisify` keeping a function's own promised form (Node's custom symbol), which Bare's ignores: else
    `promisify(execFile)` would lose `stderr`.
- [build.mjs](../../packages/host-bare/build.mjs) puts them in for Node's names where Bare's has the name but not as
  Node's has it (`REPLACED`, beside `FILLED`): for the host and, through the table of 0364, a component's host half.
- [programs.ts](../../packages/host/src/programs.ts)' `programsHere()`: under Bare, true where `Bare.platform` is
  `darwin`, `linux` or `win32`; false on `ios`, `android` and any it does not name. So a hub under Bare on a computer
  opens files in their apps (0301), as under Node.
- What Bare had already, as Node: a process group (`detached`) and `process.kill(-pid, signal)` ending it; `kill(pid, 0)`
  throwing ESRCH for one gone and EPERM for another's. (It returns nothing where Node's returns `true`: callers ask by
  whether it throws.)

Tried: [bare.test.ts](../../packages/host-bare/test/bare.test.ts)'s new case runs one probe
([programs-probe.ts](../../packages/host-bare/src/programs-probe.ts), packed as the host is) under Node and under Bare,
and has them say the same: run to the end, failed, not there, stopped at its timeout, bytes, waited for (quiet, failed,
not there), talked to, an `error` for one not there, a process group ended with the program its program started, a
process asked whether it is there. And programs.test.ts: none under Bare on a phone, programs under Bare on a computer.

## Not done here

- **espeak** (voice-kokoro) starts `process.execPath` on a script written for Node; under Bare that is Bare, or the app.
  Its runner made a bundle Bare runs is left with the voices under Bare (0358's gap 4), as they are tried together. *Done in [0367](0367-kokoro-under-bare.md).*
- **Podman under Bare** end to end: env-podman's calls are each in the probe, but Podman itself has not run on this Mac
  since it went down; tried when a desktop runs Bare (0358's gap 5).
  *Dropped: the desktop stays on Node ([0358](0358-where-bares-time-goes.md)).*
