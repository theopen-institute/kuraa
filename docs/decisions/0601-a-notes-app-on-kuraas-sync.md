---
status: in progress
area: apps
---
# 0601 · A notes app on Kuraa's sync

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0875](0875-kuraa-notes-shows-its-markdown-and-keeps-its-split.md), [0877](0877-a-notes-workspace-shown-as-the-notes-app-shows-it.md), [0878](0878-workspace-parameters.md), [0888](0888-a-notes-workspaces-txt-notes-read-as-markdown.md) and [1078](1078-app-testing-round-16.md).
<!-- /made -->

A second app, apart from Kuraa: a very fast notes app written in Swift. Its notes live in a Kuraa workspace and sync
between devices through Kuraa's own peer layer, run by a small host inside the app. Grounded in
[0221](0221-a-host-on-phones.md)'s host on Bare and [0275](0275-kuraa-on-ios-a-first-app.md)'s worklet, [0323](0323-the-host-on-bare-measured.md)'s
and [0327](0327-a-phone-syncs-in-the-background.md)'s measurements, and [0373](0373-files-changed-outside-committed.md)'s
commits of files changed outside the app.

**Status: decided; spiked and measured on a Mac; the notes host on the sync core built (§5 step 1) and measured (§4).**
What the spike found to do next is in *Next* below.

> The owner (2026-12-10): *"Would it be possible, and would it make sense, to build an ultra-light application that
> serves this role on top of the kuraa application platform? It would use a specialized workspace format with a custom
> interface written in native swift. It should be extremely lightweight and open extremely quickly. It should build on
> top of the kuraa system without implementing most of it."* The role: the ultra-fast note-taking app the owner used
> for years, now unmaintained (one box to search or make a note, every note searched as you type, plain text files).
> Then: *"We definitely need a minimal host in the app itself. Live co-editing isn't needed."* And: *"The two apps, as
> separate devices, could be peers, no? The swift app should store its files separately from the Kuraa baseline app."*

## 1. What is decided

- **Its name is Kuraa Notes** (the owner's, 2026-12-11): on the Mac and the iPhone, and for the App Store, its own and
  not the name of the app it follows.
- **An app of its own, in Swift.** macOS first. Its window is native (SwiftUI and AppKit), with no web view, so that it
  opens as fast as a native app does.
- **The app owns its folder.** The notes are text files in a folder: one note to a file, its title the file's name.
  The app reads them all into memory at start, searches them there as each key is typed, writes a note back a moment
  after typing stops, and watches the folder (FSEvents) for files that change under it. Nothing it shows waits for
  the host.
- **A minimal host in the app.** Kuraa's host, cut down to syncing one workspace, runs in a Bare worklet (bare-kit, as on
  iOS, 0275), started once the window is up. It commits what the app writes (the host's commit of a file changed outside,
  `outsideCommitMs`, two seconds after its last change, 0373), syncs with the workspace's other devices, and writes what
  they made into the folder, which the app sees by watching it. Its peer layer, policy, gate and history are Kuraa's
  own, not a copy: the notes app syncs with Kuraa exactly as two Kuraas do. Rooms, live co-editing, the page, the HTTP
  server, renders and components are left out, but for the formats its notes need (§2).
- **Its own folder and keys: a device of its own.** The notes app keeps its notes and its data (its person or device
  keys, its DHT nodes, its relay key) in folders of its own, never Kuraa's `~/.kuraa`. With Kuraa on the same computer,
  the two are two devices of the workspace, peers like any other two; Kuraa holds its own copy, in its own folder. Two
  hosts never work in one folder.
- **An ordinary Kuraa workspace.** The notes' workspace is a Kuraa workspace like any other (a git repository of text
  files with its `.kuraa/`), so Kuraa opens it too: the notes are searched, linked and kept in Kuraa as well. No format of
  its own is made for it; what the notes app needs of its workspace (a flat folder of `.md`) is a way of using one.

## 2. Merging stays the formats'

A second host raises the question of merges, which must come out the same on every device ([merging.ts](../../packages/host/src/merging.ts):
*two devices merging the same commits make the same commit*), and which go by each file's document type. The owner
(2026-12-10): *"I don't want to make merging more complicated. … Should merge instructions be part of formats
themselves? I don't want formats pulled into the core."* They are already, and stay so:

- **A format carries its own merge.** The kernel's `DocumentType` has an optional `merge`; Pandoc Markdown's (by
  blocks, then words, with conflict blocks, 0247) is `format-pandoc`'s own code. The core knows only the kernel's merge
  by lines, for a type that gives none.
- **The core is given its types; it holds no format.** The sync core (§5, step 1) merges with the types its host hands
  it, as merging is handed them now (`IntegratorPort.mergeTypes()`). A host is the core and the formats it loads, each a
  component: Kuraa's host all of them, the notes host only what its notes need. Merging itself does not change.
- **The same code, so the same merge.** Two hosts with the same format merge alike, as two Kuraas do: they run one
  format's code, kept in step by the formats' and the protocol's versions. Nothing compares one host's merges with
  another's.
- **A host without a format's merge does not merge.** A format whose merge is not the kernel's lines says so as a name in
  `.kuraa/format.json` ([0208](0208-what-a-kuraa-must-know.md)), as a component says what an older Kuraa would misread
  (`format-pandoc:…`, its name chosen with the step). A host that does not know a name there pauses saving, and bringing
  work in begins by asking whether it may write (`integrate`'s `requireWritable`): it brings nothing in, merged or
  fast-forwarded, until it has the format, and so never merges a file other than as the others would. 0208's rule, used
  for one thing more.
- **The notes host loads the Markdown format.** Its notes stay ordinary `.md` documents, edited in Kuraa as any: the
  notes host loads `format-pandoc` as Kuraa's host does, a component, not a part of the core. (The other way, notes
  merged by lines alone and the host carrying no format, would make them plain `.txt` files, which Kuraa shows as text,
  not as documents.) What that format adds to the notes host is to be measured: in the spike's bundle `format-pandoc`
  is 130 kB and `yaml` 269 kB, its parser to be counted.
