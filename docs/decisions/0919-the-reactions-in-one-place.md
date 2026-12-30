---
status: done
area: people
changes: [0112, 0121, 0454, 0688, 0738, 0862, 0899]
---
# 0919 · The reactions in one place

> Changes [0899](0899-what-the-policy-audit-of-18-december-found.md), whose R8 this builds, the last of its work plan;
> [0688](0688-a-workspace-founded-again.md), [0738](0738-a-lost-identity-succeeded.md)
> and [0862](0862-an-owner-who-lost-everything-and-what-comes-back.md), whose places given back or by links ran at every members
> change on their own; [0454](0454-one-place-holds-your-identity.md), whose lost key was said here as its record was taken;
> and [0112](0112-server-hardening.md) and [0121](0121-server-review.md), whose
> stale links were unlinked as the node started and at every change of topics.

**Status: 0899's R8, asked for by the owner (2026-12-18); built 2026-12-19. No record or protocol changes: the same
things are done, from one place.**

## What there was

What the policy's change brings about on a device ran from five places, each on its own trigger and each guarding
itself against running twice: `Members.giveBackPlaces` and `givePlacesByLinks` at every `members` event (gossip.ts,
after every records change, taken or made here), each with a one-run-at-a-time promise; `carryOverSpaces` as the
person accepted; `lostHere` on the `lost` event, as a revocation marked lost was taken, or from the hub for another
workspace's; and `unlinkStale` as the node started (node.ts) and at every choosing of topics (announcing.ts, retopic:
at each members change, each week, each link's expiry). `members.ts` held them among the people's view and the admin's
operations (0899's R8: 1,074 lines then).

## Decided

**One module, one entry.** `reacting.ts`: `Reacting.changed()` says the policy changed (records taken or made here, or
this device started), and runs every reaction once for it, in order: a lost key's revocation said here and its links
closed first (0454, 0708), then places given back on the founder's devices (0688), then places and claims given by this
device's links as their joins count (0738, 0862), then stale links unlinked (0112, 0121). One run at a time, one
waiting at most: a call while one waits joins it, and the run waited for begins after the call, so it sees what the
caller changed (as gossip's `membersChanged`). A run finding the records as the last run left them (their digest,
`digestOf`) does nothing: each reaction is a function of the policy as it now is, and what each has done is on record
(a grant made, a link's place done, a revocation said), so running once per change is enough.

**What the person accepts runs as they accept it.** `accept()`: spaces carried over (0689) and places given back where
this person did not found the workspace again (0702, H5), then the members told. In the same line as the runs, never
beside one.

**A link's grace is the module's clock.** After each run it works out when the next link's grace runs out (its expiry
plus the hour of 0121; a link of this device's, or a join's by any link) and runs once more then, unlinking alone.
The node no longer unlinks as it starts (the first run, as Peers starts, does), and choosing topics no longer unlinks:
an expired link's topic may be announced a moment longer, which lets no one in (its grant is checked by the clock of
the device admitting, 0121).

**The hub's word stays a call.** A revocation marked lost taken here is reacted to as the records changed; the `lost`
event is now the hub's alone, which says it in each workspace of the person's (`Peers.lostHere` → `Reacting.lostHere`,
in the same line as the runs). A claim made here (host.ts, `Peers.react`) awaits a run, as it awaited the places given
back.

**Members keeps the people's view and the admin's operations.** The five runs, their promises and `passOnAsAdmin` go;
`Members` makes the `Reacting` with what it reads and does (`ReactingWork`): 858 lines from 949.

## What the build found

- **The removed device was handed the new secret** (0916's hole, seen as a flaky test: `peers-finding`, "make the
  secret anew when a device is removed", failing one run in three on main). A device taking the removal's records
  applies the new secret and hands it to every device connected that it does not hold out (`handSecret`), before
  `membersChanged` refreshes who is out (`refresh`, `removedKeys`): in that window the removed device, still connected
  and holding the removal itself, was handed the secret and took it, its hash being the counted removal's. `handSecret`
  now reads who is out from the records (`Identity.removed`) as it hands. Found by the test's own check, which stands.
- A device starting reacts to every lost revocation on record once more (none was reacted to as the record was taken
  only): each is idempotent, a revocation once from each device (recordStore.ts), links already closed closed no more.
- The transport's own reactions stay in the node, as they are the transport's: `refresh` (who is out, who may come
  back, the keys of the week, who signs commits), `secretChanged` (the topics and the secret handed, 0916) and the
  checkpoint written (0903). They react to the same change, from `membersChanged`, and run before the module's.

## Steps

1. *Built.* **The module** (`reacting.ts`): `changed`, `accept`, `lostHere`, `close`; its work interface; unit tests
   (`reacting.test.ts`: once per change, coalesced; a lost key once; places by links; places given back by the founder
   or as accepted; the grace clock; nothing without an identity, joining or closing).
2. *Built.* **Members, Peers, the node and the host on it**: `Members.reacting`; the `members` event runs it; the `lost`
   event the hub's alone; `Peers.start` runs it; `Peers.react` for the claim (host.ts); `unlinkStale` out of node.ts
   and announcing.ts (`GRACE_MS` exported); closed with Peers.

## Not decided

- Whether the transport's reactions (`refresh`, `secretChanged`, the checkpoint) should join the module, one order for
  all: left in the node for now; they are read-only or the transport's, and run first. *Known limit.*
