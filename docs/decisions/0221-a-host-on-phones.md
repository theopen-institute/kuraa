---
status: in progress
area: apps
---
# 0221 · A host on phones

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0944](0944-components-released-on-their-own.md).
<!-- /made -->

**Status: built for the iPhone, each release sent to TestFlight ([0308](0308-testflight-from-the-release.md),
[0758](0758-testflight-after-the-release.md)); Android (step 11) not begun.** A path to Kuraa on iOS, then Android, as a host of its own: the
steps that make Kuraa better on every platform first, then the phone.

The owner, shown that a phone could be a client of a seat on a server (0170) and nothing more: *"Is
there really no possibility of running an ios client as a first class citizen? That's a dreadful
mistake, if so."* Then, shown what stands in the way: *"I'd like to maintain as much parity as possible
between ios and desktop, using the same tools on each wherever possible and performant. I'm okay with
some reduced functionality on mobile, especially things that can be supplemented with a server, but
it's important that mobile be a first-class host and not just a server login shell."* And: *"Propose an
incremental worth path, focused on things that will improve kuraa on all platforms first, to get a
working ios build working."*

## What a phone is

**A device of its own, as a computer is.** A phone runs the host, the same code as the desktop app's,
with its own copy of each workspace, its own keys, and its own identity or one taken from your
computer (Sign in from another device). It edits offline, syncs with the workspace's other devices
directly (the DHT, through other devices, or a server's address) and commits as you. The page is the
same client the desktop app shows, talking to its host on this device over loopback, as on a computer.

A seat on a server (0170) stays what a browser uses, and a phone's way in where its own host cannot
go. It is not what the app is.

**What a server adds.** A phone is online only while it is open and for a moment after (iOS stops an
app in the background). A server, always on, passes its work on meanwhile, as it does for a laptop
that sleeps; and it does what a phone cannot (below).

## What stands in the way today

Measured in the code, 1 December 2026:

- **git is a program.** The host runs it some 280 times (`git.ts`, all through `Git.run`), mostly
  plumbing (`rev-parse`, `cat-file`, `update-ref`, `ls-tree`, `config`), and for peers `upload-pack`,
  `fast-import` and the remote helper `git-remote-kuraa`. iOS starts no programs. Signing is already
  Kuraa's own (`signing.ts` writes the `gpgsig` header), not git's.
- **Merges come from git.** `git merge-tree --write-tree` decides which files changed on which side
  (renames found by likeness: `merge.renames`, `directoryRenames=conflict`, `renameLimit=7000`),
  merges text both sides changed where they do not clash, and names the rest, which only then go to
  Kuraa's own merges (`merging.ts`). Every device makes a server's merges again to check them
  (`peers/gate.ts`), so another git would have to merge byte for byte as git does.
- **Node.** The host and the packages it loads import Node's own modules in about 90 files. Most
  are `path`, `fs`, `os` and `crypto`. A few have no equivalent on a phone: `child_process` (five
  files), `node:wasi` (pandoc), `node:vm` (Typst sealed, 0113), `node:module`'s resolve hook
  (components from elsewhere, 0196).
- **Native addons.** `udx-native` and `sodium-native` (hyperdht) have no iOS build in `node_modules`.
  They are Holepunch's, whose Bare runtime runs them on iOS and Android (their Keet app is on the App
  Store).
- **WebAssembly without a JIT.** On iOS only WebKit compiles code as it runs. pandoc (62 MB) and Typst
  run as WebAssembly in the host today.
- **The page is not made for touch or a narrow screen.** Below 900px the right pane (history, the
  inspector, every side panel) is hidden; the sidebar keeps 236px; renaming, deleting and moving files
  are right-click, F2, Delete or a drag; tabs open by ⌘-click; controls show on hover; buttons are
  20–28px.

## The runtime: Bare on phones, Node elsewhere, one host

The host runs on **Bare** on phones from the start, and on **Node** elsewhere while it is brought
there: the same code, its few Node-only edges behind small interfaces, tested on both. Bare runs V8 on
computers, so it would not run the host faster there; it is smaller, which matters to the download
(0135).