- **A notes workspace holds Markdown alone, in Kuraa too.** The owner (2026-12-10): *"The notes app implements
  literally just markdown. There's no need for anything else. If the full Kuraa app is browsing a notes workspace, this
  constraint can be imposed there too."* A 0208 name stands for the whole workspace, not for the files it concerns, and
  a host writes the names of what it may write as it opens a workspace, before it writes any of it. So a component on in
  Kuraa, and never used, would lock the notes host out the moment a component declares a name. A notes workspace says it
  is one (in `.kuraa/workspace.json`, its kind), and Kuraa, opening it, has nothing on there but the Markdown format, and
  offers nothing else to turn on: it then writes no name the notes host does not know. 0208 is not changed for it.
  *Amended (2026-12-10, the owner choosing it, §5 step 2):* the kind is a 0208 name itself, `kuraa-notes`, in
  `.kuraa/format.json`, not a field of `.kuraa/workspace.json`, which a Kuraa from before reads nothing of: such a Kuraa
  would read a notes workspace's files by all of its types (an `.Rmd` as a document, merged by blocks, where the notes
  host merges it by lines), and the name makes it pause saving there instead, and there alone.

## 3. The spike

What was built to measure it, in this branch:

- **[packages/host-bare/src/notes.ts](../../packages/host-bare/src/notes.ts)**: the notes host, a `notes.bundle` from the
  host's Bare build ([build.mjs](../../packages/host-bare/build.mjs)). One workspace, `startHost` with `listens: false`
  (no port), no components, peers on. It joins a workspace by an invite link (`KURAA_INVITE`) where the folder is not
  there yet, else makes a workspace of the folder where it is not one yet (the app may have made the folder and its first
  notes before its host first ran). It keeps its person, DHT nodes and relay key in `KURAA_NOTES_DATA`
  (`KURAA_PERSON`, `KURAA_DHT_NODES`, `KURAA_RELAY_KEY`, which otherwise default to `~/.kuraa`, Kuraa's). On Bare's
  channel to the app, a JSON object a line: `{ready, ms, memory}`, `{status: {devices, online}}` as its devices come and
  go, `{invite}` when asked, `{log}`, `{failed}`; from the app, `{"invite":{"hours":N}}` and `{"close":true}`.
- **[apps/notes-mac/](../../apps/notes-mac/)**: the app, a Swift package (`swift build -c release`), with bare-kit-swift
  pinned as the iOS app pins it (2.5.1, whose Bare the addons are built for). A search-or-create box (Return opens the
  note of that title, or makes it; ↑ ↓ move through the list; ⌘L comes back to the box; Esc leaves the note), the
  notes holding every word typed, the chosen note's text under them, and a line saying how syncing stands. Run it with
  `KURAA_NOTES_BUNDLES=<repo>/packages/host-bare/dist` (else it does not sync), `KURAA_NOTES_DIR` and `KURAA_NOTES_DATA`
  (default: `~/Library/Application Support/Kuraa Notes/`), and `KURAA_INVITE` to join a workspace.
- **[apps/notes-mac/scripts/sync-check.mjs](../../apps/notes-mac/scripts/sync-check.mjs)**: a Kuraa host under Node
  (`pnpm host --dir`) and the notes host under Bare on this one computer, each with keys of its own, files written
  straight into each folder as the app writes them; how long each takes to reach the other, and the same note changed in
  both at once. `NO_DHT=1`: the DHT pointed nowhere, so only the local network's discovery (0050) connects them.
- **[packages/host-bare/src/sync-floor-probe.ts](../../packages/host-bare/src/sync-floor-probe.ts)**: the floor under a
  sync-only host, the sync stack with nothing of the host's own: libgit2's thread, a repository's status, the folder
  watched (chokidar), a workspace's base (Autobase on RocksDB), Hyperswarm joined on the public DHT.

## 4. Measured

On a MacBook (Apple silicon), Bare 1.39, the computer's load about 5 throughout (other chats at work), so single
timings vary; medians or ranges of three or more runs.

**The notes host, under Bare's own runtime:**

| | |
|---|---:|
| `notes.bundle` (the full host's `host.bundle`: 15.3 MB; the phone's: 20.3 MB) | 14.9 MB |
| ready, from the process started, a workspace already there | 400–540 ms |
| … of which the host's own start, from its first line | 150–210 ms |
| ready, the first start (the workspace made, its base, the person's keys) | 7.4 s |
| memory, the most the process held (Bare running nothing: 18 MB) | 145 MB |
| … the JavaScript heap used, and outside it | 51 MB, 18 MB |

**What a sync-only host could be** (the floor probe): its bundle 3.6 MB, of which 1.7 MB is JavaScript (hypercore,
Autobase, hypercore-storage, HyperDHT, chokidar, hyperbee, the rest small); 70–74 MB as the process says its own
resident size (`process.memoryUsage()`), the most it held 104–110 MB as the system counts it (*corrected below*); the
heap used, 17–18 MB. The notes host's 13 MB of JavaScript is mostly what it never uses: PDF.js (3.9 MB), zod (0.8),
pdf-lib and its fonts (0.8), OPAQUE (0.4), Yjs and Hocuspocus, PostCSS, the HTTP server, the hub, the formats. They come
in because `@kuraa-writer/host`'s one entry, and `Host` itself, import them.

**Syncing with Kuraa on the same Mac** (sync-check.mjs; the notes host joining a Kuraa host's workspace by an invite
link):

| | DHT and local network | local network alone |
|---|---:|---:|
| joined: Kuraa's note in the notes folder, after Kuraa's host was up | 1.0 s | 6.8 s |
| a new note, notes → Kuraa, the first (they were still connecting) | 6.0–6.6 s | 2.4 s |
| a change, once connected, either way | 2.4 s | 2.4 s |
| one note changed in both at once (its first line in one, its last in the other) | merged, the same in both, 2.6–2.8 s | the same |

Of each 2.4 s, two seconds is the host waiting for typing to stop (`outsideCommitMs`); the sync itself is about 0.4 s.

**The app** (release build, the V8 BareKit):

| | |
|---|---:|
| the app's own code | 0.4 MB |
| BareKit's framework (V8): both architectures; Apple silicon alone; that compressed | 89 MB; 46 MB; 16 MB |
| BareKit's framework (JavaScriptCore, the system's engine): both architectures | 3.2 MB |
| first frame, from the process started: no notes | about 200 ms |
| … 5,000 notes (20 MB of text), read on every core | 360–465 ms (cold: 849 ms) |
| … of which reading them | 130–240 ms |
| memory, the most the process held: no host, no notes; 5,000 notes | 26 MB; 68 MB |
| … with the host: one note; 5,000 notes | 164 MB; 237 MB |
| the host ready, from the worklet started (5,000 notes: the first start, its first commit) | 425–575 ms (3.8 s) |
| a worklet running a script of three lines: ready, and the app's memory | 113 ms, 40 MB |

**The notes host on the sync core** (§5 step 1's end), under Bare's runtime, against the whole host's above:

| | the whole host | on the sync core |
|---|---:|---:|
| `notes.bundle` | 14.9 MB | 6.4 MB |
| … of which JavaScript | 13.2 MB | 4.5 MB |
| ready, from the process started, a workspace already there | 400–540 ms | 350–355 ms |
| … of which the host's own start, from its first line | 150–210 ms | 117–119 ms |
| memory, the most the process held | 145 MB | 134–135 MB |
| … the JavaScript heap used, at ready | 51 MB | 31 MB |

Ready, it holds 93 MB; the rest comes after, in its first half-minute of syncing (about 40 MB), which is the next
thing to find (§5, after step 2).

*Corrected (2026-12-10), the next thing found:* nothing comes after. The 93 MB at ready is the process's own account
(`process.memoryUsage().rss`), the 134 the most it held as the system counts it, and the two differ by some 30 MB at
any moment; the floor's 70–74 was the first kind, so the aim set by it (70–90) was 30 MB too low. Counted alike (`ps`,
every half second), the notes host holds 127 MB within a second of being ready and 128–130 MB for half a minute,
until V8 gives back heap it had kept (its heap 40 MB in all, 27–33 used; then 29), and 110 MB after; the floor, 104 MB.
Most of it is outside the JavaScript heap, and most of what the notes host held above the floor was **libgit2's
thread** (0266): a second V8 of its own, there to keep the host's thread free for live editing and the page, of which
the notes host has neither. And V8 keeps a larger heap than it needs, which BareKit can trade for speed
(`Worklet.optimizeForMemory`). Measured in a BareKit worklet as the app runs the host (the engines' probe, V8), by the
process's footprint (`phys_footprint`, compressed pages counted: iOS's measure, and steady where the computer is short
of memory, where a resident size is not), the workspace there already, three runs each:

| | the most held | after 35 s | ready |
|---|---:|---:|---:|
| a worklet running a script of three lines | 15 MB | | |
| the notes host, libgit2 on its own thread (as built until now) | 96 MB | 83 MB | 118 ms |
| … V8 set to keep less (`optimizeForMemory`) | 72 MB | 67 MB | 182 ms |
| the notes host, libgit2 on the host's thread | 70–71 MB | 59–60 MB | 124–375 ms |
| … V8 set to keep less: **as built now** | 54–55 MB | 51–52 MB | 182–295 ms |

So the notes entry runs libgit2 on the host's thread unless the app asks for its thread (`KURAA_GIT_THREAD=1`;
`packages/host-bare/build.mjs`), and the app sets V8 to keep less before it starts the worklet (`Host.swift`). A notes
workspace's git calls (a status, a commit, a merge of a note) take milliseconds, and the host's thread has nothing else
that waits on them but the peers' messages and the app's. *Amended (2026-12-10, reviewed):* but its long calls
(housekeeping every so many commits, a pack made for a device fetching, a zip) take seconds on a large workspace, and held
that thread meanwhile: they go to a thread started for them and let go after 30 s idle (`KURAA_GIT_THREAD=long`, the
notes entry's default; `longOnThread` in `repositoryThreaded.ts`), so the second V8 is there only while one runs; a
pack taken in and an unpack stay in place (a quarantine's repository, a piece at a time). Where no worker starts
(JavaScriptCore, below), they are made in place, as the rest. Syncing with Kuraa as before (sync-check.mjs: 2.4 s a change, one note
changed in both merged alike). Left in the 52 MB beyond the worklet's 15: the JavaScript heap (about 25 MB used),
RocksDB, Hyperswarm, libgit2 and the bundle's code.

Of its 4.5 MB of JavaScript, about 3 MB was thought the Markdown format's (KaTeX, the kernel's entry): *corrected
(2026-12-10)*, read from esbuild's account of the bundle (`notes.meta.json`, which the build now writes beside each),
KaTeX and `any-ascii` are not in it at all, and the format is about 0.8 MB of the 4.46: `yaml` 263 kB, micromark and
mdast about 230, `format-pandoc`'s own code about 130, `prosemirror-model` 81, `date-fns` 16. Without any format
(`types: []`, a build to measure by alone), the notes host holds 48 MB at most against 52, 43 after 35 s against 47: the
most a lighter format could save is 4 MB. **A lighter format is not made.** The notes host parses a note at each commit
(its message names the headings changed, `describeEdit`, as Kuraa's does) and at each merge of one changed on both
devices, so it would be loaded at the first note written whatever loaded it; and one that is lighter would have to
merge as Pandoc Markdown's does to the byte, or the two hosts would make differing merges of one note (§2), which is
the format's whole weight.

What was larger was the peer layer's libraries, in whole where it uses a part: **zod**, 817 kB, the largest module,
every locale and JSON Schema both ways with it, as the peer layer took zod's `z` (`import { z } from 'zod'`), an object
holding the whole of it, which no bundle can leave out of; a namespace import (`import * as z`), the same functions,
lets esbuild keep what is used, 217 kB. And **semver**, 73 kB, of which the peer layer calls two functions (`valid`,
`compare`), now taken by their files: 19 kB. Lint refuses the whole forms in `peers/` (`eslint.config.js`). The notes
host's JavaScript 4.46 → 3.80 MB, `notes.bundle` 6.4 → 5.8 MB; its footprint, main's build and this one in turn (the
first round, making the workspace, left out), three runs each:

| | the most held | the median, 15–35 s |
|---|---:|---:|
| zod and semver whole | 53–54 MB | 52–53 MB |
| **zod and semver by what is used** | 48–50 MB | 47–49 MB |

Kuraa's own host takes zod's `z` in many places beside the peer layer, so it keeps the whole of zod as before. Syncing
with Kuraa (sync-check.mjs, `NO_DHT=1`) as before: joined in 0.6 s, each change in about 2.4 s, one note changed in
both merged alike.

So the window opens at once (the host starts after it, and nothing waits for it), syncing works as between two Kuraas,
and two apps on one computer find each other with or without the internet. What is not light yet is the host: it is
most of the app's memory, and BareKit's V8 is most of its download.

## 5. Next

In this order, each its own step:

1. **A sync core apart from `Host`.** Sync, policy and history, merging with the types its host gives it (§2), and no
   format of its own. The peer layer (`packages/host/src/peers/`, 22,000 lines) reaches `Host` in few places:
   `peers.ts` takes `serial`, `bringSpace`, `bringBranch`, `mergeSignature`, `committedAt` and `git` of it, and
   `NotBrought`, `WaitingForPolicy` and `describeOutcome` from `host.ts`; `rooms.ts` is live editing (left out); types
   from `@kuraa-writer/session/server` (`RunRecord`, `PresenceUser`) and `@kuraa-writer/page-kit` (`Publications`),
   `ownerOf` from `@kuraa-writer/feature-kit`, device data from `@kuraa-writer/host-kit`. Those as an interface the
   peer layer is given, `Host` one of its implementations and a small notes host another, with an entry of its own that
   imports nothing else. Aim: a bundle near the floor's (3–4 MB, and the Markdown format's) and the host's memory near
   70–90 MB, not 145. Split one module at a time, each merged on its own, as the host's other splits have been. Measured
   (esbuild's account of what `peers/peers.ts` brings in, before minifying: 17.0 MB, 1,567 modules), in this order:

   1. **The peer layer takes nothing from `host.ts` but its type.** `peers.ts` imports `NotBrought`, `WaitingForPolicy`
      and `describeOutcome` from `host.ts`, which only passes them on from `merging.ts` and `integrate.ts`; through
      `host.ts` come the formats (PDF.js), the session server, the HTTP server, the hub, the drawing checker. From
      where they are made: 17.0 → 7.1 MB (884 modules). **Built**, and kept by lint: in `peers/`, an import of
      `../host.js` other than its type is refused (`@typescript-eslint/no-restricted-imports`, `allowTypeImports`).
   2. **Live editing given to the peer layer, not imported by it.** `rooms.ts` (0077) brings the session server, Yjs,
      y-prosemirror, ProseMirror, Hocuspocus and crossws (about 1.2 MB): the host gives the peer layer its rooms, a
      host without rooms none. **Built**: the peer layer declares what it asks of them (`PeerRooms`: links coming and
      going, room messages, the devices in a session of a path, closing) and takes a maker of them; the host makes its
      `Rooms` so and keeps them as `Host.peerRooms`, where its own callers find them (they asked `peers.rooms`). Step 1
      had `describeOutcome` from `integrate.ts`, which brings the rooms' records and the session server with it: it is
      `merging.ts`'s now, beside the `MergeOutcome` it describes. 7.1 → 5.8 MB (811 modules), none of Yjs, the session
      server, ProseMirror or Hocuspocus; lint refuses a value import of `rooms.ts`, `integrate.ts` or
      `@kuraa-writer/session/server` in `peers/` but in `rooms.ts`.
   3. **`ownerOf` in the kernel**, the core's rule for a person's own files, now the feature kit's; and the kernel taken
      by what the peer layer uses of it, not its one entry, which brings `filenames.ts` and with it `any-ascii` and
      `date-fns` (about 1.1 MB). **Built**: `ownerOf` and `OWN_NAME` are `references.ts`'s, beside the kernel's other
      rules for paths, and the feature kit gives them on as before (its declarations unchanged but for where they come
      from); the kernel has parts of its own to be taken by (`@kuraa-writer/kernel/signed`, `/references`,
      `/semantics`, `/merge`), which the kits' declarations take in as they take its entry. The peer layer and
      `merging.ts` take it so, and the peer layer takes nothing of the feature kit; lint refuses a value import of the
      kernel's entry in either, and of the feature kit in `peers/`. Nothing lighter yet (5.8 MB, 811 modules): the
      entry still comes through `settings.ts` → `runner.ts` and the run kit, and through the host kit (device data,
      `featureFiles.ts`, `render-downloads.ts`), which steps 4 and 5 take out.
   4. **Settings without the runner, merging without all of the host kit.** `peers/config.ts` → `settings.ts` →
      `runner.ts` and the run kit; `integrate.ts` takes two file names of `@kuraa-writer/host-kit`, whose entry brings
      its credentials. **Built**: the peer layer took of the settings only the longest name a device may have
      (`DEVICE_NAME_MAX`), which is the identity's now (`peers/config.ts`, where a device's name is made safe), the
      settings checking a name by it; and since step 2 it is `merging.ts` → `featureFiles.ts`, not `integrate.ts`,
      that takes the workspace's file names, from the feature kit now, where they are made. 5.8 → 5.6 MB (797
      modules), none of the runner, the run kit, its tools or the render downloads; lint refuses a value import of
      `settings.ts` in `peers/`, and of the host kit in `merging.ts` and `featureFiles.ts`. The host kit, and with it
      the kernel's entry (`any-ascii`, `date-fns`), comes now through device data alone (step 5).
   5. **Device data (0319)**, a service components are offered, carried on a channel the core gives, not built into
      the peer layer. **Built**: the channel is the peer layer's (`peers/data.ts`): the refs under `refs/kuraa/data/`,
      said beside the branches and fetched apart, messages on a link's data channel, and what it knows of the devices
      (`DataChannel`); it declares what it asks of what goes on it (`PeerData`: whether a device has data this one
      lacks, taking what was fetched, a message come, a document opened, a device gone, closing), and is given a maker
      of it, as it is given its rooms (step 2). Device data is the host's (`deviceData.ts`, beside its shelves), made
      from the channel as syncing starts, its components' shelves joined to it then and let go of as it closes. What
      components are given (`WorkspaceContext.deviceData`, the host kit's) is unchanged. 5.6 → 4.3 MB (469 modules),
      none of the host kit, the kernel's entry, `any-ascii` or `date-fns`; lint refuses a value import of
      `deviceData.ts` or the host kit in `peers/`. Left: the budget (`budget.ts`: the feature kit's budgets and the
      platform kit's device facts, about 120 kB), zod and `fflate` (`repositoryLibgit.ts`, the host's git).
   6. **The host as an interface the peer layer is given** (what `peers.ts` takes of `Host` now), and a lint rule on
      `peers/` refusing the imports the steps above took out, so that none comes back unseen. **Built**: `SyncHost`
      (`peers/sync-host.ts`) says what the peer layer asks of a host, each member typed for what it uses (of the
      spaces, the budget and the runner only what it calls; the runner left out by a host that runs nothing), and
      `Peers` is given one; `Host` is one as it is. The core's paces (`paced`, `SAVING_BATTERY`) are `paces.ts`'s,
      which the budget gives on, so the peer layer reads them without the budget and with it the platform kit. Lint
      now refuses `host.ts` in `peers/` but in `rooms.ts` (the host's live editing, kept there), its type too, and a
      value import of the budget; each step's other refusals stand. 4.3 → 4.2 MB (466 modules).

   So the sync core: 17.0 → 4.2 MB, 1,567 → 466 modules. Of what is left beside the peer layer's own (1.0 MB) and the
   peer stack (Hypercore, Autobase, HyperDHT and theirs, about 1.7 MB): zod (0.85 MB), which the policy reads by;
   `fflate` (`repositoryLibgit.ts`, the host's git); and the feature kit (75 kB), through `merging.ts` →
   `featureFiles.ts`, which merges `.kuraa/features.json` and `.kuraa/companions.json` as JSON, Kuraa's workspace
   files, which a notes host could give as a merge of its own. Then the notes host on the sync core, measured again.
   zod is left for then.

   **The notes host on the sync core: built** (§4, *the notes host on the sync core*). `NotesHost`
   ([packages/host/src/notes-host.ts](../../packages/host/src/notes-host.ts), `@kuraa-writer/host/notes`) is a
   `SyncHost` of its own beside `Host`: its repository, the types it is given (the app gives Markdown, `NOTES_TYPES`),
   its merge signature made from them, the workspace's spaces read but none brought, the committer, a watcher of the
   folder; it commits what the app wrote there (`outsideCommitMs`), and brings in what other devices made. No rooms, no
   device data, no components, no runner, no port, no hub. Two hosts, one merge: what was `integrate.ts`'s merging of
   work coming in, the gate's judging of both sides with it, is `merging.ts`'s (`mergeJudged`, `remakeMergeTree`),
   which `Integrator` and the notes host both call, so that the two cannot merge differently. To keep `host.ts` out of
   it, three small moves: `TypeRegistry` is the kernel's part of its own (`@kuraa-writer/kernel/registry`), a file not
   kept by a commit read by `not-kept.ts`, and a site's name by `sites.ts` (joining → `syncGit.ts` → `credentialed.ts`
   took the whole host through it). Lint refuses, in `notes-host.ts`, a value import of `host.ts`, the host's entry,
   `integrate.ts`, `deviceData.ts`, `settings.ts`, the budget, the session server and the host, run and feature kits,
   and the kernel's entry. Tried: in `notes-host.test.ts`, Kuraa on a notes workspace and the notes host, joined by an
   invite on a test DHT, have one merge signature, sync both ways, and merge one note changed in both by its blocks into
   one history; and, under Bare, `sync-check.mjs` as in §4, the same.
2. **The guards, before the notes host carries less than Kuraa's** (§2). Until then it is the whole host and knows every
   name, so nothing needs guarding; from the first notes host without some part, both must be there. A format's merge
   said in `.kuraa/format.json`: Pandoc Markdown's name, written by every host that has the format into each workspace
   it may change, as 0208's names are, the merge version moved if merging must read it. And a notes workspace's kind,
   with Kuraa turning on nothing there but the Markdown format.

   *Amended (2026-12-10), the owner choosing it:* the kind alone, for now. Of the formats only Pandoc Markdown, and the
   dialects made of it (R Markdown), merge their own way, and the notes host loads the Markdown format, so it merges a
   `.md` as Kuraa does; the format's name, written into every workspace, would have every Kuraa up to 0.26 pause saving
   in every one until updated, against a host without the Markdown format that there is not. It is written once there
   is one. **Built**: `kuraa-notes` is a core name (`workspaceFormat.ts`, `NOTES`), every Kuraa from now on knows it, and
   it is written only where a notes workspace is made (`initWorkspace(…, { notes: true })`, the notes app's). A host
   finding it as it starts (`startHost`) opens the workspace as one (`HostOptions.notes`): the types it holds alone
   (`NOTES_TYPES`, Markdown; no shown type) and no feature, whatever it was given, so the client, which offers new files
   by the host's types and reads each file's type from it, offers nothing else, and the workspace's components list is
   empty. A host that opened a workspace as any other, finding the name come into it, does not know it, and pauses
   saving there until the workspace is opened again. Differing types between devices were already safe (merging.ts:
   devices whose merge signatures differ do not both make merges, 0038); the kind keeps Kuraa's signature there the
   notes host's, so that both may.
   *Next, from the notes host measured (§4):* where its memory goes once it is ready (**done**, §4's correction: the
   most held 96 → 55 MB in the app's worklet, by libgit2 on the host's thread and V8 set to keep less); the Markdown
   format lighter where the notes host loads it (**not made**, §4: it is 0.8 MB, not 3, at most 4 MB of memory, needed
   at each commit, and a lighter one would have to merge alike to the byte); zod, the policy's (**done**, §4: taken by
   what is used, 817 → 217 kB, and semver likewise; 53 → 49 MB at most). And spaces: a notes host brings in none
   (`bringSpace` says not brought), which is right while notes workspaces have none, and a question if one is made.
3. **BareKit on JavaScriptCore.** Its framework is 3.2 MB against V8's 89 MB. In the spike it ran nothing, not even the
   three-line script (no line on the channel, no exit, the app's memory up to 200 MB), where V8's ran it at once: whether
   that is how the spike starts it, a fault in bare-kit 2.5.1's JavaScriptCore build on macOS, or the addons (built for
   Bare's V8) is to be found out. If it runs, the app's download goes from about 50 MB to about 10.

   *Found out (2026-12-10), with a probe of the two engines
   ([apps/notes-mac/probe](../../apps/notes-mac/probe/Package.swift): a worklet started with a script or a bundle, what
   it says on its channel, the process's memory):* **not yet: three faults, none of them Kuraa's, one of which only
   Bare's JavaScriptCore layer can mend.**
   - **The engine runs.** A three-line script says its line in 3 ms, the process holding 31 MB. What ran nothing in the
     spike was most likely the script: `BareKit.IPC`, which is not there, where it is `Bare.IPC`; Bare aborts on an
     error left uncaught, and under BareKit says nothing of it (not on stderr, not in the system's log), so a script's
     mistake and an engine's fault look the same. The probe's V8 build aborted on the same script alike.
   - **The notes host's bundle evaluates as quickly as under V8:** 169 ms, warm, and the host at its first git call by
     300 ms. Every native addon on Bare's own API loads (sodium, udx, RocksDB, fs-native-extensions, quickbit,
     simdle).
   - **No threads.** `bare-worker` makes a broadcast channel as it loads, on a SharedArrayBuffer, and Bare's
     JavaScriptCore layer ([libjsc](https://github.com/holepunchto/libjsc)) has none (`Unsupported operation`): no
     worker starts, and since the host imported `node:worker_threads` as it loaded, nothing of it ran. Mended here: under
     Bare the build gives `node:worker_threads` as a module that loads `bare-worker` when first used
     (`packages/host-bare/build.mjs`, `lazyWorkers`), so that a host there with libgit2 on the host's thread
     (`KURAA_GIT_THREAD=0`) never loads it. The notes host needs no thread of its own. *Corrected (2026-12-10,
     reviewed):* it still loaded it, at start: fflate (zips) asks for `worker_threads` as it loads, by a require of its
     own (`createRequire`), past `lazyWorkers`. The build now takes fflate's browser build (`fflateBrowser`), which asks
     for a worker only in the asynchronous calls the host never makes.
   - **es-git does not load** (Node-API, by napi-rs), for two faults of libjsc's, as it is on its main branch
     (2026-12-10), not only in bare-kit 2.5.1's. A class it defines (`js_define_class`) keeps `Object.prototype` as its
     `prototype`, its methods on an object of its own between the constructor and `Function.prototype`; napi-rs makes
     each iterator class's prototype inherit `Iterator.prototype` (`Object.setPrototypeOf`), which `Object.prototype`
     refuses (`Cannot set prototype of immutable prototype object`). That one can be stepped around: with no global
     `Iterator` while the addon loads, napi-rs leaves it out (tried; es-git's iterators stay iterable, without the
     iterator helpers, which the host does not call on them). The other cannot: libjsc's `js_define_properties` makes
     no getter or setter, and fails on any property with one (`Failed to register class DiffStats`); es-git's classes
     have many. Without libgit2 the host opens no workspace (0346).

   So JavaScriptCore waits on libjsc: accessors in `js_define_properties` (made through `Object.defineProperty`), and a
   class's own `prototype` in `js_define_class`. Until then V8 (46 MB for Apple silicon alone, 16 MB compressed). Then:
   the probe again against the bare-kit-swift that carries the fix, the `Iterator` step-around if napi-rs still needs
   it, and the notes host's memory measured under each engine.
4. **A cache of the notes.** *Built (2026-12-10).* All the notes kept in one file in the app's data (`notes.cache`,
   NoteCache.swift: the folder's path, then each note's file name, date and text), read at start in place of the
   folder, then checked against it apart from the window: each note whose file's date or size differs read again (not
   one being typed in), one whose file is gone let go, one new to the folder added; where the folder cannot be listed,
   nothing is let go. A cache of another folder, or unreadable, is passed over and the folder read as before: the
   folder is the notes, the cache only a quicker way to them. It is written within 30 s of a change (not at each key),
   as the app goes behind others (its hotkey), and as it quits, one write at a time, in place of the last whole.
   Measured on 5,000 notes (20 MB), warm: the notes read in about 35 ms in place of 90 (listing them with their dates
   alone takes 30, reading 50, folding them for search 26, on every core); the first frame 395 → 325 ms, of which the
   window itself takes 155. A list of 5,000 rows costs SwiftUI about 45 ms more than one of 200: left as it is. Not
   measured: a cold disk (after a restart, 849 ms before), where one file read in place of 5,000 should count most;
   that needs `purge`, which needs root. Tried: a note edited, one deleted and one added while the app was closed are
   each found by the check and kept in the next cache; the start after reads none again.
5. **An edit and an incoming change at once.** *Built (2026-12-10).* The app writes a note whole, through the host
   (`{save: {path, base, text}}`, `base` the text it last read): where the file has moved on since (another device's
   change brought in, an editor's), the host merges the two by the note's type, as a commit's merge would
   (`NotesHost.save`), writes the result and says it (`{saved}`), and the app takes it where nothing was typed since.
   One save of a file at a time; a failed one tried again; with no host, the app writes as before. The app is told of a
   file changed (`{changed}`) only for what other devices made, never its own saves. Before a change is brought in, the
   notes the app wrote and the incoming work touches are committed first, each by itself.
6. **A device of its person.** *Built (2026-12-10).* The notes app starts as an identity of its own (named as the
   Mac's user), so that it makes and syncs notes at once, with nothing to sign in to. Sync › *Make This One of Your
   Devices…* makes it one of its person's devices as any device of theirs is (0454): it shows three words, typed in
   Kuraa on the device holding their identity (Settings › You › Add a device…), which vouches for a signing key made
   for the request (`askToBeYours`, the notes host's; the words shown once the offer can be found). None of the hub's
   identity part was needed: the device's half of 0454 is person.ts's (`requestKey`, `keepVouched`) and pairing's,
   and the notes host has the peer layer, which is all the rest asks of it. What the notes app's own identity owned
   is handed to theirs first, while its key is still here: the workspace's owner's role (`makeOwner`), so that no
   workspace is left owned by an identity no device keeps. So their identity must be in the notes already (Kuraa joined
   them by Invite a Device…); where it is not, the app says so, and nothing changes. Then the app's identity is put
   aside (`person.json.replaced-…`, as 0454 does), the worklet ends and starts again with its new key, and the window's
   menu no longer offers it (its ready line says `you: {name, vouched}`). Tested: the words redeemed by Kuraa's
   answer, Ada owner, the app's identity hers, and a note written after the restart in Kuraa's folder, under her new
   key. Cost: the notes bundle 5.8 → 6.2 MB, nearly all OPAQUE's WebAssembly (434 KB), evaluated only once words are
   asked for. Not done: a person's settings (0479's *your settings* workspace) are not read by the notes app; it has
   none to show.
7. **Titles and files.** *Built (2026-12-10).* A note's menu has *Rename…*: its file renamed (refused where another note
   has the title, or a save of it is being written; a change of case alone by way of another name), what is typed in it
   saved under the new name, and the host commits the two paths together, which git and Kuraa's merge take as a move.
   The same title made on two devices at once is two adds of one file, merged from nothing (`merging.ts`, as every
   device merges): what both wrote alike once, what differs as a conflict. A conflict the merge keeps (format-pandoc's
   `:::: {.conflict}` block, each device's version, and what both started from) is shown above the note as choices, not
   as its markup (`Conflicts.swift`): *Keep this* for either version, or *Keep both*, each an edit saved and synced as any;
   a note holding one is marked ⚠︎ in the list.
8. **The app as an app.** *Built (2026-12-10):* `node apps/notes-mac/scripts/make-app.mjs`
   makes `apps/notes-mac/dist/Kuraa Notes.app` (69 MB): the Swift build, BareKit (Apple silicon alone, as the addons
   are), the notes bundle and the 40 addons its header names, in `Contents/Resources/host`, where the app looks when
   `KURAA_NOTES_BUNDLES` is not set. Signed by this Mac's Developer ID with the hardened runtime (V8's JIT allowed:
   `entitlements.plist`), each addon first; `--notarize` sends it to Apple's notary and staples it, `--install` copies it
   to /Applications. Its icon is drawn as it is made (`scripts/icon.swift`: Kuraa's tile and pen, as lines of writing).
   **⌃⌥N** brings the notes forward from any app, the search box ready (a hot key of Carbon's, which asks no permission),
   and puts them away when they are in front; the app keeps running, syncing, with its window closed, opened again by the
   key or its Dock icon (`HotKey.swift`). Other keys, or none, are chosen in *Settings…* (⌘,), by typing them
   (with ⌘, ⌃ or ⌥; Esc leaves them as they were), kept in the app's defaults; keys another app holds are refused, in
   words, and the keys before kept, and the window's hint names the keys chosen.

   It is an app as others are, its icon in the Dock and its menus in the menu bar, with no icon of its own there (the
   owner's choice, 2026-12-11, in place of their first, 2026-12-10, of an icon in the menu bar and none in the Dock):
   its window comes back by its Dock icon, its keys, or Window › Notes; how sync stands, when it last synced, and sync's
   dialogs are in its Sync menu; Settings… and Quit in its app menu. Its notes stay in its own folder by default, not one
   the person sees (the owner's choice, 2026-12-10). `KURAA_NOTES_BACKGROUND=1` starts it without coming forward (and
   without the key, or a Dock icon), for scripted runs: a run that came forward once took what the person was typing in
   another app.

   **Sync from the window** (its Sync menu, and the window's foot): *Invite a Device…* shows an invite link to these notes
   (one device, 24 hours), for Kuraa's File › Add a workspace… › Join from an invite link, or another notes app; *Join a
   Workspace…* joins one by its link, the notes here carried into it: the host stopped (what was typed saved and committed
   first), the folder set aside beside it ("Notes before joining …", kept), the workspace joined where it was, each note set
   aside added (one of the same name and other text beside it, "… (this Mac)"), committed and synced. A join that fails
   puts the folder back. Only a notes workspace can be joined (the notes host refuses others), and Kuraa makes one only
   by joining a notes app's, so the way between the two is the notes app's invite. The app's person is named as the Mac's
   user (`NSFullUserName`), not yet one of their devices (6, above).

   **When it last synced** (2026-12-10, the owner's choice of next step), on the Mac and the iPhone alike: the sync
   menus say *Last synced with Kuraa 3 minutes ago*, and the window's foot, while no other device is connected, *Other
   devices offline · synced 3 minutes ago* (*just now* within the minute it is looked at again in). It is
   [0551](0551-a-device-says-when-it-last-synced.md)'s time, the latest of its devices': when one last held all of this
   device's notes, looked at each minute while connected and as it goes, so a round in the background counts; the
   notes host says it with its status (`{status: {…, synced: {name, at}}}`). It is how a round on the phone, which the
   system starts when it judges, is seen to have come. Tried on the iPhone Simulator: with Kuraa's host stopped, the
   foot said when the two last synced.
9. **iPhone.** *Spiked (2026-12-10, the owner's choice of next step).* `node apps/notes-ios/build.mjs` builds it
   (`--run` starts it on a Simulator without Simulator.app's window; `--device`, signed with `KURAA_APPLE_TEAM`;
   `--check`, unsigned). The same shape as the Mac's: its own Swift is one file (`apps/notes-ios/App/NotesApp.swift`:
   a search field over the notes, Return making one, a note opened to edit, its conflicts above it, sync's dialogs in a
   menu), and it shares the rest with the Mac app (the notes, their cache, conflicts, the host, sync's dialogs:
   `apps/notes-mac/Sources`, with `#if os(macOS)` where the two differ). Its host is the same notes bundle, packed for
   iOS with its 40 addons made frameworks (`packages/host-bare/build.mjs --ios --notes`, into `dist/ios-notes/`: Kuraa's
   iOS app unchanged); BareKit comes as the Swift package the Mac app uses, which brings the framework both iOS apps
   pin. What differs on a phone: no FSEvents, so what the host writes of other devices' work it says (`{changed}`), and
   the app reads those notes again (the Mac reads them once more at most); and the app goes to the background, where
   the host commits what changed and lets its devices go (Bare's suspend; `NotesHost.suspend`, as Kuraa's hub does on a
   phone), says so, and the app gives the system's time back; coming back, it reaches them again (`resume`). Its folders
   are hidden, as on the Mac. Tried on an iPhone Simulator: joined a Kuraa host's notes by an invite link (Kuraa's note
   in the phone's folder), a note written there in Kuraa's (committed by the phone's identity), the second start ready
   in 510 ms, suspended when another app came forward and resumed when it came back, a note Kuraa wrote meanwhile there
   then.

   **Rounds while away** (2026-12-10), as [0327](0327-a-phone-syncs-in-the-background.md) gave Kuraa's app: going to
   the background, the app asks iOS to wake it to sync (`BGAppRefreshTask` `org.kuraa.notes.sync`, no sooner than 15
   minutes on, asked again after each round; Background App Refresh in the Info.plist). Woken, it starts the host if
   the system started the app for the round, then wakes it (bare-kit's `wakeup`, Bare's `wakeup` event) for 25
   seconds: the host resumes, waits until its devices have been heard or the time is up (`NotesHost.round`), commits,
   suspends again and says so (`{round}`), and the app gives the time back. iOS has no `BGTaskScheduler` on the
   Simulator, so `KURAA_NOTES_ROUND_AFTER=<s>` starts the same round that many seconds after the app went away, for
   trying it there. Tried so: the host suspended, a note written in Kuraa after that, the round woke the host, which
   reached Kuraa and wrote the note into the phone's folder while the app was still away, in 3.7 s (the Mac's load
   about 15). **Its icon**: the Mac's, drawn whole and opaque as iOS wants it (`icon.swift --ios`, into the project's
   asset catalog).

   **Its top row and the keyboard** (2026-12-12, the owner's): no title over the notes. The search field is the
   first thing, at the top below the usual margin, with sync's menu beside it in the same row, shown as a menu (☰), not
   as the sync arrows. The keyboard goes where typing comes next: back at the notes (the back button, or a swipe from
   the left edge), the search field takes it; a note made by the search field opens with the cursor at its top and
   the keyboard up; a note opened from the list opens with neither, to be read until it is tapped. The search field
   is the app's own, not the system's (`.searchable`), as iOS 17 lets an app put the keyboard in its own field but not
   in the system's.

   **On an iPhone** (2026-12-10, an iPhone 16 Plus, the owner's): `--device --run` builds it signed with the owner's
   team (`org.kuraa.notes`, its profile made by Xcode), installs it on the iPhone paired with the Mac and starts it
   there. Its first start: the first frame at once, the host ready 598 ms after its worklet was started (271 ms of it
   inside; the Simulator's first start about 2 s), its memory at ready as on the Simulator (rss 66 MB, V8's heap 24);
   notes typed there committed by its own identity, and the host suspended as the app went to the background. Not yet:
   joined to the owner's other devices from the phone, rounds as the system grants them there, and the dialogs tried
   by hand.

   **For TestFlight** (2026-12-10): `--archive` builds it for the App Store and exports it (`build/export/Kuraa
   Notes.ipa`), `--archive --upload` sends it to App Store Connect, as Kuraa's iPhone app goes (the same settings:
   `KURAA_APPLE_TEAM`, an App Store Connect API key to upload, `KURAA_NOTES_PROFILE` to sign by hand with a profile made
   by hand; the build number the commits to HEAD, `KURAA_NOTES_BUILD` otherwise); it carries Kuraa's privacy manifest
   (the same core, so the same reasons: file dates, the system's boot time, disk space, its settings). Signed by Xcode
   (the account signed in to it), the .ipa it exports is sent by `altool` with the API key, as a key of the Developer
   role may make no distribution profile, and a profile Xcode manages may not be named to sign by hand. Uploaded
   (2026-12-11, once the owner had made its App Store Connect record, as Kuraa Notes): 0.1 (4675), signed with their
   Apple Distribution certificate and the App Store profile Xcode made for `org.kuraa.notes`, in TestFlight once Apple
   has processed it. Since [0636](0636-kuraa-notes-released-with-kuraa.md), released with Kuraa, at its version, as a
   release of its own (`notes-v<version>`) where it changed: the Mac app notarized into it, the iPhone app to
   TestFlight.
10. **A process of its own, measured** (2026-12-10, the owner's choice of next step; the Mac's load about 7). The same
    `notes.bundle`, on a fresh folder, three rounds (alike within a few MB and 150 ms), its physical footprint
    (`footprint`, what Activity Monitor shows):

    | On a Mac (Apple silicon) | footprint | ready |
    |---|---|---|
    | the app's window alone, no host | 26 MB | — |
    | the host in a worklet in the app (as built) | 70 MB, one process (71 twenty seconds on) | 590 ms from the worklet's start (320 inside) |
    | the host a process of its own (Bare 1.39's runtime) | 62 MB, 65 twenty seconds on, beside the window's 26 | 465 ms from its start (170 inside) |

    So apart, the two hold about 90 MB against 70 together: a second runtime, and no `optimizeForMemory` (BareKit's,
    which turns on V8's lite mode among other things; Bare's runtime takes no V8 flags), which may also be why the host
    is faster to start there (lite mode runs JavaScript without V8's optimizing compiler). What it would buy: the
    window's process stays at 26 MB, and a crash in the host (a native addon's abort, as es-git's finalizer once was)
    would end the host alone, which the app could start again, where now it ends the app. What it would cost: Bare's
    runtime carried in place of BareKit's framework (47.8 MB against 46, both V8 for Apple silicon: the download about
    the same), signed as a helper with the JIT entitlements the app has now; the host's lines over a pipe in place of
    bare-kit's IPC (the host reads both already: `ipc` or standard input); and a Mac that differs from the phone, where
    iOS lets an app start no process, so the host stays a worklet there, and the two apps' shared `Host.swift` would
    start it two ways. **Decided by the owner (2026-12-10): the host stays a worklet in the app**, on the Mac as on the
    phone: one way to start it in the code the two apps share, and the 20 MB kept; a crash in a native addon is mended
    where it is, as es-git's was.

## 6. The core's changes reviewed (2026-12-10)

A review of this record's changes to the core found, and these were mended: the notes host committed what the app wrote
without the checks Kuraa's host makes of a file changed outside it (the system's own files, `.DS_Store` and the like;
files still being written; links; 50 MB; names other systems refuse; who may write where), now the same code, its host
given as `OutsideFilesHost` (`outside-files.ts`); its commit of what changed while the app was closed was unsigned, made
before the peers started (now after); it opened any folder, not only a notes workspace (`kuraa-notes`, now refused
otherwise), and said nothing when a merge stopped it (`{paused}`); its watcher heard `.git` (now skipped); its hello
offered live editing and components' data it has neither of (now room protocol 0, so no device sends it a room's
changes, and no data read or announced: `NodeOptions.rooms`, `.data`); and a host whose peers failed to start left
them open (both hosts). Lint keeps the peer layer and the notes host from loading what they take only types of
(`no-import-type-side-effects`; the host kit's subpaths, the host's entry); `MAX_FILE_BYTES` moved to `files.ts`, as
`writing.ts` brings zod's whole `z` (the notes host's JavaScript stays 3.8 MB).

## Not decided

- Whether Kuraa shows the notes' workspace in some way of its own, or as any workspace. *Settled by [0877](0877-a-notes-workspace-shown-as-the-notes-app-shows-it.md): as the notes app does, its titles its files' names and Search built in.*
