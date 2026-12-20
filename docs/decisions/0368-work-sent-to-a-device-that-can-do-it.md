---
status: done
area: apps
---
# 0368 · Work sent to a device that can do it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0972](0972-the-rest-of-the-audit-closed.md).
<!-- /made -->

> The third of the mobile architecture threads (4 December 2026). Generalises [0300](0300-renders-handed-to-where-webassembly-runs.md)
> (renders handed to where WebAssembly runs) and [0221](0221-a-host-on-phones.md)'s step 9 (what a server does for a
> phone), and revisits the hold of 22 November 2026 (a device without Podman asks a **server** to run its chunks, not
> a peer: [0099](0099-servers.md), *Not yet*). Bounded by [0011](0011-running-chunks.md), [0013](0013-run-plugins-and-sandboxing.md),
> [0018](0018-untrusted-users.md), [0019](0019-engine-and-environment-components.md), [0058](0058-shared-outputs.md),
> [0092](0092-running-code-is-a-component.md), [0107](0107-rendering-without-podman.md), [0110](0110-the-owner-reads-everything.md),
> [0263](0263-devices-sync-with-a-phone.md) and [0322](0322-a-chunks-run-controls-the-code-components.md). Beside
> the first mobile thread's record (what the platform offers a device's own page, not yet merged).

**Status: accepted; steps 1–5 built; step 6 is later decisions of their own.** The owner (2026-12-04), shown the questions at the end: *"yes, get started on all
this. It looks good."* So: work by name (C); servers, and a person's own computers for that person's other devices,
each as its operator turns it on; renders without code on for one's own devices by default; offers said and shown
first.

The owner asked for a design in which each device says what it can do (run code in Podman, render with pandoc or
Typst, and so on), and work goes to a capable device among the workspace's devices, in place of branches on what kind
of device this is: *"That covers a phone, and equally a laptop without Podman."* That follows their standing rule: a
change is for every device or for none, never for phones apart.

## The inventory

The host, the peers and the components were searched for places that branch on the platform or on a program being
there (tests and docs left out). They fall into two kinds. **Work routed or refused** by what this device has is what
this design replaces. **Platform plumbing** (paths, folders, binaries, keys) stays.

### Work routed or refused here

