---
status: done
area: apps
changes: [0145]
---
# 0280 · A smaller code update and a steadier shell

Changes [0145](0145-code-only-updates.md) (what the code is, and how it is packed) and interprets
[0223](0223-the-shell-is-what-it-is-made-from.md) (what the shell is made from); follows
[0271](0271-onnx-runtime-fetched-with-kokoro.md).

**Status: built.** Tried here: the Mac's git pruned and run (its commands, a shell-script command running `git`
through the script, `http-backend` as the host runs it), the app staged, the host minified and started (11 MB), the code
packed (on a Mac 5.9 MB with the addons, 7.7 MB gzip'd before without them); the shell's code tests. Not yet tried in a release: the first release with it is a whole-app update (the
shell changes with it), and the one after is the first whose code can come alone.

## Why

The audit that led to 0271 found every release since 0.19.1 a whole-app update, each for a real change of the shell,
and found what else made the shell change, or the updates large, more than they need to:

- **The native addons were the shell's.** sodium-native and udx-native (Hyperswarm's) were in the shell's
  fingerprint, so a new build of either made a whole-app update, though only the code loads them.
- **The updates window bundled the client's release-notes renderer**, and with it the client's markdown-it: a change
  to either changed the shell.
- **The code was gzip'd**, a quarter larger than Brotli makes it, and the host's bundle was not minified.
- **Git carried what the app never runs**: Scalar, the daemon, git-shell, imap-send and git's dumb HTTP (2 MB each),
  and a second copy of git itself (3.5 MB) on a Mac and Linux.
- **`pnpm release` said only after the build** (shell-changes.mjs) whether copies could take the code alone.
- **The shell ended now and then as a workspace opened** (once in five CI runs of the Mac's e2e): "panic in a function
  that cannot unwind", from a tokio thread, with no panic of Kuraa's before it. An Objective-C exception had unwound
  into Rust, which aborts there. The page asks for the system's voices (0254) as it loads, and AVFAudio was asked for
  them on a blocking thread, its exceptions not caught.

## The rule

- **The native addons are the code's.** The code package holds `native/` with the rest of the host folder, and the
  bundle loads them from beside itself, wherever the code runs from (no more `KURAA_NATIVE_DIR`). On a Mac they are
  packed from the signed app (package-mac.mjs signs them with the Developer ID, and the hardened Node loads no library
  of another team's), so the code's are the very files the notarized app carries. They are N-API addons, and code runs
  only on the shell its release carried it on, so on the Node they were built for.
- **The code is a tar compressed with Brotli** (quality 11, a 16 MB window), `Kuraa-<version>-code-<target>.tar.br`;
  the shell unpacks it with the Brotli decompressor Tauri's build already compiles. A shell takes only code made for
  it, so no shell is asked to unpack an archive it cannot.
- **The host's bundle is minified**, its whitespace and syntax, not its names: a stack trace in a log still says which
  functions it went through.
- **The updates window has a release-notes renderer of its own** (`apps/tauri/src/release-notes.ts`), the same rules as
  the client's (no HTML of the notes' own, images as their words, links to https alone), with markdown-it pinned
  exactly in apps/tauri: it changes when it is changed, not when the client's does. The notes themselves never were the
  shell's (0271): they come in `latest.json`.
- **Git without what the app never runs** (fetch-git.mjs): Scalar, `git-daemon`, `git-shell`, `git-imap-send`,
  `git-http-fetch` and `git-http-push`. Not `http-backend`, which the host serves workspaces' repositories with. On a
  Mac and Linux `libexec/git-core/git` is a two-line script running `bin/git`. A git fetched before is fetched again
  (its stamp names how it was pruned). On a Mac it goes from 27 MB to 9.8 MB.
- **`pnpm release` says, before it tags, whether the release is likely code-only** (shell-since.mjs): the files changed
  since the last release that the shell is made from (its sources but its tests, package-mac.mjs, the pages and every
  file the bridges are bundled from, fetch-node.mjs, fetch-git.mjs, stage.mjs, and apps/tauri's pinned dependencies).
  The build's fingerprint still decides, and shell-changes.mjs still says after the build what in it changed.
- **AVFAudio's exceptions are caught** where the shell calls it (objc2's `exception::catch`), and said as errors: no
  voices listed, or a passage not said. The voices are listed on the main thread, as spelling's AppKit is.
- **Node 24.23.0**, the newest of 24, nodejs.org's build of it. Kuraa's slimmer build (0135: on a Mac 58 MB where
  nodejs.org's is 116 MB) is set aside: the owner means to run the desktop and mobile hosts on Bare and Node on
  servers alone, which need no slimmer Node. `build-node.mjs`, the Node workflow and its one release
  (`node-v24.20.0-kuraa`) are removed, and `fetch-node.mjs` fetches nodejs.org's alone; git's history keeps them, to be
  looked at again once Bare is tested on the desktop.

## Not done

- Splitting the shell's Rust into what changes often and what does not: each release since 0.19.1 changed it for a
  feature or a fix of its own (the tray, spelling, voices, the updater), which is what the shell is for. *Decided against: changing for features and fixes is what the shell is for.*
- A source map with the minified host: names in stack traces are enough for now, and a map would double the bundle. *Decided against: names in stack traces are enough, and 0492 ships no source map.*