Asked what Node then still gives (*"If I am already supporting bare, what is the advantage of keeping
node?"*), and shown, the owner agreed to say where each ends:

- **The devices people use, computers and phones: Bare**, once step 7 shows the desktop's host runs as
  well on it. One runtime on every device of theirs, the download without Node's 37 MB, and components
  from elsewhere (0196) written for one runtime, as phones need Bare of them in any case.
- **Servers: Node**, until Bare is proven at what a server does facing the internet: TLS, certificates
  from Let's Encrypt (`acme-client`), passkeys (`@simplewebauthn/server`), HTTPS. Those libraries are
  made and tested on Node, and Node's security releases and long-term support count most where the
  internet reaches. Looked at again then.
- **Developing: Node**, whatever the product runs on: Vitest, tsx, esbuild and Playwright run on it, and
  its profiling and debugging are well ahead of Bare's.

Two runtimes cost something for as long as both are kept (the host's tests run on each, a difference
found on one alone, the native addons built for each), so Node stays only where it earns it.

**Parity is one host and one test suite**, not one binary: every step below keeps the desktop's code
path and the phone's the same wherever a tool runs well on both, and CI runs them both.

## The steps

Each step is worth doing for its own sake, and is built, tested and merged on its own. Steps 1 to 7
make Kuraa better on every platform; 8 to 11 make the phone.

### Step 0 · Measure (alongside step 1; nothing merged)

A spike, in a worktree, thrown away. It answers what the rest of this plan assumes:

- The host started under Bare on a Mac, then in the iOS Simulator and on a phone through bare-kit
  inside a Tauri iOS shell: which of Node's modules and the host's dependencies fail (`@hocuspocus/server`,
  `ws`, `chokidar`, `write-file-atomic`, `pdfjs-dist`, hyperdht).
- How fast the host's JavaScript runs on a phone (Bare there may run JavaScriptCore without a JIT).
- isomorphic-git opening, committing and fetching a real workspace: speed, memory, and what it lacks
  (it is thought to be SHA-1 only and to make packs without deltas: to be checked).
- pandoc and Typst run in WKWebView: how long a render takes.

What it finds is added here, and the steps changed if they must.

**An in-process git, measured 2 December 2026** (on a Mac: M2 Pro, Node 24, git 2.55). The same
questions asked of step 2's backend on the git program (`ProgramRepository`), of isomorphic-git (1.44.16,
JavaScript) and of libgit2 (1.9, C: through es-git 0.7.0, a Node-API binding, and for packs through
pygit2 1.21), in two repositories: Kuraa's own (1,152 commits, 1,384 files, a 10 MiB pack) and a
writing workspace made up for it (2,086 files, 150 of them images, 6,000 commits, 85 merges, a 64 MiB
pack). Every answer was the same from all three, the commits they wrote too (the same ids), but for one
bug of isomorphic-git's: its `log` gives a commit twice in a history with merges.