| Work | Where | What it branches on | What it does |
| --- | --- | --- | --- |
| **Render** | `host/src/renders.ts:286` `route()`, `:277` `engineUnavailable` | a renderer that can make the format here; the setting *Render where code runs*; a renderer that prefers an engine (LaTeX); `runner.enabled`; the environment's `available` | the renderer, or the engine where code runs, or a reason why not (`info().unavailable`) |
| | `render-pandoc/src/index.ts:95–117`, `programs.ts:30,94,104` | `ctx.webAssembly` (a render page there) and its `programs` | jobs to the page, or pandoc/Typst run in the host; a missing program gives `needs` (a download) or `NO_TYPST_HERE` |
| | `render-pandoc/src/render.ts:250` | Typst there or not; Podman there for LaTeX | a PDF refused; LaTeX swapped for Typst, with a note |
| | `engine-r/src/render.ts:64–72` | LaTeX among the tools | `needs` a download, or no LaTeX, saying why |
| | `host/src/render-downloads.ts:26–54`, `host-bare/src/phone.ts:112` | downloads refused (iOS: 0291) | a program shown as unavailable, never offered |
| | `host/src/publications.ts:47` | `renderer.unavailable('html')` | a published page refused |
| | `preview/src/PreviewPanel.vue:295–326`, `compile/src/CompilePanel.vue:438` | `info.unavailable` | Render and Compile turned off, the reason shown |
| **Run code** | `host/src/http.ts:214,300–311` | `runner.enabled`; an engine for the language; the environment's `available` | 403, 400 or 503 with Podman's own message |
| | `host/src/runner.ts:285,336,414` | engines on and an environment chosen; `env.check()` (kept 10 s) | `enabled`, `status()`, `available()` throwing the environment's message |
| | `env-podman/src/index.ts:78,345` | `podman` found (per-platform paths), `podman info` answering | `{ available, message, arch }` |
| | `host/src/tools.ts:174`, `runner.ts:671` | a tool's architecture against Podman's | "not on this computer" |
| | `server/src/index.ts:207`, `server/src/seats.ts:624` | being a server or a seat | `engines: []`: *"running code for a device that cannot is to come"* |
| | `client/src/runs.ts:119–131`, `nodeviews.ts:318`, `code/src/client.ts:86` | `canRun` / `unavailable` | Run turned off, saying why |
| **Git** | `host/src/repositoryAt.ts:41–96`, `repositoryLibgit.ts:119–155,701,1358,1395`, `http.ts:1345`, `peers/transfer.ts:77,226` | the git program here | libgit2 alone; no GPG signing; no `/git` (501); no git protocol served, so fetched from by packs |
| | `peers/hellos.ts:84` | the same | **`servesGit: false` in the hello**: the one thing a device already tells others it can or cannot do (0263) |
| **Programs, opening files** | `host/src/programs.ts:15` `programsHere()`, `hub.ts:724` `opensFiles` | under Bare or not | no program started; a file downloaded rather than opened in another app |
| **Speech** | `voice-kokoro/src/index.ts:52`, `host/src/voices-service.ts:88` | ONNX Runtime for this platform and architecture | Kokoro's voices unusable here |
| **A server's role** | `hub.ts:396–880`, `peers/peers.ts:713,943`, `peers/node.ts` | being a server | headless; makes the merges; relays; lets in only by bound links |

Two things are not in the table. Spell checking (`client/src/shell.ts:78`) is the shell's and routes no work. The
client guessing a device's kind from its user agent (`client/src/deviceName.ts:8`) only suggests a name.

### Plumbing that stays

Windows paths, case and line ends (`watch.ts`, `spaces.ts`, `repositoryLibgit.ts`, `git.ts`, `workspace-paths.ts`,
`run-kit/src/node.ts`, `env-podman`, `peers/config.ts`…); cache and data folders (`computer-cache.ts`, `runner.ts:83`,
`office` and `voice-kokoro` downloads, `render-pandoc/src/where.ts`, the Tauri app's folders); the programs that open
a file (`open-files.ts`); native binaries (`git-native`, the Tauri staging); Tauri's bridge; keys and layout in the
page; a phone's life in the background (`hub.ts:499,542`, `host-bare/src/phone.ts:168`). These say *how* something is
done here, not *whether* it is done here. `programsHere()` and the refused downloads stay too, but as facts that feed
what a device offers (below), no longer as reasons work cannot be done.

### What the peers have to build on

- **The hello** (`peers/link.ts:225–330`, `PROTOCOL` 16) carries a device's name, versions, heads, spaces, data,
  relays and `servesGit`. It carries no platform, no role and no list of what the device can do. It is sent again
  when something it says changes, and 0263 made a change of `servesGit` act at once.
- **`Policy.can`** (`peers/policy.ts:249,516`) answers *what may be done*: `change`, `readAll`, `merge`, `relay`,
  `exposed`. Those are **rights by role**, signed into the workspace's records. What a device *can* do is a different
  thing: it changes when Podman starts or stops, and nobody signs it. The two are kept apart below, and the new one is
  named **offers**, so it is never confused with a right.
- **No general request and answer between devices.** The control channel carries one-way messages, beside streams
  for git, packs and tunnels. Two partial patterns exist. Rooms ask and are answered (`rooms.ts:912`, `ask()`: an id,
  a timeout). The device-data shelf (`feature-kit/src/host.ts:314`, 0319) publishes signed data on a ref of the
  device's own, and sends messages of up to 8 MiB to the devices connected now.
- **0300's jobs** (`run-kit/src/code.ts:672`, `WebAssemblyJobs`, `ProgramJob`, `ProgramRun`, and the framing in
  `wire.ts`): files in, files out, between a host and a page *of the same device*.
