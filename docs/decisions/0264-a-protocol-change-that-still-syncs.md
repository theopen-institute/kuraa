---
status: done
area: sync
changes: [0112]
---
# 0264 · A protocol change that still syncs is taken at once

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0284](0284-a-server-takes-every-release.md).
<!-- /made -->

Changes [0112](0112-server-hardening.md) (a server holds a release that changes the protocol until a device of its
workspaces runs it), as [0121](0121-server-review.md) has since let two protocols sync, in the older.

*Changed by [0284](0284-a-server-takes-every-release.md): every release is taken at once, whether or not it still
syncs; `MIN_PROTOCOL` only lets `kuraa-host update` say so.*

**Status: built.** A server updating itself held every release whose `PROTOCOL` differed from its own. It let one
go only when a member's device said it ran a newer protocol *that did not sync with the server's*, as only then is
the device turned away and the news told (node.ts). Since 0121, a newer protocol usually still speaks the older
(`MIN_PROTOCOL`): the devices sync, nothing is told, and the release is held for good. A server on 0.15.0
(protocol 14) never took 0.16.0 or any later (15, which still speaks 13 and up); the owner found out when their
app, on 0.20.0, could not sign in there (0174's mark, which 0.15 does not read).

The hold was there so that a server does not leave its devices behind. A release that still speaks the server's
protocol leaves no one behind: its devices sync with it as before, in the older protocol.

## What changed

- **Releases say the oldest they sync with.** `build-server.mjs` writes `MIN_PROTOCOL` beside `PROTOCOL`.
- **Held only if it leaves devices behind** (`leavesDevicesBehind`, selfupdate.ts): another protocol, unless newer
  and its `MIN_PROTOCOL` at or below the server's own. One that does not say its oldest (every release before this
  one) is held as before, as is one older than the server's.
- **`kuraa-host update`** says that devices on older versions will not sync only where that is so.

## What it does not do

A server already stuck runs the old rule, so it stays stuck until it is updated once by hand
(`kuraa-host update`, then a restart). Releases from 0.16.0 to now say no `MIN_PROTOCOL`, so a server running the
new rule still holds those; only releases built from now on are taken at once.
