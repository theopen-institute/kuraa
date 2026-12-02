# 0227 · libgit2 in the host

Step 3 of [0221](0221-a-host-on-phones.md), begun: a second git, in the host's own process, behind the
interface step 2 made ([0224](0224-git-through-an-interface.md)).

## Which git

libgit2, as 0221's step 0 measured it against isomorphic-git: the same answers as the git program,
as fast or faster with nothing started, packs read where an object is (not read whole into memory)
and built with deltas as small as git's, at most 0.28 GB where isomorphic-git held 1.5 GB. It is C, so
it is as fast on a phone without a JIT as with one.

It is reached through **es-git** (toss/es-git, MIT), a Node-API binding of libgit2 through git2-rs. A
Node-API module loads under Bare too (measured: es-git's own, on a Mac). es-git did not reach all
of libgit2 that Kuraa asks, so Kuraa adds it, in es-git's own style, with its tests, so that it could
be offered upstream (not yet: the owner's call):

- the object database (`repo.odb()`): an object read by id, its type and size, any object written, and
  a pack taken in as it comes (`packwriter`);
- packs built (`repo.packBuilder()`): objects added one by one with their paths, or a walk's;
- refs changed several at once (`repo.transaction()`, locked, then committed or let go),
  created where they are as expected (`createReference` with `currentId`), and listed with their
  targets (`listReferences`);
- a commit's parents, and ancestry (`graphDescendantOf`, `graphAheadBehind`).

## The package: @kuraa/git-native

`packages/git-native/build/build-es-git.mjs` builds es-git at the commit `sources.json` pins, with
`es-git.patch`, for this computer (or `--target`), into `native/` (not committed). The types es-git
generates are committed (`src/es-git.d.ts`), so the host type-checks without a build. `libgit()` loads
the module, or says why it cannot (`libgitError()`).

Built with Rust (es-git's `rust-toolchain.toml`) and corepack, about a minute, libgit2 and OpenSSL
from source. Two things found building on a Mac: rustup's own launcher may be an Intel program, and what
it starts then cannot use the Command Line Tools' linker, so the script calls the toolchain itself;
and a module stripped as Rust strips by default is refused by dyld ("mis-aligned LINKEDIT string
pool"), so a Mac's is left unstripped (6 MB).

## The backend: LibgitRepository

`KURAA_GIT=libgit2` makes `repositoryAt` give a `LibgitRepository` (and fail, saying why, where the
module does not load). It answers itself:

- objects: read, typed, listed (`list`, as ls-tree lists, by paths too), written;
- trees and commits, made by Kuraa as git makes them, by the same ids: a tree's edits as an index
  takes them (every path taken out, then every one set, so a file may become a folder or one a
  file), a commit's object as commit-tree writes it (its author from the environment or the settings,
  names and emails as git cleans them), signed by Kuraa's `sign`; a snapshot as fast-import makes it;
- refs: resolved, listed, set where they are as expected, HEAD through its branch, several at once in
  one transaction or none;
- history: logs from and not (by time, as git log), counts, walks (each after its parents), roots,
  merge bases, ancestry;
- what differs between two trees, and what each commit changed (as diff-tree -r).

What it does not answer yet it asks the git program, where the computer has it, and says it cannot
(`NotHere`) where not: settings and remotes, the working tree and index (status, staging, a tree of
the working tree's files, checkouts), a log of some paths or by its messages, renames found by
likeness, a zip, the network and serving other devices. Each is for later in 0221: the working tree
and settings for a phone of its own, packs exchanged over the peer channel for fetches between
devices.

## Tested and measured

- `repository-libgit.test.ts`: the same questions asked of both over one history (a merge, a file
  become a folder, a link, a script, a submodule's entry), the same answers, and what each writes the
  same objects by the same ids.
- The host's whole suite with `KURAA_GIT=libgit2`: 2,250 passed of 2,253; the three that did not were
  tests that reached for the git program behind the repository, now through it, and the component kit,
  which carries the host but not libgit2 and is now run without `KURAA_GIT`.
- CI runs the suite again with `KURAA_GIT=libgit2` (check.yml, `libgit2`), building es-git first.
- Under Bare (1.39, on the Mac), every addition, as under Node and as fast: an object read and written,
  a commit's parents, refs listed and changed in a transaction, a pack of 506 objects built (0.23 s) and
  taken into another repository. One difference: Bare's Node-API gives bytes as a plain `Uint8Array`,
  not a Node `Buffer`; the repository wraps them (no copy).
- Kuraa's own merges (merge version 8, 0222), over the 320 merges in Kuraa's repository: the same tree
  through both, every one; 29.3 s through libgit2 against 47.3 s through the git program in the same
  run (median 43 ms against 123 ms).

## Not yet

- **iOS.** napi-rs's command line takes the target (`--target aarch64-apple-ios`, and `-sim`), and the
  build goes as far as libgit2's C, which needs the iOS SDK: Xcode. On iOS, Bare loads no native module
  from disk; native code is linked into the app ahead of time, named by `linked:` specifiers
  (`<name>.framework/<name>`). So the build script makes each iOS target's library a framework, and
  `--xcframework` one `es-git.xcframework` for the app to link: written, not yet run. Still to try with
  Xcode: whether the library's Node-API names, left for the app to provide as on a Mac, link there, and
  loading it in bare-kit. Android's targets es-git builds already.
- **Upstream.** Not offered yet; until it is, and taken, Kuraa builds its own.
- **The default.** The git program stays the host's git on computers; libgit2 becomes it where it
  answers everything the host asks, as the steps above say.