- **Outputs already travel.** A run's outputs are kept on `refs/kuraa/outputs/<device key>` and reach every device
  that may read the document (0058). The client already shows a run made on another device as that device's
  (`runs.ts:70,156`).
- **Renders stay at home.** A render is kept in the device's own `.git/kuraa/renders/` and served to its page. It
  never travels.

## What decides the design

1. **Nothing for phones apart.** The rule that picks a device is the same rule on a phone, on a laptop without
   Podman, on a desktop whose Podman has stopped, and on a server with no Typst.
2. **The device doing the work runs only what its own copy holds.** It never runs code sent in a request. A request
   names a document, a commit and a chunk (by its code's hash). The doer runs that chunk as its own copy has it, after
   the policy has judged that copy (0099). This was the design discussed on 22 November, and it stands.
3. **Nobody gets more than they could read.** A render or a run elsewhere reads what the document's readers may read
   (0066 and 0107: files hidden from its readers are never given), and its results go only to the device that asked.
4. **Code runs only sandboxed (0018, 0019).** Whoever runs a host decides whether it runs code for anyone at all.
   A workspace cannot turn that on.
5. **Results come back the way they already do** wherever they can: outputs on the doer's ref (0058), renders into
   the asking device's own store.
6. **Prefer what exists.** The hello for what devices say, a channel on the existing link for the work, 0300's
   framing for files, and the runner and `route()` unchanged inside.

## Options

### What is sent: a program's job, a process, or a piece of work

- **A. A remote environment** (0019 foresaw one: *"an environment that runs processes elsewhere"*). The engine runs
  here and starts its processes on another device. The phone would hold the R driver and the recipes, stream an R
  session's input and output over the peers, and send the workspace's files out to be mounted there. It is the most
  general, and the worst fit: it leaks the requesting side's files, ties a session's state to a link that sleeps when
  an iPhone app does, and covers no render.
- **B. Program jobs over the peers.** This widens 0300's `WebAssemblyJobs` from the device's own page to other
  devices: *run pandoc with these files*. It is small, and every render step is already a job. But it covers only
  sealed programs. An R session holds state between chunks and is not a job of files in and files out. The asking
  device would also do all the work around the job, which is the part a phone or a busy laptop wants to hand off.
- **C. Work by name.** *Render `book/novel.md` at commit `c` to PDF*; *run chunk `h` of `analysis.Rmd` at commit `c`
  in its session*. The doer brings its own copy up to `c`, then does the work with its own components, exactly as if
  its own person had asked: `route()` for a render (which may pick an engine, so an R Markdown render on a laptop
  without Podman goes where Podman is), the runner for a chunk. Results come back as files (a render) or as outputs
  (a run). One model covers renders, runs and later work alike. It keeps the code on the doer's side (rule 2) and the
  files on the doer's side (rule 3).

**Recommended: C.** 0300's page stays as it is. It is the way *one device* reaches its own WebAssembly, so it belongs
to what that device can do. A phone with its page open offers renders as any computer does.

### How devices say what they can do

- **In the hello** (as `servesGit` is said): `offers`, a short list, sent to paired devices, said again when it
  changes. It is live, cheap and already precedented. It reaches only devices that are connected now.
- **Published on a ref** (the device-data shelf, 0319): signed, synced, known to devices that never met the doer. It
  is heavier, and it is a component's mechanism, while this is the core's.
- **In the workspace's records** (the policy): no. What a device can do is not a right and changes without anyone
  signing it.

**Recommended: the hello, remembered.** Each device keeps the last `offers` it heard from each other device, with
when (beside the hints it keeps already, `peers/hints.ts`). That lets it say *"your Mac mini can, offline since
14:02"* rather than just *"no device can"*. An offer is a kind of work with what it covers, made from what the host
already knows about itself, never typed in by anyone:

```ts
type Offer =
  | { work: 'render'; from: string[]; to: string[]; code: boolean }   // file types and formats; code: renders through an engine (R Markdown, LaTeX)
  | { work: 'run'; engine: string; environment: string; arch: string } // sandboxed environments only
  | { work: 'serve-git' };                                              // what servesGit says now, folded in later
```

`render` comes from the renderers' types and formats (less what `unavailable(format)` refuses) and the engines'
renders. `run` comes from `runner.status()`, so it is withdrawn while Podman is down and comes back when it answers.
**A device offers only what its operator has allowed it to do for others** (below). What it can do for itself is
another matter, and is never announced.

### How one is chosen

The same rule on every device:

1. **Here**, if this device can do it. As today, nothing moves that does not need to.
2. **The device already doing it**, for a run: an R session holds state, so a document's runs stay on the device that
   holds its session while that session lives (0011: one session per document).
3. **Otherwise, among the connected devices that offer it to this one,** in this order: a **server** (always on, the
   owner's, sandboxed: the preference of 22 November); then **this person's own other devices**; then, only where
   their operators allow it, **others' devices**. Within each group, a device linked directly before one reached
   through a tunnel, and then the one heard from most recently. A device that says it is busy (its queue full) is
   passed over.
4. **The person's choice beats the rule.** Where more than one device could do the work, the run controls and the
   render's menu say where it will go (*Run on Mac mini*), and offer the others. A choice is remembered for the
   workspace on this device. A setting, the same on every device, may send work out even where it could be done here
   (*Run code on: this device / Mac mini*). That is useful to a laptop on battery as well as to a phone.

### Who may run work for whom

- **Asking** is a right of people in the workspace, checked by the doer with its own copy of the policy: the asking
  device must be in (a person's, not dropped), and its person must be allowed to read the document (`mayRead`).
  Servers never ask. Changing nothing is needed: a run writes no file, and a render writes only into the asker's
  store.
- **Doing** is the operator's choice, per host, with three levels for each kind of work:
  *for nobody*, *for my own devices* (those its person's identity vouches for), and *for everyone in the workspace*.
  - **A server**: set when the server is started (`--work-for members`, beside `--engine` and `--env`), off unless
    set, as every way of running code is (0011, 0018). A server is the owner's (0110), so *everyone in the workspace*
    is the natural level there.
  - **A person's computer**: *for my own devices* is the most it does by default, and it is turned on in Settings ›
    Host, beside running code. *For everyone* is there, marked as lending this computer to others.
  - **Renders without code** (pandoc.wasm, Typst: sealed, 0107) could default to *for my own devices* wherever this
    device renders. **Code** (runs, R Markdown, LaTeX in Podman) is never on by default.
- **Sandboxed environments only.** An environment that does not enforce the policy (`--allow-unsandboxed`) never runs
  work for another device, whatever the setting says.
- **Limits are the doer's.** It keeps one queue for work done for others, with at most a few at once, a share per
  asking device, and 0137's longest time for a run (which 0221's step 9 already puts first). Each piece of work is
  seen in the doer's own app or log, saying who asked, and can be stopped there.
- **This revisits the hold of 22 November** (servers only, never a peer). The concern then was borrowing someone's
  laptop. The recommendation keeps that out by default: only servers, and a person's own computers for that same
  person, ever do work for others unless their operator says otherwise. Asking your own Mac to run your phone's chunk
  is not borrowing a peer's. The owner may prefer servers alone; *Questions* asks.

### When no capable device is online

- **Say so at once, and say who could.** *"Can't run here: Podman isn't on this device. Mac mini can (offline since
  14:02)."* This uses the remembered offers. Where nothing has ever offered it: *"No device in this workspace runs R.
  A server or a computer with Podman can, once its operator turns it on."*
- **Offer to wait** (*Run when Mac mini is back*): the request is kept on the asking device, shown in the chunk's
  controls as waiting, stoppable, and sent when a capable device connects. A phone that went to the background sends
  it on its next wake. Nothing waits for ever: a day, then it is dropped and says so.
- **Never fall back to a weaker way** without saying so. That follows 0013 (no weaker environment) and 0107 (a render
  that leaves something out says what).

### How results come back

- **A run.** While it is under way, the doer sends its progress (queued, running, finished, stopped) back over the
  work channel, so the asker's chunk shows it as now. The outputs are the doer's, cached and published on
  `refs/kuraa/outputs/<doer's key>` (0058). They reach the asker and every reader of the document by the sync there is
  already, even if the asker went to sleep in the meantime. The chunk shows who ran it and where (*Ran on Mac mini, in
  a Podman container*), as `runs.ts` already can.
- **A render.** The doer makes it in its own store, then streams the file back over the work channel (renders can be
  far larger than the shelf's 8 MiB messages), with what was said about it. The asker keeps it in its own
  `.git/kuraa/renders/` as if made here, its log naming the device. The doer keeps the finished file for an hour, under
  the request's id, so an asker that went away fetches it on its return without asking again.
- **Stopping.** The asker's stop (or its time limit) is sent to the doer, which stops the work as its own Stop does. A
  link that drops while work is under way does not stop a run (its outputs arrive by the ref), and a render waits its
  hour.

### Up to date

The asker's latest edits may not have reached the doer. The request names the commit the asker sees. The doer first
fetches that commit (from the asker, which is connected), judges it as it judges all work coming in, and only then
works. A run also names the chunk's code hash: if the doer's copy at that commit has different code, it refuses
rather than run something the asker did not see. Edits still only in a live room are committed by the asker before it
asks, as a render already flushes them today.

### On the wire

- **The hello gains `offers`.** A device that says nothing offers nothing, so devices on an older release are just
  never chosen.
- **A new channel on the link, `work`,** beside git, packs and tunnels: one stream per request. Its head is JSON (the
  kind, the document, the commit, the chunk or the format, and an id), then progress lines, then the result's files in
  0300's framing (`wire.ts`). Streams rather than messages, so a large PDF or a slow run needs nothing new.
- **`PROTOCOL` need not change**, as an old device ignores what it does not know. Backwards compatibility counts for
  little here in any case.

### Where it sits in the code

- `peers/offers.ts`: what this host offers (from `renders` and `runner`, and the operator's settings), the hello's
  field, and the memory of what others offered.
- `peers/work.ts`: the channel, asking (with retry, waiting and stopping) and serving (checks, queue, limits), handing
  the work to `renders.ts` and `runner.ts` as a local request would.
- `renders.ts` `route()` gains its step *elsewhere*, between *an engine here* and *why not*. `http.ts`'s 403 and 503
  for runs become *elsewhere, or why not*. The client's `canRun` and `unavailable` gain *where*. `@kuraa/code`'s chunk
  controls (0322) show *Run on…* and *waiting for…*, and the Preview and Compile panels show *Render on…*.
- `server/src/index.ts` gets engines and Podman when its operator turns them on.

## What it changes in the inventory

| Today | After |
| --- | --- |
| `route()` refuses when nothing here can render | sends the render to a device that offers it, or says who could |
| `POST /api/runs` 403/503 without Podman | runs elsewhere, or says who could |
| Run turned off on a phone, and on a laptop without Podman | *Run on Mac mini* |
| A server runs no code (`engines: []`) | runs code for members when its operator turns it on |
| `needs` a download a phone may not take | the phone is never offered it; a device that has the program is asked instead |
| `servesGit` a field of its own | one of `offers` (later; nothing breaks meanwhile) |
| `programsHere()`, `opensFiles` | unchanged: opening a file in another app is this device's own business |
| Kokoro unusable on a platform | unchanged for now; *speak this text* is a candidate for work elsewhere later |

## The steps

1. **Offers, said and shown (the first step).** `offers` in the hello, made from what the host can do and what its
   operator allows (at first: nothing for others, so only *what it can do*, shown), and remembered. Settings'
   devices list says what each device can do. Every *can't here* in the inventory names who could, online or not.
   Nothing moves yet. This is small and carries no risk, and it is the data every later step chooses by. The owner can
   see it on the phone at once: *"R: Mac mini can (Podman), online."*
2. **0137's run items** that 0221's step 9 puts first: a longest time for a run, R's package cache, and hidden files
   in a session.
3. **Runs elsewhere:** the `work` channel, asking and serving, the doer's queue and limits, the operator's choice of
   whom to work for, a server running code when turned on, and the chunk's *Run on…*.
4. **Renders elsewhere,** R Markdown's and LaTeX's first (those that need code where code runs), then any.
5. **Waiting for a device that is offline**, and fetching a render after a wake.
6. **Later, each a decision of its own:** speech (Kokoro) elsewhere; imports through LibreOffice; `servesGit` folded
   into `offers`.

## Decided

The owner took each recommendation (2026-12-04): work by name; servers and one's own computers, each turned on by its
operator; sealed renders on by default for one's own devices, code never on by default; and the steps in this order,
offers first.

## Step 1, as built

- **`offers` in the hello** (`peers/offers.ts`: `Offer`, `readOffers`), to devices it is paired with. What another
  device says is read bounded (sixteen offers, words of known kinds, an extension with its dot), never thrown on.
- **This device's offers** (`offers.ts`, `offersHere`), made from the runner: each renderer that needs no environment,
  to the formats it can make here; and, where code runs and that place is there now *and sandboxed*, the engines'
  renders (`code: true`) and their chunks. All `for: 'nobody'` until work moves (step 3). Made again when where code
  runs comes or goes (`Runner.onAvailability`, from its checks) and every five minutes, and said again to every paired
  device where it changed (`PeerNode.sayOffers`).
- **Remembered** in `hints.json` (`offers`: key → offers and when), read back as another device's word would be.
- **`Peers.offering(test)`**: the devices that offer something, in the order work would go to them (servers, this
  person's own, others'; connected first; latest heard first).
- **Who could, said after why not:** a render that cannot be made here (`Renders.route`, through the host's
  `elsewhere`), a run refused (`POST /api/runs`' 503) and the page's run info (`run.elsewhere`, added to the chunk's and
  the menu's *why not*): *"Mac mini can run R, and is online."* or *"…; it was last online 3 hours ago."*
- **Shown:** a device's row in a member's or server's view says what it can do (*Runs R in a Podman container. Renders
  to HTML, Word, PDF and EPUB.*).
- **Not yet, on a device that runs no code at all** (a phone, a server): a chunk there has no run controls, so nothing
  to say who could beside; step 3 gives it *Run on…*.
- Tests: `offers.test.ts` (reading, remembering, this host's, the words) and `peers.test.ts` (said, withdrawn, said
  again, remembered once away).

## Step 2, as built (0137's run items)

- **A longest time for a run:** an hour unless the host says otherwise (`--max-run <minutes>`, 0 for none; a
  server's the same). A workspace may ask for less in `.kuraa/run.json` (`longestRun`, in minutes), or for more only
  where the host allows it (`--allow-longer-runs`). Past it, the run is interrupted. If that does not end it within
  fifteen seconds, its session is stopped. The run fails saying *"Stopped after an hour, the longest a run may take
  here."* Settings › Host shows the limit.
- **R's packages kept for each workspace apart:** each workspace has its own library, build cache and download cache
  (`workspaces/<ws>/{lib,cache,downloads}` in the R data folder; inside the container, `/rpkgs/…`). What one
  workspace's installs build is never loaded by another. The shared cache is no longer read: packages are installed
  again from the manifest. The old shared folders are left on disk, because other checkouts may still run the
  older code.
- **Hidden files in a session, the stop-gap:** as a session opens, the file at each hidden path is noted (device and
  inode). If one is replaced on disk later (by a save, a checkout or a merge), the session no longer covers it. The
  next run then starts a fresh session and says why (*"Started afresh for this run: …"*).
- **Not done:** 0137's full fix for hidden files spelt differently (`PAY.CSV` for `pay.csv` on a case-insensitive
  disk) gives each session a folder of its own made of links. It needs Podman to build and to test, and this computer
  has none. It waits for a computer that does. *Done in [0137](0137-before-a-public-release.md#the-fix-as-built).*

## Step 3, as built (runs elsewhere)

- **The work channel** (`peers/work.ts`) carries three control messages, on links let in: `work` asks for a run,
  `worked` answers it, and `work-stop` stops a document's runs that were asked for. The asking device waits up to 45
  seconds for an answer. Another device may have at most eight of its runs waiting on this one. An answer counts
  only when the device that was asked gives it. A device that goes away has what was asked of it answered as not
  done.
- **What is asked is named:** a document, a language, the chunk's place and hash, and its code. The doer runs the code
  only where its own copy of the document holds it (`chunkHolding`): the whole chunk, or a line or selection within
  one. Before refusing, it waits up to twenty seconds for the asker's commit to reach it. The run is sandboxed only.
  The asker must be a person's device whose person may read the document.
- **Whom a device runs code for** is its operator's choice (`runFor`): nobody by default, its own person's other
  devices, or every member. It is set in Settings › Host, or with `--run-for` on the host. A server runs code for its
  members only where its operator turns it on: `--engine r [--env podman] [--run-for members|own] [--max-run 60]`.
  The run offer carries that choice (`for`), and the devices that would run code for this one are found with
  `Peers.runningFor`.
- **Chosen:** among the online devices that would run the language for this one, in `Peers.offering`'s order, the
  device that took the document's last run is asked first, because its session holds their state. Each is asked in
  turn until one takes it. If none does, the answer says why, with who could once online.
- **Results come back as any shared run does** (0062's live runs, 0319's device data). The run is the doer's, run by
  the asker's person, and the asker shows it as that device's run. The page's run info lists the devices that would
  run code for this one (`runsFor`), so a device that runs no code at all now shows run controls for their languages.
  The chunk's Run says where its run will go (*"Runs on Mac mini, which runs code for this device."*). A run this
  device asked for elsewhere is its own to stop (`CodeChunkRun.askedHere`, feature 4.3). The interrupt goes to every
  device it asked about the document.
- **Not yet:** a doer's run queue shared fairly between askers; the run's session on the doer is the document's one
  session there, shared with anyone running it on that device.
- Tests: `work.test.ts` (asked, refused for whom and why, bounded, answered only by the device asked, stopped),
  `offers.test.ts` (`chunkHolding`), the client's `runs.test.ts` (controls, *Run on…*, stopping), and `peers.test.ts`
  (Bo's device, which runs no code, runs a chunk on Ada's, which refuses code the document lacks).

## Step 4, as built (renders elsewhere)

- **A stream for work whose result is a file:** a third kind of byte stream on the link (`kuraa/work/1`), with the same
  flow control as git's and the tunnels'. It is opened only between devices of the workspace that have been let in.
  The asker sends its request first. The doer answers in lines of JSON: its progress, *refused* with why, or *done*
  with its message, log and the file's size. The file's bytes follow (`work.ts`, `answerReader`). A render may be
  up to 256 MiB, as one made here may be.
- **What is asked:** a document (never a folder's book, whose documents are joined from the asker's own copies), a
  format, the comments for a format that takes them, and a SHA-256 of the document as the asker has it committed.
  The doer renders only once its own copy has that content, waiting up to twenty seconds for it to sync. Otherwise
  it refuses, and the next device is asked.
- **For whom:** a render that runs no code is for the devices the operator renders for (`renderFor`). That is its
  own person's other devices by default, as decided, and it can be set to everyone or no one in Settings › Host or
  with `--render-for`. A server renders for its members only with `--render-for members`. A render that runs code
  (R Markdown, LaTeX where code runs) is for the devices the operator runs code for (`runFor`), and is refused for
  the others, saying so. The doer renders with its own renderers only (`Renders.render`'s `served`), and never sends
  the work on.
- **The asker:** where it cannot render a document to a format, and a device online would render it for it
  (`Peers.renderingFor`), the render takes a third route, `remote`, beside *alone* and *engine*. Everything else
  about a render is unchanged. The document is flushed and committed first. The progress shows *"Rendering on Mac
  mini…"*, then the doer's own progress. The file is kept in the asker's `.git/kuraa/renders/` as if made here, its
  message ending *"Rendered on Mac mini."* The formats offered for a document include those a device online would
  make for this one (Kuraa's own formats only, as only those are described), so a device with no renderers at all
  offers them. Where none is online, the failure says who could, as step 1 has it.
- **Not yet (step 5):** the doer keeping a finished render for an asker that went away, and waiting for a device
  that is offline. A render stopped at the asker closes the stream, but the doer finishes it for its own store.
- Tests: `work.test.ts` (the request read bounded, the answer read in any pieces, refused or lost, plain renders for
  its own person and code only where it runs code), and `peers.test.ts` (Bo's device, which renders nothing, gets
  Ada's formats and a render from it, kept as its own).

## Step 5, as built (waiting for a device that is offline)

- **A run waits** where no device that would run it for this one is online, but one would once online. It waits on
  the asking device, kept on disk (`peers/waiting.ts`, `waiting-runs.json`, two hundred at most). The page shows it
  as queued on that device and waiting (*"Waiting for Mac mini…"*; the run record's `waiting`, feature 4.3), with
  Stop, which drops it. A chunk's Run says so beforehand: *"Runs on Mac mini once it is online: it runs code for this
  device. Waits a day at most."* The waiting runs are tried again whenever a device is let in or says what it
  offers, and every minute. A run taken goes to that device. A run refused there fails, saying why. A run that has
  waited a day is dropped, saying so.
- **One run throughout:** the asker gives the run its id, and the doer runs it under that id where it is a run id
  and new there. The run waiting, then queued and running on the doer, then done, is one run to the page, which
  stops it from here as its own.
- **Where no device has ever offered to run it for this one:** *"No device in this workspace runs R chunks for this
  one. A server or a computer with Podman can, once whoever runs it turns that on."* Where one runs it only for
  others, step 1's words say who could.
- **A render made for another device is kept for an hour** on the device that made it, by the document's content,
  the format and the comments asked. An asker that went away and asks again on its return is given it from that
  version without a second render, provided the doer's kept output is still that file.
- **Found on the way:** a device restarting could say its offers late. Its first hello was made before they were,
  and the hello it says again when they change reached only the devices already let in. A link let in after that
  never heard them, so a run waiting for that device was never sent. Each link now notes the offers its hello
  said, and hears them again once let in where they have changed since (`node.ts`).
- **Not done:** renders do not wait for a device that is offline. Where none is online, the render fails, saying
  who could and since when, and asking again once that device is back makes it there (and within the hour, gives it
  without a second render).
- Tests: `waiting.test.ts` (kept on disk, waits on, taken, refused, its day up, stopped), `running.test.ts` (the
  doer takes the asker's id only where it is one and new), the client's `runs.test.ts` (Run waits for a device
  offline), and `peers.test.ts` (Ada's device goes away; Bo's run waits on his, and is run on Ada's under the same id
  once it is back).
