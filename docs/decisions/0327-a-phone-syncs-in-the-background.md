---
status: done
area: sync
---
# 0327 · A phone syncs in the background, and how fast its host is

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0360](0360-every-transport-let-go-in-the-background.md), [0861](0861-a-phones-round-syncs-with-its-backup.md) and [0969](0969-back-from-the-background-without-a-wait.md).
<!-- /made -->

[0221](0221-a-host-on-phones.md)'s step 8 says *"a background refresh syncs now and then"*, and its step 0 asked
how fast the host's JavaScript runs on a phone, where V8 runs without a JIT. [0291](0291-kuraa-on-an-iphone-and-in-testflight.md)
made going to the background save, commit and let the devices go; from then until the app came back, a phone took
nobody's work and gave nobody its own. [0323](0323-the-host-on-bare-measured.md) measured Bare against Node on a Mac.
Here, the background round, and the same kind of measurement on an iPhone.

## A round in the background

iOS wakes an app now and then for a short while (`BGAppRefreshTask`: about 30 seconds, when the system chooses,
fewer for an app seldom opened; none where Background App Refresh is off). Kuraa asks for it each time it goes to the
background and after each round, no sooner than 15 minutes on.

- **The app** (`KuraaApp.swift`) registers the task (`org.kuraa.ios.sync`, SwiftUI's `.backgroundTask`), allowed by
  the Info.plist (`UIBackgroundModes: fetch`, `BGTaskSchedulerPermittedIdentifiers`, written by `apps/ios/build.mjs`).
  When it comes, the host's worklet is woken (bare-kit's `wakeup`, Bare's `wakeup` event) for 25 seconds, after which
  Bare idles it again whatever it is doing; the task ends once the host says it is done, or when the system takes the
  time back. Started by the system for the round (no app running), the host is started first, then suspended as
  going to the background would, then woken.
- **The host** (`phone.ts`, `Hub.round`): every workspace's devices reached again, as coming back does, then waited
  on (`PeerNode.settle`) until it is done or 20 seconds have gone: done once one of the devices it has to meet is let
  in (or it has none) and nothing has been fetched or served, and no device let in or gone, for two seconds. Then
  everything saved and let go of again, as going to the background does, and the app told. If the app comes back to
  the front during the round, the host is left as it is.

Being let in starts the exchange: each says its branches, each fetches what it lacks from the other (from a phone, by
packs, 0263), and a fetch that brings work makes a new commit, said in turn. Quiet for two seconds after that is the
end of it, as far as can be told from one side: a test has a device away while each side writes, then woken for a
round, and once the round says done (no waiting of the test's own after), each has the other's work and both are at
the same commit (peers.test.ts).

### What it does not do

- **No round where iOS gives none**: Background App Refresh off, Low Power Mode, or the app seldom used (the system
  learns when an app is opened and gives rounds to fit). A server in the workspace (0221's step 9) holds the phone's
  work between rounds once it has it; the phone itself syncs fully only when opened.
- **Not on the local network**: until Apple grants multicast (0324), only devices found over the DHT, so a round
  needs the internet. (Granted 2026-12-06, and on: a round finds devices on the local network too.)
- **No longer task** (`BGProcessingTask`, minutes while charging): a first copy of a large workspace, or a long
  fetch, waits for the app to be opened, or for the next round.

## How fast: the host measured on an iPhone

`packages/host-bare/src/bench.ts`, run by the phone's host in place of its hub when the app is launched with
`KURAA_BENCH=<files>` (an argument it passes on), and the same bundle under Bare on a Mac. In one process, so it is
the app's own limits that are measured; 0323 started a process for each step.

Medians of three rounds, 5000 notes (as 0323's), on an iPhone 16 Plus (iOS 26) and a MacBook (M-series), both
under Bare 1.39 (V8 without its JIT on the iPhone, as iOS allows an app; with it on the Mac):

| | iPhone | Mac | |
|---|---:|---:|---:|
| JavaScript alone: 5000 notes made, as JSON, their words counted | 0.44 s | 0.25 s | 1.8× |
| native code alone: 5000 notes hashed | 20 ms | 17 ms | 1.2× |
| 5000 notes written to the disk | 0.71 s | 0.38 s | 1.9× |
| 5000 notes staged and committed (libgit2) | 22.2 s | 5.5 s | 4.0× |
| the workspace opened: serving | 0.27 s | 0.05 s | |
| … and its files listed | 1.38 s | 0.26 s | 5.3× |
| 200 new files, ten requests at a time, each committed: before | 50.5 s | 12.8 s | 3.9× |
| … after (below) | 12.5 s | 6.0 s | 2.1× |
| memory, the most the process held | 284 MB | 373 MB | |

**JavaScript is not what makes a phone slow.** V8 without a JIT runs this host's JavaScript at about half the speed
of the Mac's with one. What is four times slower is what reads and writes many files: the phone's disk, under iOS's
data protection. So JavaScriptCore in place of V8 (step 0's other question; it has no JIT in an app either) is not
tried: it could win at most on the smaller part.

**A new file listed the whole workspace.** Each file made (`POST /api/files`, and a folder) was then placed at the top
of its arranged folder (0306, `placeNew`), which listed every file of the workspace to find the folders' orders: half
of each new file's time on the Mac, three quarters on the phone. Only the folders above what was made can take it in
their orders, and each order is a file in its folder: where none of them has one (most workspaces, most of the time),
nothing is listed now. Each new file: 240 → 62 ms on the iPhone, 58 → 29 ms on the Mac; where a folder above is
arranged, as before. What is left is libgit2 writing the index (5000 entries) and the tree for each commit.

The first commit of a large workspace, 22 s for 5000 notes, is a copy's first commit only: a workspace joined comes
as packs (0263) and is not staged file by file.

## Tried on the iPhone

The round, by hand: the app launched with `KURAA_TRY_ROUND` (a build for trying it only) runs, the next time it goes
to the background, the round the system's task would, at once. With a workspace shared with a computer, the app sent
to the background by opening Settings over it: saved and suspended in 1.7 s, woken, its computer let in again, in step,
saved and idle, all within the 20 s. It took 17.5 s, of which 15.5 s went in reaching the computer again: the device's
dial from when the app started was still in its minute (reach.ts, `DIAL_MS`) when the app went away, so on coming back
it was not dialled again, though Hyperswarm had forgotten it as it suspended; the computer was found only by the first
lookup of the schedule, 15 s on (`LOOKUPS_MS`). Now suspending lets go of every dial (`Reaching.letGo`), and coming back
dials each device at once. Hyperswarm's own resume took 10 ms.

**Tried again on the iPhone (2026-12-04, the owner's word that it was free), with each DHT connect traced:** the
device online (a computer on the internet) let in 1.3 to 3.5 s after waking, in six rounds of six, and each round done
in 3.3 to 5.6 s, whether the app had met it before going to the background or was sent there a second after starting.
One untraced round before took 19 s, not seen again. Where the seconds went:

- The dial on waking connected within a second; the other device, which still held the connection from before the
  phone suspended, then reset it, and Hyperswarm's retry a second or two later held (about 2.5 s, in some rounds).
- Hyperswarm connects to three devices at a time, in the order they are dialled; the workspace's other members, away
  (`PEER_NOT_FOUND`) or behind a NAT that cannot be holepunched (`HOLEPUNCH_ABORTED`), each held a slot for 1.5 to
  2.5 s while the one online waited. Now the devices are dialled as they were last seen, the latest first
  (`PeerNode.devicesToDial`), on starting and on coming back: in five rounds more, the device online let in after 1.0
  to 1.4 s, but for the first after the app was installed again (4.3 s).

And a race found there, from 0291: the app back while it was still saving on its way to the background (a second or
two on a phone). Coming back found the devices not yet let go of and did nothing; the saving then ended and let them go,
the app in front and syncing with no one. Now coming back waits for a suspend under way, and a suspend whose app has
come back meanwhile keeps the devices (`Hub.suspend`, `Hub.resume`; hub.test.ts).

The system's own dispatch of the task, by its schedule, is not tried: iOS gives no round in the Simulator (it refuses
to schedule one), and Xcode's debugger, which can fire one on a phone, had no symbols for this iPhone's iOS yet.

## Not yet

- **A round tried on the iPhone by the system's own schedule**, over days: how often iOS gives one, and whether 25
  seconds suffice for a workspace that has changed a lot.
- **JavaScriptCore in place of V8**: not called for (above). *Decided against: not called for, as said above.*
- **A commit's index and tree**, the rest of a new file's time in a large workspace: libgit2 writes the whole index
  for each commit.
