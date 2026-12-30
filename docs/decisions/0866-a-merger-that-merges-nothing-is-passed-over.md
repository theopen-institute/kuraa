---
status: done
area: sync
changes: [0229, 0246]
---
# 0866 · A merger that merges nothing is passed over

> Builds what [0246](0246-the-lead-of-a-session.md) left for later: *merges by the lower key have the weakness this
> record takes out of rooms*. No `PROTOCOL` bump: nothing said between devices changes.

**Status: built.**

## What was wrong

Of two devices, one makes the merges and the other takes them ([0077](0077-one-leader-per-room.md): servers first,
then the lower key), and work a device's merger holds already is left to it
([0229](0229-the-merger-of-three.md)). The device that leaves work to its merger waited for that merge for as long as
the two were connected, however long that was. A key made to sort first would be every device's merger, and if it
never merged, it would hold everyone's work apart from everyone else's. Each device's own commits were still kept, but
they did not come together. A merger stuck for any other reason (a bug, a disk that refuses writes) did the same. Rooms
had this weakness too, and 0246 took it out of them: a holder that writes nothing is passed over. Merges had no such
rule.

## What changed

Work a device leaves to its merger, the device itself or another that holds it already, is merged here all the same
once it has waited for that merge for a minute (`HostTimings.mergerStallMs`; tests set a short one). This is the
least time rooms give a holder that writes nothing (0246), since a busy computer is slow, not stalled. The log says
so: *`<device>`'s work waited N s for `<merger>` to merge it; merged here*.

- **The wait is counted from when the work was first left to the merger**, and lasts until that work has come in, by
  the merger's merge or any other way. While the other device commits more, the wait goes on from the first. Once
  that work has come in, a new wait starts with what is still left. So a merger that is merging, however slowly or
  however much keeps coming, is waited for, and only one that merges nothing is passed over.
- **A timer brings the work in again** once the wait is over: the device's sync, or its sealed packs
  ([0757](0757-the-workspaces-own-history-sealed.md)). A device whose work waits says nothing more until it commits
  again.
- **For the workspace's branches and for spaces' histories alike**, and whether the merger is the device itself or
  another that holds its work (0229).

Passed over, the merger costs at most one merge more than was needed. If it merges after all, it merges that merge
with its own, and the other device takes the result as it is, since it holds the other device's merge. 0229's
endless merges needed two devices each merging the other's merges, at once, without end. A timed fallback gives at
most one merge per wait.

A test (`sessions.test.ts`): two devices commit apart. The one with the lower key brings nothing in, ever. Once they
meet, the other leaves its work alone for the wait, then makes the one merge itself.

## Not decided

- **A merger that merges differently** (another version of kuraa, [0071](0071-network-review.md)) is passed over
  too, after the same wait. Before, its work waited until it had merged this device's. The two then each make a merge
  of the same work, merged once more by the lower key. If that turns out to be too many merges between versions, an
  older device could be given a longer wait. *Known limit.*
