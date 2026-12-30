---
status: done
area: sync
---
# 0281 · libgit2 carried by the desktop app and the server

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0825](0825-libgit2-1-9-7.md).
<!-- /made -->

[0248](0248-libgit2-the-core-git-beside-it-on-servers.md)'s last step, begun: before libgit2 can be the host's git
everywhere, the desktop app and the server must carry it. Until now only a computer that built es-git itself had it
(`build-es-git.mjs`: CI's `libgit2` job on Linux, a Mac by hand), and no release did.

**Status: built; nothing published yet.** It changes no one's git: libgit2 is still asked for only where
`KURAA_GIT=libgit2` says. Making it the default, and packs between devices, is the next step (0248's item 4).

## Built once, pinned, carried

As ONNX Runtime ([0271](0271-onnx-runtime-fetched-with-kokoro.md)): a release of Kuraa's own, not built at each
release of Kuraa.

- **The "Dependency: libgit2" workflow** (`git-native.yml`, run by hand) builds es-git with Kuraa's additions on a
  runner of each platform the app and the server are released for: Mac (Apple silicon and Intel), Windows (x64 and
  Arm), Linux (x64 and Arm, Ubuntu 22.04 for the oldest glibc). It then tries each build on a runner of its platform:
  loaded as the host loads it, asked to write an object (Kuraa's addition), and the host's libgit2 tests run against
  it (the repository through libgit2 against the git program, packs between devices, housekeeping). Only then does it
  publish `es-git-<commit>-kuraa.<n>`: a pre-release, each file Brotli-compressed, with `git-native.json` and
  `SHA256SUMS`.
- **Pinned** in `packages/git-native/build/sources.json` (`release.mjs --pin`): each file's checksum, and what it was
  built from (es-git's commit and `es-git.patch`'s checksum). `carry.mjs` refuses a pin made from another patch or
  commit than the checkout's: a new patch is a new release, under a new tag (releases are immutable, 0136).
- **Carried** by the app's `stage.mjs` (its platform's) and the server's `build-server.mjs` (all six): `es-git.node` in
  `native/<platform>/` beside the bundle, with Hyperswarm's addons, where `@kuraa/git-native` now looks in a shipped
  host; and libgit2's thread ([0266](0266-libgit2-on-threads-of-its-own.md)), `kuraa-git-worker.mjs`, beside the
  bundle, which the entry names (`KURAA_GIT_WORKER`). Fetched once per computer into the user's cache folder, checked
  each time. Nothing pinned: nothing carried, as before.

Why not built at each release: Rust, libgit2 and OpenSSL from source on six runners each time; and builds that differ
in their bytes from release to release would put a new 6 MB library in every code-only update (0280: the native
addons are the code's). Pinned, it changes only when es-git or the patch does.

A Mac's is not signed in the workflow: the app signs every library it carries as it is packed (`package-mac.mjs`), so
the code's copy is the signed one (0280), and the server runs on a Node without the hardened runtime.

## Its licences

libgit2 is GPLv2 with its linking exception; OpenSSL (Apache 2.0) and libssh2 (BSD) ask for their notices to go
with a build. Each platform's build carries `LICENSES.txt` (`es-git.LICENSES.txt` in the host): es-git's licence and
every Rust crate's that cargo says the build links, with the C libraries the `-sys` crates build from source (libgit2,
OpenSSL, libssh2, zlib); each text once (`licences.mjs`). 240 KB, 20 KB compressed.

## Tried

- **The host says which git it uses** as it starts (`gitInUse`: the desktop app's log, the server's and the command
  line's), and the release's smoke test (0136) starts the app it built with `KURAA_GIT=libgit2` wherever it carries
  libgit2, and fails unless the host says it loaded it: on a Mac, the hardened runtime loads only a library signed as
  the app is, which is the risk.
- **Here, on a Mac:** es-git built by the changed script, its licences written; packed, tried, pinned and carried (this
  Mac's build standing in for the other five platforms, the pin then taken away); the server built with it; its host,
  run from the built folder, said *libgit2, the git program beside it, on threads of its own*, made a workspace through
  it, and the git program's `fsck --strict` found it sound.
- **Windows: not yet.** es-git has never been built there. The build script now takes Windows' `PATH`, starts corepack
  through its shell, and keeps es-git's files and the patch as committed (`core.autocrlf`, `.gitattributes`); the
  workflow's first run is the first try.

## In CI

The owner chose the CI time for it (2026-12-03). On each push to `main` and each pull request (check.yml):

- **`libgit2`, on Linux, twice**: the whole suite with libgit2 and the git program beside it, as computers and servers
  have it; and with libgit2 alone, as a phone has it (0260), where what needs the program says `NotHere` and serving
  `/git` to git is skipped.
- **`libgit2 (macos)` and `libgit2 (windows)`**: es-git built there, and the tests that hold libgit2 against the git
  program (`repository-libgit.test.ts`: the same answers, the same objects by the same ids), packs between devices
  (`packs.test.ts`) and housekeeping (`housekeeping.test.ts`). Not the whole suite: the host's tests run on Linux
  alone, with either git; on Windows they never have.

## Not yet

- **Publishing it**: the workflow is run on GitHub, then the release pinned (`release.mjs --pin`) and committed. *Done in [0288](0288-the-desktop-app-brings-no-git-program.md).*
- **libgit2 the default**, packs too, and `MIN_PROTOCOL` raised to the first release that serves packs (0248's item 4). *Done in [0283](0283-libgit2-and-packs-the-default.md).*
- **The host's whole suite on a Mac and on Windows**, with either git.
  *Partly built in [0337](0337-libgit2-checks-by-the-pin-and-what-they-reach.md); left: the rest of the suite there;
  libgit2 is the only git ([0346](0346-libgit2-the-hosts-only-git.md)).*
- **iOS's build** carries no licences yet (`build-es-git.mjs --target aarch64-apple-ios`). *Done in [0965](0965-each-copy-carries-its-licences.md).*
