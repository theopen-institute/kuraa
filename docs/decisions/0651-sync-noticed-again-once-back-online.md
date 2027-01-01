---
status: done
area: sync
changes: [0391]
---
# 0651 · Back online, sync is reached at once and its warnings taken away

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0985](0985-a-lost-device-looked-for-in-a-moment.md).
<!-- /made -->

> Changes [0391](0391-the-platform-for-the-host.md)'s sync notice (said and forgotten): taken away once the trouble
> is over. Holds to [0389](0389-saving-battery-and-data.md)'s "at once when the network is back", now for a workspace's
> devices and servers as well as its online copies. Adds `withdraw` to the platform's `notify` (1.3).

**Status: built.** Reported by the owner (2026-12-11): *"I connected to the internet when the iphone app was open.
However, the 'failure to sync' updates didn't go away (at least quick)"*. Asked to merge the first half, and to
withdraw the notifications too.

## What was wrong

- **The devices and servers were looked for on the schedule, not when the network came back.** While a member is
  missing, a workspace is looked up again 15 s, 1, 2, 4 and then every 8 minutes after it went (0071, `reach.ts`).
  Offline a while, the schedule is at its 8 minutes; the network back, nothing looked sooner (Hyperswarm refreshes its
  topics as its DHT is reached again, but servers reached over TCP are dialled only by the lookup). So the page's light
  and the workspaces' menu went on warning, for up to 10 minutes.
- **A system notification of sync trouble stayed.** Told once the trouble had lasted an hour (0391), it was said and
  forgotten: still in the phone's or the Mac's list after the trouble was over, saying a workspace that syncs does not.

## What changed

- **The network back, the workspace is looked up at once** (`Reaching.lookNow`), then on the schedule from its start:
  when the DHT is reached again after it could not be (`network-update`, its `online` back: Kuraa Notes too, which has
  no device facts), and when the device's app says it is online again (0389's facts, a phone's `NWPathMonitor`: the
  sooner of the two). Not while the app is in the background, nor closing: coming back does the same (0327).
- **The hub looks at the sync again a minute after the network is back**, its devices reached by then, besides its
  ten-minute clock (`hub-device-services.ts`).
- **Sync trouble told is taken away once it is over** (System notifications, `SyncWatch.step`): through the device's
  app (`notify.withdraw(tag, person)`), else the workspace's pages told (`{ withdraw: tag }`), which close the page's
  own. A workspace first looked at with no trouble has its notice taken away too, where the app has one: one told
  before the hub last started is gone then, not kept for good.
- **`platform.notify` 1.3: `withdraw(tag, person?)`**, the one shown with that tag taken away, shown or waiting: the iOS
  app and the Mac app by the identifier they show it with (`kuraa-tag:[person:]tag`), the browser by closing the one
  it showed. An app from before does nothing.

## Not decided

- Whether other kinds (a comment answered, an update installed) should be taken away too: none is "over" as sync
  trouble is. *Decided against in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
