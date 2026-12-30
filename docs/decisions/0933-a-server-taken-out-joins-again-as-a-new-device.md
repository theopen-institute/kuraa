---
status: done
area: servers
changes: [0099]
---
# 0933 · A server taken out joins again as a new device

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1065](1065-let-in-before-leaving.md) and [1104](1104-small-open-items-the-host.md).
<!-- /made -->

> Changes [0099](0099-servers.md), whose server keeps one device key for each workspace, so that a join tried again is
> the same device: not once that device is out of the workspace.

## What went wrong

An owner may take a server out of a workspace and invite it back later: the policy allows it (judging.ts, `revoke`: "to
be invited back if they choose"; a join by a new link for a server puts it back among the servers). In practice it could
never come back.

A server keeps one device key for each workspace, in `server-data/devices/<workspace>.json` (index.ts, `deviceKeyFor`),
for good, so that a join tried again is the same device (0099). Once the server is taken out, that device is out, and
every member's swarm firewall turns it away before its hello (nodeMembership.ts, `refuse`: a removed key, not one that
may come back by 0433). The server's join by a new link came again as that device, and so reached no one: the join
failed with *could not connect* from every device, and "a device of the workspace was found, but could not be reached".

Seen on 2026-12-19 in Field Notes: its server's device (07eb46ac…, signing key 09b5358e…) was taken out on 2026-12-18,
and three handovers of a new link from the iPhone failed.

## Decided

The server lets go of its device key for a workspace once that device is out of it, and a join by a new link then comes
as a new device, as a computer's removed copy does (0730). The firewall stays as it is: a device out is still turned
away before its hello. Letting a server's device out through to its hello was weighed and not chosen: it would open the
firewall to a key the policy has put out, for a case a new key settles without changing what members let through.

It lets go of the key:

- **When a join by a new link finds its copy held, but out.** The copy is let go of as before, and where its device is
  among the devices out (`identity.removed()`), the kept key too (`forgetDeviceKey`): the join that follows makes a new
  one. A copy not in only because its join is not yet let in keeps its key, as a join tried again should.
- **When its sweep deletes the copy of a workspace it is out of** (taken out and the week over, or blocked: 0112, 0121).
  Invited back later, it holds no copy that would tell it its device is out, so the key goes with the copy.

A new device of the server is one more of the server's devices in the workspace's records; the one taken out stays out.
A server whose key the owner blocked is refused by its signing key in any case (judging.ts, `droppedKey`): a new device
key does not change that.

Built: `ServerHubOptions.forgetDeviceKey` (the server's `index.ts`: the key file removed), given to the server's part as
`ServerHub.forgetDeviceKey`; hub-joins.ts and hub-server.ts's `sweep` call it. Its test, in the server's tests: taken
out, invited back while its copy is kept, then taken out again and invited back once its copy is let go of.

## Later

- A server whose copy was deleted before this was built still keeps the old key, and fails to join again in the same
  way. Its operator can delete `server-data/devices/<workspace>.json` by hand; a carry was not made, as a key kept for a
  workspace not held may also be one still in (a workspace taken off the server by hand), which a join should keep.
  *Done in [1104](1104-small-open-items-the-host.md): the join lets go of it once the link's maker says it is out.*
- A server device (a person's, 0170) keeps device keys the same way, sealed in its store, and is not given
  `forgetDeviceKey`: whether one taken out by others can come back is not looked at here.
  *Done in [1104](1104-small-open-items-the-host.md): it could not, and now can.*