| In the writing workspace | git program | isomorphic-git | libgit2 |
| --- | --- | --- | --- |
| Every file at the tip read (66 MB) | 0.26 s | 0.39 s | 0.39 s |
| The whole history listed | 0.05 s | 0.44 s | 0.03 s |
| What 300 commits changed | 1.9 s | 0.5 s | 0.08 s |
| 85 merge bases | 0.09 s | 17.8 s | 0.001 s |
| Status, nothing changed | 0.02 s | 0.5 s | 0.25 s |
| 100 commits written (libgit2's through the index) | 4.4 s | 0.23 s | 0.18 s |
| A fetch's pack, 200 commits | 0.07 s, 3.0 MB | 0.4 s, 3.7 MB | 0.25 s, 3.0 MB |
| A clone's pack, everything | 0.9 s, 63 MB | 12.4 s, 86 MB | 6.4 s, 63 MB |
| That pack taken in | 0.5 s | 2.4 s | 0.7 s |
| Most memory the process held | 0.43 GB | 1.5 GB | 0.28 GB |

In Kuraa's own repository, source code edited a line at a time, a fetch's pack for 200 commits was
7.9 MB from the git program, 8.0 MB from libgit2 (2.2 s) and 74 MB from isomorphic-git (13 s); 100
merge bases took 0.18 s, 0.004 s and 8 s.

**isomorphic-git** falls short of this plan:

- **Packs read whole into memory.** The first object read from a pack reads all of the pack: as much
  memory as the workspace's history is large (66 MB here; a workspace of photographs, gigabytes). Too
  much for a phone.
- **Packs written whole in memory, without deltas.** For a writing workspace's fetch, a fifth larger: its
  documents are small, and images do not shrink. For a history of edits to large text files, ten times
  larger; for a clone, 1.5 GB held while making 86 MB.
- **Merge bases forty to two hundred times slower**, and slower as the history grows.
- **SHA-1 only**, as thought.
- And it is JavaScript: on a phone without a JIT it would be slower still.

**libgit2** does what the plan asks:

- **As fast as the git program or faster**, with nothing started: merge bases and what a commit
  changed in a thousandth of the time, history in half. Reading every file a little slower than git's
  kept-running reader (0.39 s against 0.26 s), each file copied out of the binding.
- **Packs read where the object is** (mapped, not read whole): 0.26 GB at most, against 0.43 GB for the
  host with the git program and 1.5 GB for isomorphic-git.
- **Packs with deltas, as small as git's**, given each object's path, as a fetch knows it (without
  them, three times larger). Slower to make than git's, which reuses the deltas it has stored and
  libgit2 works out again: a quarter of a second for a writing workspace's fetch, six seconds for a
  clone.
- **Status** up to ten times slower than git's, which looks at files in parallel: a quarter of a second
  for 2,000 files (about the same as git's in Kuraa's own). The host's file watcher can answer most of what it asks status for.
- **SHA-256** only as an experimental build option.
- **Under Bare:** es-git's module, built for Node, loaded in Bare (1.39, on the Mac) as it is, and
  answered the same, as fast. Its iterators are walked by hand there (`next()`).

**es-git**, the binding, covers only part of what the host asks: it cannot write a blob or a tree of its
own (only through the index), give a commit's parents, make a pack or take one in; and it is built for
Android but not iOS. libgit2 does all of these; the binding does not reach them.

Not yet measured: either on a phone.

**The host under Bare, and on iOS, tried 3 December 2026** (a spike, thrown away, after
[0253](0253-libgit2-keeps-the-working-tree.md)–[0260](0260-a-host-with-libgit2-alone.md)). The host, started as an
app would start it (`initWorkspace`, then `startHost`), with libgit2 alone (`KURAA_GIT=libgit2-alone`):

- **Under Bare 1.39 on a Mac**, then **in the iOS Simulator** (iOS 26.5), in a bare-kit worklet (bare-kit-swift 2.5.1,
  its default engine, V8) in a SwiftUI app of a few lines. In both it made a workspace, took a file made through the
  API, committed it, read it and its history back, and took live editing: a client joined the document's room over
  the WebSocket (synced in 18 ms), typed, and the host wrote the file and committed it as it does on a computer. The
  git program's `fsck --strict` found the repository libgit2 wrote sound. On iOS the host answered within a second of
  the app's launch (its JavaScript running 0.4–0.65 s after it), the app holding 166 MB.
- **What it took, Node's side:** Node's builtins come from Bare's own modules through `bare-node-runtime`'s map, which
  `bare-pack --imports` applies to the whole bundle (the host bundled first by esbuild, as CommonJS, so the packer sees
  every `require`; a dependency's own `createRequire` given the same map). Of all the host imports from Node's
  modules, Bare's lack only: `crypto.randomInt`, `hkdfSync` and `createPublicKey`; `zlib.crc32` and
  `createBrotliDecompress`; `child_process.execFile` and `execFileSync` (no program starts on iOS in any case);
  `module.register` (components from elsewhere, 0196); `util.parseArgs` (the command line alone); and a file handle's
  `writeFile` and `readFile`. The last was met at once and filled in, as were `randomInt` and `crc32`; the rest were
  stubbed, and nothing tried reached them. Step 4's work is so far these few, not the ninety files that import from
  Node. Two optional dependencies of `ws` (`bufferutil`, `utf-8-validate`) are left out.
- **Native addons:** the 41 the bundle loads (Bare's modules, `sodium-native`, `udx-native`) all ship builds for iOS
  and the simulator, made frameworks by `bare-link`. libgit2 (0260's `es-git.xcframework`) loads in the worklet as a
  linked framework (`require.addon('linked:es-git.framework/es-git')`), its Node-API taken from BareKit as it loads:
  `@kuraa/git-native` needs that way of loading it under Bare.
- **Devices syncing**, tried after: the Simulator's host joined a computer's workspace by an invite link over the
  public DHT, and the two synced both ways, once three things were fixed ([0263](0263-devices-sync-with-a-phone.md)).
- **Not tried:** pandoc and Typst (step 5), a real phone
  (V8 without a JIT, how fast; embedded frameworks signed; data protection), going to the background, and
  JavaScriptCore in place of V8 (bare-kit-swift offers it). The JavaScript's own output reached neither the console
  nor the system log: a worklet's logging is to be set up.

### Step 1 · Kuraa makes its own merges (merge version 8)

Done: [0222](0222-kuraa-makes-its-own-merges.md), which says what was built and measured.

Kuraa merges the trees itself, over git's objects: the three trees walked (folders whose hash is the
same skipped); a file changed on one side taken from it; changed on both, merged by its type, or the
kernel's lines or words, as conflicted files are now; changed on one side and deleted on the other,
kept changed; binary, one kept and the other saved beside it, as now. Renames by Kuraa's own rule, not
git's guess: the same content under a new name, and moves the host made, which it says in the commit.
The room's merge of a change made outside the app (`host.ts`, `git merge-file`) goes to the kernel too.

- **Everywhere:** a merge depends on nothing but the commits and Kuraa's version. Today a server's
  git (the computer's, any from 2.38) and the desktop app's bundled one count as merging differently
  (the merge signature names git's version), and a desktop makes a server's merges again with its own.
  Files both sides changed without clashing are merged as documents (blocks, then words), not by line.
- **For phones:** any git that stores objects merges alike, by construction.
- **Changes what counts**, but needs no `PROTOCOL` bump: devices on 7 and 8 merge differently, and
  devices that do are already kept from making each other's merges (0038, 0071). See 0222.
- **Tested** over random histories: the same merge, byte for byte, whichever git stores the objects
  (with step 3).

### Step 2 · Git through an interface of Kuraa's own

Done: [0224](0224-git-through-an-interface.md).

What the host asks of git, said in Kuraa's terms (objects, trees, refs, history, a commit, a checkout,
a pack to send or take, a workspace's own settings), not as command lines; `Git.run`'s callers moved to
it a part at a time. Its first backend is the git program, doing just what it does today.

- **Everywhere:** typed, testable git use in one place; fewer processes started (reads batched, as
  `cat-file --batch` already does in places), which tells most on Windows.
- **For phones:** the place a second git goes.

### Step 3 · A second git, in-process

Begun: [0227](0227-libgit2-in-the-host.md). libgit2, as step 0 found it better than isomorphic-git,
through es-git with Kuraa's additions.

A backend on an in-process git. Peers exchange packs through the peer channel itself, with no
`git-remote-kuraa` or `upload-pack` started. Chosen by a setting (`KURAA_GIT=libgit2`); computers and
servers keep the git program. CI runs the host's integration tests with each.

- **Everywhere:** two gits checking each other in every test run; a host that runs where git is not
  installed or too old (0151); fetches from peers without a helper program.
- **What it cannot do, so the git program keeps doing on computers:** pushing a personal backup with
  your SSH keys and credential helper (`sync-git`), serving `/git` to ordinary git (`http-backend`),
  SHA-256 workspaces (if step 0 finds it SHA-1 only; Kuraa makes none itself), repacking.

### Step 4 · The host's Node-only edges, named

Done: [0321](0321-the-hosts-node-only-edges-named.md): the crypto through one interface, starting programs through one
module, and the rest as step 0 found it.

Only what step 0 finds Bare lacks, each behind a small interface with the Node version as its first:

- **Crypto through one interface** in place of `node:crypto` in the host (over a hundred calls: hashes,
  HMAC, random bytes, Ed25519, AES), synchronous, as now, made with each runtime's own native crypto
  (Node's; Bare's crypto module): the host hashes what it writes to name it in git, so a hash in pure
  JavaScript, several times slower on a large file, would cost on a busy path. noble (`@noble/hashes`,
  `@noble/curves`, `@noble/ciphers`), which the page already uses for identities and recovery keys
  (0170, 0174), only for what a runtime lacks.
- **Starting programs** (git, Podman, `du`, `xattr`, `tar`) through one module, which says plainly where
  a platform has none, so each feature that needs one says *not on this device* rather than failing.
- **The HTTP and WebSocket server, file watching, loading components**, as step 0 shows.

### Step 5 · Renders in a sealed worker, in the host or the page

pandoc and Typst run as WebAssembly in a worker with a WASI shim and nothing else: no network, only
the files a render is given. The same code runs in a worker in the host (servers, computers) and in
the page (phones, where WebKit compiles the WebAssembly as it runs). Where a render runs is chosen by
the device: the page on a phone, the host elsewhere (0196 foresaw renderers that run in either place).

- **Everywhere:** one way of sealing renders, a worker given only what it needs, in place of Typst in
  `node:vm` (0113) and pandoc's `node:wasi`.
- **For phones:** renders at full speed.

Done as [0300](0300-renders-handed-to-where-webassembly-runs.md): on a phone the host hands pandoc's and Typst's steps
as jobs to a sealed render page of the app's; computers and servers keep `node:wasi` and `node:vm`.

### Step 6 · A page for touch and small screens

Done (the owner, 2026-12-03, after 0318: *"the core stuff is there"*; a redesign for touch to follow, of its own).

0201's open *layout by screen size*, and touch as a first way in, not an afterthought (begun by
[0294](0294-the-page-at-a-phones-width.md): the sidebar a drawer, panels as sheets, hover controls and 16px fields on
touch screens; [0309](0309-a-long-press-for-a-right-click.md): a long press for a right-click, menus for a finger;
[0312](0312-move-to.md): Move to…; [0314](0314-the-keyboard-and-the-notch.md): the keyboard and the notch; [0315](0315-a-formatting-bar-on-touch-screens.md): the formatting bar; [0318](0318-a-fingers-targets.md): a finger's targets; [0342](0342-a-long-press-is-one-things.md): a long press one thing's, the drawer swiped, the bar in a folder's text; [0343](0343-small-screens-and-touch.md): menus closed by a touch, tabs on a small screen, a page that never scrolls sideways; [0345](0345-sheets-pinches-and-what-hover-showed.md): sheets drawn down, a pinch of a view's own, what hovering showed; [0347](0347-held-then-moved-a-drag.md): held and then moved, a drag; [0348](0348-two-cards-a-row-on-a-narrow-pane.md): two cards a row; [0349](0349-what-a-sweep-at-a-phones-width-found.md): composition mode left by Done, what else a sweep found; [0352](0352-the-tabs-plus-a-new-document.md): the tabs' ＋ a new document):

- **Layout:** below a phone's width, one pane, the sidebar a drawer, side panels and the inspector as
  sheets over the page (never hidden), no tabs or *beside*; safe areas and the on-screen keyboard
  (`visualViewport`) minded; text fields at 16px, so iOS does not zoom.
- **Touch:** a long press does what a right-click does; what shows on hover is shown on a touch screen
  (`pointer: coarse`), with targets of 44px; each drag has **Move to…** beside it; a formatting bar above
  the keyboard on touch screens alone (0008 has none: on a keyboard, markdown typed stays the way).
- **Tested:** a browser project in WebKit at a phone's size with touch, so `pnpm e2e-for` names the specs
  a change reaches there.
- **Everywhere:** Kuraa in a phone's or tablet's browser on a server today (0170); narrow windows on a
  computer; **Move to…** for anyone not using a mouse.

### Step 7 · The host on Bare, tested

Measured: [0323](0323-the-host-on-bare-measured.md). 0265's tests under Bare on Linux and a Mac in CI; the
host under Bare 10–25% slower than under Node, about the same memory, a third of the download; what falls short for
the desktop app listed there, and whether it moves left to the owner.

The host's integration tests run under Bare too (with step 3's git), on Linux, macOS and Windows in
CI, so the phone's host is the desktop's, checked at each change. Then the desktop app on Bare,
measured against Node (how it starts, how fast it opens and syncs a large workspace, memory, the
download): where it does as well, the desktop app moves to Bare, its Node child process and Node's
37 MB gone (0135), as said above. Where it does not, what falls short is said here and fixed before.

### Step 8 · The app on iOS

Begun: [0275](0275-kuraa-on-ios-a-first-app.md), a first app tried in the Simulator (a Swift shell for now; the page
speaking to the hub, not the app to the host); then [0291](0291-kuraa-on-an-iphone-and-in-testflight.md), built
for an iPhone, going to the background, its log, keys under data protection. The Tauri app built for iOS from the same crate: `main.rs` split into a `lib.rs` with a mobile entry
point; the desktop's own parts kept to the desktop (the Node child process, bundled git, menus, the
updater and code-only updates, one instance, `NSSpellChecker`, where WebKit on iOS checks spelling by
itself).

- **The host** starts in a bare-kit worklet, spoken to with the same messages `host.rs` sends Node
  (`hello`, `start`, `stop`, `add`, `join`, `identity`…), and serves the page on loopback as on a computer.
- **Workspaces** in the app's own folder, shown in the Files app. Keys kept as on a computer, as files
  only the app reads, under iOS's data protection.
- **Joining:** invite links open the app; pairing words (0171) over the DHT; your identity from your
  computer by **Sign in from another device**, or made on the phone.
- **Going to the background** saves and commits, as quitting does on a computer; coming back connects
  again; a background refresh syncs now and then: [0327](0327-a-phone-syncs-in-the-background.md), which also measured the host on an
  iPhone.
- **Later, the owner's to decide** (2026-12-04): how a phone pushes an online copy of its own, its credentials
  ([0257](0257-libgit2-fetches-and-pushes.md)). Until then a phone pushes one only where its address carries a token.
- **Not on a phone at first:** finding devices on the local network (Apple grants multicast only on
  request: asked for, then turned on). Asked for, with the device's name, in [0324](0324-what-apple-grants-on-request.md):
  in the app once granted. Granted, and on, 2026-12-06.

### Step 9 · What a server does for a phone

What a phone cannot do, asked of a server in its workspace: **running code** (R in Podman, for a device
without Podman; the 0137 items about runs on a server done first: a longest time for a run, R's
package cache, hidden files in a session), a **personal backup** pushed by a server or a computer of
yours. Each its own decision.

**A phone holds every space, as any device does.** 0121 left a choice for each device to hold only some spaces "for
when there are phones", and this step once had a phone hold less. The owner (2026-12-03): *"I don't want any kind of
special treatment for phones holding partial spaces. If that's something we do, we'll do it for everything."* A phone
holds what its person's other devices hold (every space, for the owner's, 0110). Holding less, if Kuraa ever offers it,
is a decision of its own, the same for every device: a computer, a server or a phone.

### Step 10 · TestFlight and the App Store

Begun: [0291](0291-kuraa-on-an-iphone-and-in-testflight.md), archived and uploaded from a Mac (`apps/ios/build.mjs
--archive --upload`), its icon and privacy manifest; the job in `release.yml`: [0308](0308-testflight-from-the-release.md),
each release sent to TestFlight.

A job in `release.yml` on a macOS runner: an App ID of its own (not `org.kuraa.desktop`), the
distribution certificate and profiles, the App Store Connect key already used for notarizing, a build
number beside the version, a privacy manifest, the answer on encryption. The app needs no server to
be tried: App Review uses it as anyone would.

### Step 11 · Android

The same host on Bare, the same app built for Android; signing and Google Play. Android may start the
git program bundled as a native library, but takes step 3's git, as the phone's and the desktop's
paths are to be one.

## What a phone does not do (at first)

- Run code itself (Podman, R): a server does (step 9).
- Open any folder of the device: its workspaces are its own (the Files app shows them).
- Push a personal backup over SSH, serve `/git`, update itself (the store does), install components
  from elsewhere whose host half is code (App Store rule 2.5.2: such components come with the app; page
  halves in WebKit to be checked against the rules).
- Find devices on the local network, until Apple grants it (granted 2026-12-06: on, 0324).

## Not decided

- isomorphic-git or another in-process git (step 0). *Settled by [0227](0227-libgit2-in-the-host.md).*
- When servers move to Bare, if ever: once its TLS, certificates and passkeys are proven.
  *Dropped: servers stay on Node ([0358](0358-where-bares-time-goes.md)).*
- How App Review treats components' page halves loaded at run time (0196).
