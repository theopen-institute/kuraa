---
status: done
area: sync
---
# 0227 · libgit2 in the host

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0756](0756-past-versions-of-large-files-fetched-when-opened.md) and [0769](0769-packs-that-leave-past-versions-out.md).
<!-- /made -->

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
likeness, a zip, the network and serving other devices with git's own fetch. Each is for later in 0221:
the working tree and settings for a phone of its own.

## Devices fetching by packs of Kuraa's own

Until now a device fetched from another through git: its `git fetch` started a helper Kuraa writes
(`git-remote-kuraa`), which reached the host over a local socket with a token, which passed git's
protocol over the link to the other device, where a `git upload-pack` answered; Kuraa carried the bytes,
and hid what a person may not read by telling `upload-pack` which refs to hide. A phone can do none of
that: iOS starts no programs.

Now a device may fetch over a stream of its own on the same link (`kuraa-pack`, beside
`git-upload-pack`; `peers/packs.ts`), with nothing started on either side:

- **The asking device** says which refs it wants (the same as its fetch's refspecs: branches, the
  spaces it may read, run outputs) and which commits it has (the tips of its refs for them, and its
  branches).
- **The serving device** answers with the refs of those that its person may read, hidden as git's
  `transfer.hideRefs` hides them (the last rule that names a ref decides), and a pack of what they reach
  less what the asking device has (`Repository.packFor`: libgit2's pack builder, or `git pack-objects`).
  A commit the asking device says it has counts only where those refs reach it: a commit hidden from it
  neither cuts the pack nor is answered about. At most four at once for a device, as `upload-pack`s.
- **The asking device** takes no pack larger than it said it has room for (0121, before a byte of it is
  read), takes it in apart from its objects (`Repository.quarantine`, `quarantine.ts`: a repository of
  its own beside them that sees them too, as git's quarantine), checks there everything the new refs
  reach that it had no ref to, as git checks a fetch (0136; `peers/objectCheck.ts`: a tree entry
  naming `.git` however a file system spells it, or `..`; a tree out of order or with a name twice; a
  commit git would not write; a `.gitmodules` that runs a command; and as 0136, an old history's odd
  file modes, time zones and dates let through), and only then keeps the pack and sets its refs, in one
  transaction, those named and none left that the other no longer has (as `--prune`). A pack that fails
  is dropped whole: nothing of it is kept.
- **Kept as git's fetch keeps what it brings:** a pack of fewer than 100 objects as objects of their own
  (git's `fetch.unpackLimit`; `Repository.unpack`: `git unpack-objects`, or each object written by
  libgit2), a larger one as the pack; then git's housekeeping where due (`Repository.tidy`, `gc --auto`),
  as a fetch runs it when it is done. Without them, every small fetch left a pack of its own, and the
  next git that ran (a fast-forward) started housekeeping in the background to gather them, again and
  again, at any moment: found by tests whose folders it was still writing in as they were taken away.

Every device now says in its hello, to a paired device, that it serves packs (`packs: 1`): an older
device does not read the field, so no `PROTOCOL` change. A device fetches by packs from a device that
serves them where it is told to (`KURAA_PEER_PACKS=1`) or must (its git cannot fetch: libgit2 alone, a
phone's); else by git's fetch, as before. Git's way stays: for devices on an older Kuraa, and for
`git fetch <device>` on the command line.

## Tested and measured

- `repository-libgit.test.ts`: the same questions asked of both over one history (a merge, a file
  become a folder, a link, a script, a submodule's entry), the same answers, and what each writes the
  same objects by the same ids.
- The host's whole suite with `KURAA_GIT=libgit2`: 2,250 passed of 2,253; the three that did not were
  tests that reached for the git program behind the repository, now through it, and the component kit,
  which carries the host but not libgit2 and is now run without `KURAA_GIT`.
- CI runs the suite again with `KURAA_GIT=libgit2` and `KURAA_PEER_PACKS=1` (check.yml, `libgit2`),
  building es-git first.
- `packs.test.ts`: a fetch by packs between every pair of the two gits, serving and asking: a space
  the person may not read neither named nor sent (nor the file only it holds); a second fetch sends
  only what is new (a commit, its tree, its file) and takes away a branch gone; a commit hidden from the
  asking device, claimed as had, changes nothing; a pack larger than the room refused before it is
  read; a pack with a tree naming `.git` refused, no ref set, nothing of it left. And the object check
  alone, case by case.
- `peers.test.ts`: two devices, paired, bring each other's work in by packs, and no `git upload-pack`
  runs. The integration suite fetching by packs throughout passes, through the git program and through
  libgit2. What it found, fixed: the serving end closing the stream before the asking end had read it
  all (the asking end now closes it); a device's close not waiting for fetches under way; a `git
  index-pack` stopped but not waited for; and every small fetch kept as a pack (above).
- `packs.test.ts` also: a pack of three objects kept as objects of their own, one of 120 as a pack.
- Under Bare (1.39, on the Mac), every addition, as under Node and as fast: an object read and written,
  a commit's parents, refs listed and changed in a transaction, a pack of 506 objects built (0.23 s) and
  taken into another repository. One difference: Bare's Node-API gives bytes as a plain `Uint8Array`,
  not a Node `Buffer`; the repository wraps them (no copy).
- Kuraa's own merges (merge version 8, 0222), over the 320 merges in Kuraa's repository: the same tree
  through both, every one; 29.3 s through libgit2 against 47.3 s through the git program in the same
  run (median 43 ms against 123 ms).

## Not yet

- **iOS: built, not yet loaded.** On iOS, Bare loads no native module from disk; native code is linked into
  the app ahead of time, named by `linked:` specifiers (`<name>.framework/<name>`). So the build script makes
  each iOS target's library a framework, and `--xcframework` one `es-git.xcframework` for the app to link. Built
  with Xcode 27.2 (2026-12-03), for the device (`aarch64-apple-ios`) and the simulator (`-sim`): each a framework
  of about 5 MB for iOS 15 and later, exporting `napi_register_module_v1`, needing only the system's libraries,
  its Node-API names left for the app to provide (`-undefined dynamic_lookup`, as napi-build does on a Mac). What
  it took: one iOS version for the C and the Rust alike (`IPHONEOS_DEPLOYMENT_TARGET`, else libgit2's C, built
  for the SDK's own, wants a helper an older one lacks), `cargo build` itself (napi's command line knows no iOS
  names to copy the library by), and XQuartz's `makedepend` kept from OpenSSL's build. Still to try: loading it
  in bare-kit, with the iOS app (0221's step 8). Android's targets es-git builds already. *Done in [0275](0275-kuraa-on-ios-a-first-app.md).*
- **Upstream.** Not offered yet; until it is, and taken, Kuraa builds its own.
- **The default.** The git program stays the host's git on computers; libgit2 becomes it where it
  answers everything the host asks, as the steps above say: everywhere, servers too, with the git program beside
  it only for serving `/git` and housekeeping ([0248](0248-libgit2-the-core-git-beside-it-on-servers.md)). Likewise packs: a computer fetches by them
  where told to, until they have run beside git's fetch for a while; then by default, git's kept for
  older devices and the command line. *Done in [0283](0283-libgit2-and-packs-the-default.md).*
- **A serving device's pack is made whole in memory** (since written to a file as made and sent from it:
  [0259](0259-packs-sent-as-made.md)) (libgit2's `writeBuffer`; the git program's
  streams): a first copy of a large workspace is held whole while it is sent. To come: written as it is
  made. *Done in [0259](0259-packs-sent-as-made.md).*
- **Negotiation** is simpler than git's: a device says the tips of its refs, not every commit it has,
  so a commit it got from a third device may be sent again. More is sent, never less. *Known limit.*
- **A phone's housekeeping.** libgit2 does not repack: with no git program, the packs a phone keeps
  are gathered by nothing yet. To come: Kuraa's own, by libgit2's pack builder. *Done in [0256](0256-housekeeping-without-git.md).*

## Found by packs: a space before the move that fills it

A server's web side (`web.test.ts`, a browser joining and changing who reads a file) timed out waiting for the
readers on the owner's computer in one run in three to five by packs under load, never by git's fetch. Not packs':
a fetch by packs takes 0.1 s, so it brought the space that the file was moved into alone, a moment before the
server's branch with the move, where git's slower fetch brought both together. Brought in that order, the file was
still on the workspace's own branch when the space came, so it stayed the workspace's (spaces.ts, `refresh`) and
its file was never written; and bringing in the branch that then took it out made nothing of the space again. Now
it does (`space-moves.ts`, `showWhatOwnGaveUp`, the other way round from `makeWayForOwn`): a path the own branch
gives up that a space holds is the space's, its file written where it was (`spaces.test.ts`: the space first, then
the move). Then twelve runs in twelve, under load.
