---
status: in progress
area: research
changes: [0427, 0695]
---
# 0811 · Cloud voices on an iPhone

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0972](0972-the-page-and-the-app-hold-what-they-are-given.md).
<!-- /made -->

> Takes 0254's step 5 on to the cloud voices: the iPhone reads with ElevenLabs and Speechify as a computer does, and
> goes on in the background. Changes [0427](0427-run-kits-kinds-become-brokers-points.md) §4 (*Kokoro and Cloud voices
> run under Node only*: now Kokoro alone) and [0695](0695-reading-on-in-the-background.md) (the host's voices given by
> the page; the host suspended in the background whatever the player does).

**Status: built, not yet tried on an iPhone.** The owner, 15 December 2026: *"bring cloud voices to the iPhone"*.

## What was there

The iPhone's host had no voices of its own (0695): cloud voices were marked to run under Node only (`runtimes`), so
`@kuraa-writer/run-components` brought them to a computer's host alone. Nothing in them needs Node: they ask a service
over `fetch` with the person's key, and read the PCM or WAV it sends back, which Bare has as Node does (bare-fetch is
global; `Buffer` too, which the host's own signing uses on the phone already).

The app's player (0695) asked the page for each passage of a host's voice (`want`), a few ahead: a Mac's page goes on
in a hidden window, but an iPhone's is suspended in the background, and its host with it (Host.swift). So a cloud
voice there would have stopped three passages after the screen locked.

## Decided

1. **Cloud voices run under Bare too** (`"runtimes": ["node", "bare"]`), and the phone's host passes them beside its
   own features, as it passes render-pandoc (phone.ts). Their key is entered on their page in Settings › Components and
   kept as on a computer; the consent asked once a workspace, the same. *Built.*
2. **The player asks the host itself** (`platform.speech` 1.2), on a Mac as on an iPhone, for every voice of the
   host's: the page hands the reading over with `ask`, a route of its own feature (read aloud's `say`) and a body for
   each passage; the core makes that the route's address and headers (`featureRouteAddress`, as `ctx.route` asks it),
   which go to the app with the reading. The page never holds the host's token: a page's own `host`, and an `ask` out
   of its feature's routes (a path not of plain segments), are dropped. The player takes only an address on this device
   (loopback, http), and asks it a few passages ahead as it asked the page; where the host does not answer, or answers
   an error, it asks the page (`want`) as before, which says why in its own words. An app before 1.2 is given no `ask`,
   and the page answers `want` as it did. *Built.*
3. **The iPhone's host kept running while the player reads with its voice.** The player says when it needs the host
   (reading, not paused, with the host's voice); Host.swift does not suspend the host going to the background while it
   does, and suspends it, as going to the background would, once the reading stops or pauses there; a reading gone on
   from the lock screen resumes it. The `audio` background mode keeps the app running while it plays, so the host goes
   on syncing meanwhile, as in front; a sync round the system wakes the app for then does nothing more. *Built.*

## What it costs

- **Battery, while it reads in the background with a cloud voice**: the host runs as in front (its devices reached,
  sync going on), as a podcast app's networking does. Only while it reads: paused or stopped, the host is suspended.
- **The text goes to the service** from the phone as from a computer, once the person says yes for the workspace.
- **`reqwest`** in the app on an iPhone (http on loopback only, no TLS): the desktop app had it already.

## Not decided

- **A reading gone on from the lock screen after a long pause**, the app suspended by the system meanwhile: iOS may
  have taken the host's listening socket (TN2277). The player then asks the page, which answers once it is seen; the
  host is started again as the app comes back. Whether that is seen in use, and needs the host restarted as the
  reading goes on, is for trying on the phone.
  *Partly built in [1015](1015-the-iphones-reports-of-23-december.md); left: trying it on a phone.*

## As built

- `packages/voice-cloud/package.json` (`runtimes`), `packages/host-bare/src/phone.ts` (passed, with its manifest).
- `platform-kit`: `SpeechReading.ask`, `SpeechAsk`, `SpeechHostAsk`; `platform.speech` 1.2; the app's call given the
  core's `host`. `client`: `HostApi.featureRouteAddress`; `pageContext`'s speech made per feature (`speechFor`).
  `read-aloud`'s reader hands `ask` over for a host's voice.
- The app: `player.rs` (`HostAsk`, `ask_host`, `Unanswered`, `on_host_needed`), `bridge.rs` and `mobile.rs` report
  1.2; `mobile.rs` tells the plugin (`host_needed`), `KuraaPlugin.swift` (`hostNeeded`), Host.swift
  (`readingNeedsHost`, `suspendHost`).
- **Tests**: the client's (the address made for 1.2, dropped for 1.1, a page's own `host` and a path out of its routes
  dropped, the same object each time); the player's (loopback only, a body for each passage); bare.test (the phone's
  hub lists ElevenLabs and Speechify, not ready without a key).
- **Not tried**: an iPhone (a key added, a reading with the screen locked for a long document, paused and gone on from
  the lock screen, a call); a Mac's hidden window with the player asking the host.
