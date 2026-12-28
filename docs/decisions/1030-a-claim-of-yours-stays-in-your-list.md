---
status: done
area: people
changes: [0376, 0753, 1029]
---
# 1030 · A workspace you claimed stays in your list as you claimed it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1041](1041-a-persons-key-and-three-acts.md) and [1069](1069-a-fork-is-a-workspace-of-its-own.md).
<!-- /made -->

**Status: done**, not yet tried on devices. Asked for by the owner (2026-12-25), after
[1029](1029-a-workspaces-new-secret-from-your-list.md) left it open.

## What there was

A workspace claimed (0753) keeps its id, by which your list of workspaces has one entry for it (0376). A device of yours
that still had the workspace as it was wrote that into the entry, and the one with the claim wrote its own back, by
turns. Claiming takes you out of the workspace before, and a device that hears so stops; but it may never hear: it was
off as you claimed, and no one there is on to tell it, or the claim was made on a device already out, which says
nothing there.

## Decided

**Where your list has your claim of a workspace, a device of yours that has it as it was counts itself out of that**, as
it would on hearing that you left (`HubYours.take`, `Identity.claimedElsewhere`): it writes nothing over the entry, and
is no longer listed as holding it. Told by the claim's genesis, which the entry carries and which names you its owner,
where the owner of the copy here is someone else. The device with the claim never yields so, as you own its copy: one
of the two writes, whatever their clocks say. *Built.*

Its copy stays as it is, and is moved over as before: by an invite link to the claim, opened there.

## Not decided

- Someone else's claim joined on one device of yours, another having the workspace as it was: you own neither, so the
  two still write by turns until the other hears that you left.
  *Settled by [1069](1069-a-fork-is-a-workspace-of-its-own.md): a claim is an entry of its own.*
