---
status: decided
area: people
changes: [1020, 1050]
---
# 1051 · One kind of beginning

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1052](1052-a-persons-devices-are-the-persons-to-say.md).
<!-- /made -->

**Status: decided by the owner (2026-12-27: "pass it to part 3"); its one step is built with part 3.** Part 2 of the proposal *Authority one way*, as it stands after
[1050](1050-a-change-of-owner-is-a-new-beginning.md) and the owner's rule that fraud is answered by a fork.

The proposal found the log beginning again in three ways, each believed by a rule of its own: tidying, on the
writer's word ([1020](1020-the-log-begun-again-in-place.md)); a handover, an operation in the log with an order of
its own; a claim of ownership, a fork ([0753](0753-recovery-made-simple.md)). It asked for one record and one check.

## Where it stands

All three are one record now, a genesis, and a device asks one question of it: *is it of the owner I know, or does it
carry that owner's word?*

| | the record | who follows it |
|---|---|---|
| tidying | a genesis that goes on from this one, the same owner | every device, on the writer's word |
| handing on | the same, naming a new owner and carrying the giver's identity's word (1050) | every device that has not gone on by itself |
| claiming | a genesis that goes on from none | no device by itself: its person joins it |

## Decided

1. **A handover is made as its beginning, in one record.** Today it is still two: an `owner` operation, which the
   writer places, and then the beginning (1050). Between them stand a rule for a handover placed and not yet begun
   (`handedAt`), the new owner's device finishing what the giver's did not, and an exception for a handover by a
   link. The app already asks for a handover only on the primary device (`members.ts`, `makeOwner`), so nothing
   needs the operation: that device makes the beginning itself, with the word, and those three go. `kuraa owner`
   is held to the primary device too. The `owner` operation's own rules (its rank in the order, a handover final
   against what is placed after it, [0942](0942-a-handover-is-final.md)) are read until no log holds one: the
   writer tidies once where its log does, and they go two versions later
   ([0754](0754-transitions-marked-to-go.md)). *Not built: built with part 3 (a person's devices in their own
   record), which reworks whose devices are the owner's and leaves entries of its own to retire, so that one
   tidying and one transition serve both. Nothing devices read changes by it, so no release waits for it.*

## Weighed and not taken

- **Tidying checked, not believed** (a device checking the state a beginning carries against the log it holds, and
  asking for the chain first). It guards against the owner's own primary device lying about who is in. That is
  fraud by the owner, answered by a fork.
- **Each device making again, under a beginning, what it had made that was not placed.** Tried
  (`every-beginning.test.ts`): someone an admin let in while the primary device was away, the log tidied before it
  heard, is not in afterwards. Making the join again by itself needs the link it came by, which ends with the log,
  and three devices each making their part anew. It is said on the admin's device and on theirs (*1 change you made …
  may not have been kept*), and letting them in again works. Rare, and mended by hand.
- **A change to what is sealed, not yet placed, that keeps a device from following a beginning** (1020, the third
  audit). Following would unseal, unsaid, what its person sealed; the device stays, and Health says it does not
  match. Left so.
- **A claim that goes on from the log it left**, so that the two could be told of each other as two copies are
  (1050, 7). The fork interface's.
