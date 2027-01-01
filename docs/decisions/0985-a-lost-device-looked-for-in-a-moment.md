---
status: in progress
area: sync
changes: [0389, 0651, 0071, 0524, 0911]
---
# 0985 · A lost device looked for in a moment, a network change acted on, and a page that asks in airplane mode

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1032](1032-a-device-turned-away-waits-and-says-so.md) and [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).
<!-- /made -->

> Changes 0389 (what a network change does), 0651 (when the workspace's devices are looked up at once), 0071 (the
> schedule's first wait), 0524 (the page's cache) and 0911 (a reading shared while on its way).

**Status: asked for by the owner (2026-12-20), for an iPhone app that answers sooner and comes back from a lost
connection sooner. Steps 1–6 built; tried by tests on a Mac, the app's part by building it; not on an iPhone.**

## Where it stood

Read in the code, and tried on a Mac with a page in front of a host held silent (3, 8 and 20 s) while typing: nothing
typed was lost, nothing was said, and it was saved some 2 s after the host answered. The page's link to its own host
holds. What is slow is around it:

- The page's cache (TanStack Query) holds a question back while the browser says it is offline. A host on the device
  answers all the same: in airplane mode the light, the devices and each part's own answers stopped, and a new
  document waited for ever where the workspace's rules are asked who may make it.
- A network change (0389 said it "still looks at once") restarted the schedule, whose first look is 15 s on, 60 s
  while saving the battery. The app told the host only its three facts (online, costly, constrained): Wi-Fi to
  cellular, or one Wi-Fi to another, changed none of them and was never told.
- A device lost was looked for at the schedule's first wait too: 15 s to notice it quiet, then 15 s or more.
- The light's grey came only from the DHT node's own health check, which a quiet node may not make for minutes, and
  the page asked once a minute.
- The page's tries to reach its own host grew to 30 s apart, as for a host across a network.
- A reading never answered was shared with every later asking of the same, and a sync never answered kept every later
  one from starting.

## What is decided

1. **The page's cache asks whatever the browser says of its network** (`networkMode: 'always'`, queries and
   mutations). *Built.*
2. **A network change is acted on in a moment.** The DHT node's own word, and the app's (`{ "network": "changed" }`
   on Bare's channel, when the interfaces or gateways of an online path change): each workspace says it is on the LAN
   and looks its devices up a second on, once for however many changes come together (`Reaching.lookSoon`), then on
   the schedule. Not while the app is away. *Built.*
3. **A device that was here and went is looked for two seconds on**, then on the schedule. *Built.*
4. **The light follows the device's own word.** A device whose app says it is offline cannot be reached, whatever its
   DHT node has noticed; and the page is told when that changes, and when the DHT node is reached again or no
   longer. *Built.*
5. **A host on this device is tried again every four seconds at the most**, by a document's room and by the feed of
   changes; one across a network, every half minute as before. *Built.*
6. **A reading on its way for ten seconds is shared no further**, and a sync under way for two minutes no longer keeps
   the next from starting. Nothing is given up: the first goes on, and is taken if it answers. *Built.*

## Not decided

- A time limit on what the page asks of its host. A host on the device answers late, not never, and a reading given
  up is an error where it would have been an answer; which readings may be long (search, a render) is not listed
  anywhere. *Decided against in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md): a slow answer is better than an error.*
- Whether libudx's watch of the interfaces says anything on iOS; step 2's word from the app does not wait on it.

## Later

- What holds the host's thread on a phone while it syncs (0917: 5–7.5 s for the first page's requests): the phone's
  `slow:` lines read from a real session first. The workspace's queue says already whose step was slow.
  *Answered in [0986](0986-the-starts-other-work-after-the-first-screen.md): every burst of slow requests in the log was a start, the other workspaces opening and looking outside the app beside the first screen; held back there.*
- "Connection lost" shown where the host is busy, not gone. *Done in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
- A phone on cellular whose only other device is a computer at home has no relay to go through.
- A room that forks while its devices are apart and moves over when they meet: the document opened again.
- The network sim's steps 3 and 4 (0921), where steps 2 and 3 here could be tried end to end.
