---
status: done
area: servers
---
# 0282 · A server follows its devices to a newer protocol, synced or not

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0284](0284-a-server-takes-every-release.md).
<!-- /made -->

Interprets [0112](0112-server-hardening.md) and [0121](0121-server-review.md) after
[0264](0264-a-protocol-change-that-still-syncs.md).

*Superseded by [0284](0284-a-server-takes-every-release.md) before it was released: nothing is held, so nothing
waits for devices.*

**Status: built.** A server that updates itself holds a release that would leave devices behind, until devices
of its workspaces run that release's protocol. Under 0121, devices of one workspace are enough when the server
holds one; otherwise two workspaces are needed. The server learned that devices ran the newer protocol in only one
way: a member's device that no longer synced with it, turned away for its newer protocol (`newer`). A device that
still synced, because its release still spoke the server's protocol, said nothing that counted. A held release was
then held for good. That is how the owner's server stayed on 0.15.0 while their devices ran 0.20.0 (0264).

Since 0264, a release says the oldest protocol it syncs with, and a server takes at once one that still speaks its
own. So the case mostly comes back where the server cannot tell: a release that does not say its oldest, or one
built wrong. The servers' rule should not depend on that: once its devices run a protocol, the server follows them.

## What changed

- **A member's newer protocol is told whether or not the two sync** (`heardProtocol`, versions.ts, from each
  member's hello in node.ts). It is told once for each workspace and protocol (`onNewerProtocol`). Only the
  latest 64 such pairs are kept, as any member can say any number. The desktop app's `newer`, which tells its
  person to update, is unchanged: it is still told only when the devices do not sync.
- **The server counts it as it counts `newer`** (`newerProtocol`, `autoUpdate` in selfupdate.ts): the held
  release is put in place, and the server restarts to it at once, when devices of enough of its workspaces speak
  its protocol or a newer one. The count includes protocols heard before the release was found.

## What it does not do

It does not reach a server already running an older release: those keep their rule until updated once by hand
(`kuraa-host update`, then a restart). Servers on 0.16 to 0.20 must be updated this way to 0.21.0 or later.
`--auto-update-all` still takes every release at once, for a server whose owner always updates first.
