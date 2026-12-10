# 0600 · A notes app on Kuraa's sync

A second app, apart from Kuraa: a very fast notes app written in Swift. Its notes live in a Kuraa workspace and sync
between devices through Kuraa's own peer layer, run by a small host inside the app. Grounded in
[0221](0221-a-host-on-phones.md)'s host on Bare and [0275](0275-kuraa-on-ios-a-first-app.md)'s worklet, [0323](0323-the-host-on-bare-measured.md)'s
and [0327](0327-a-phone-syncs-in-the-background.md)'s measurements, and [0373](0373-files-changed-outside-committed.md)'s
commits of files changed outside the app.

**Status: decided; spiked and measured on a Mac.** What the spike found to do next is in *Next* below.

> The owner (2026-12-10): *"Would it be possible, and would it make sense, to build an ultra-light application that
> serves this role on top of the kuraa application platform? It would use a specialized workspace format with a custom
> interface written in native swift. It should be extremely lightweight and open extremely quickly. It should build on
> top of the kuraa system without implementing most of it."* The role: the ultra-fast note-taking app the owner used
> for years, now unmaintained (one box to search or make a note, every note searched as you type, plain text files).
> Then: *"We definitely need a minimal host in the app itself. Live co-editing isn't needed."* And: *"The two apps, as
> separate devices, could be peers, no? The swift app should store its files separately from the Kuraa baseline app."*

## 1. What is decided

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
  server, formats, renders and components are left out.
- **Its own folder and keys: a device of its own.** The notes app keeps its notes and its data (its person or device
  keys, its DHT nodes, its relay key) in folders of its own, never Kuraa's `~/.kuraa`. With Kuraa on the same computer,
  the two are two devices of the workspace, peers like any other two; Kuraa holds its own copy, in its own folder. Two
  hosts never work in one folder.
- **An ordinary Kuraa workspace.** The notes' workspace is a Kuraa workspace like any other (a git repository of text
  files with its `.kuraa/`), so Kuraa opens it too: the notes are searched, linked and kept in Kuraa as well. No format of
  its own is made for it; what the notes app needs of its workspace (a flat folder of `.md`) is a way of using one.

## 2. The spike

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

## 3. Measured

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
Autobase, hypercore-storage, HyperDHT, chokidar, hyperbee, the rest small); the most the process held, 70–74 MB; the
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

So the window opens at once (the host starts after it, and nothing waits for it), syncing works as between two Kuraas,
and two apps on one computer find each other with or without the internet. What is not light yet is the host: it is
most of the app's memory, and BareKit's V8 is most of its download.

## 4. Next

In this order, each its own step:

1. **A sync core apart from `Host`.** The peer layer (`packages/host/src/peers/`, 22,000 lines) reaches `Host` in few
   places: `peers.ts` takes `serial`, `bringSpace`, `bringBranch`, `mergeSignature`, `committedAt` and `git` of it, and
   `NotBrought`, `WaitingForPolicy` and `describeOutcome` from `host.ts`; `rooms.ts` is live editing (left out); types
   from `@kuraa-writer/session/server` (`RunRecord`, `PresenceUser`) and `@kuraa-writer/page-kit` (`Publications`),
   `ownerOf` from `@kuraa-writer/feature-kit`, device data from `@kuraa-writer/host-kit`. Those as an interface the
   peer layer is given, `Host` one of its implementations and a small notes host another, with an entry of its own that
   imports nothing else. Aim: a bundle near the floor's (3–4 MB) and the host's memory near 70–90 MB, not 145. Split one
   module at a time, each merged on its own, as the host's other splits have been.
2. **BareKit on JavaScriptCore.** Its framework is 3.2 MB against V8's 89 MB. In the spike it ran nothing, not even the
   three-line script (no line on the channel, no exit, the app's memory up to 200 MB), where V8's ran it at once: whether
   that is how the spike starts it, a fault in bare-kit 2.5.1's JavaScriptCore build on macOS, or the addons (built for
   Bare's V8) is to be found out. If it runs, the app's download goes from about 50 MB to about 10.
3. **A cache of the notes.** Reading 5,000 files is most of the first frame's time beyond the framework's own 200 ms:
   all the notes kept in one file in the app's data, read at start, each checked against its file's date afterwards.
4. **An edit and an incoming change at once.** The app writes a note whole. Where another device's change came into the
   file since the app last read it, and the person has typed meanwhile, the spike writes over it (saying so in its log;
   the history keeps theirs). To come: a three-way merge, by the host (it has git, and the app can tell it which version
   the edit began from) or by the app.
5. **A device of its person.** The spike joins by an invite link, as a person of its own. A notes app on the owner's
   devices should be one of their devices (Settings › You › Add a device…, 0454), which needs the identity part of the
   hub (DevicePeople, your settings, 0479) in the notes host: what that costs it is to be measured.
6. **Titles and files.** A title changed renames the file (a delete and an add to git); the same title made on two
   devices at once is two adds of one file. How each is resolved, and how the app shows a conflict git could not merge.
7. **The app as an app.** A `.app` bundle carrying the host's bundles and their addons, signed and notarized; a hotkey
   to bring it forward from anywhere; whether it stays in the menu bar.
8. **iPhone.** The same shape: BareKit is already there (0275), and background sync (0327) carries over.

## Not decided

- Its name, which is its own, not the name of the app it follows.
- Where its notes are by default: the app's own folder (the spike), or a folder the person sees (`~/Notes`, or one in
  iCloud Drive, 0103's notice then applying).
- Whether Kuraa shows the notes' workspace in some way of its own, or as any workspace.
- Whether the notes host is a process of its own (Bare's runtime, carried in the app) in place of a worklet in the app's
  process: the same code, its memory kept apart from the window's, and the app's start untouched by it either way.
