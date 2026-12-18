---
status: decided
area: people
changes: [0504, 0899]
---
# 0903 · The policy settled by checkpoints

**Status: decided by the owner (2026-12-18); the spike done (its findings below); nothing built.** The audit of the
policy ([0899](0899-what-the-policy-audit-of-18-december-found.md), R6) offered two ways to settle the order of policy
operations, and the owner chose the second: a `checkpoint` record in the workspace's records instead of the Autobase
of [0504](0504-the-policy-settled.md). The owner then narrowed who writes one: *"owner seems simpler and cleaner
without clear downsides"*. This record is the spike's findings and the design for the build, which replaces 0504
when built.

The owner's design words, from the audit: workspaces are not contested goods; everyone has a copy; if the people of a
workspace disagree, the workspace splits and each side keeps its own. Nothing votes. The tech facilitates agreement
among people who are already on the same page, and keeps out those pretending to a place they do not have.

## What is decided

- **A `checkpoint` record settles the order.** Made by a device of the owner's, it names the checkpoint before it
  (none: the first) and the policy operations it places after it, in the order it judged them: the tail as that device
  read it, parents first then by ID ([0616](0616-one-evaluator-where-there-is-no-base.md), `linearOrder`). Its ID is
  the hash of what it says. Signed and gossiped as any record.
- **The chain of checkpoints is the settled order**, read the same on every device from the records it holds: the
  longest chain of valid checkpoints from the start; of two as long, the one whose first differing checkpoint has the
  least ID. After it, what is held and not placed, parents first then by ID, as a workspace with no base is judged
  today. Settled is a prefix: holding fewer records never reads another order, only a shorter one.
- **A checkpoint is valid where its maker's device was the owner's as the policy stood at the end of the checkpoint
  before it** (the first: as it stood over its own places). A handover is placed by the old owner's last checkpoint;
  from the next, the new owner's devices write. A checkpoint by anyone else is not read, and refused by the records'
  judging as a `base` record from a non-owner is now.
- **Only the owner's devices write.** Not servers, not admins. A server stays what it is: a relay with storage,
  which makes and judges no change (0066) and now orders none either. What this gives up: while no device of the
  owner's is online, nothing settles, and the tail is as with no settling at all, open to a removed member's
  backdating until an owner's device sees it. The owner accepted this: the window closes the moment they open Kuraa,
  and the authority it depends on is weak and replaceable (0899's *Decided* under R6). A server could be made a
  settler later as an opt-in, as server-managed identity is ([0611](0611-server-held-identities.md)); nothing here blocks it.
- **A checkpoint is written at once, not on a timer**: whichever of the owner's devices holds operations the chain
  does not place writes the next, after a short random wait, and not where a checkpoint placing them came meanwhile.
  Two of the owner's devices writing at once is a fork; the spike shows a fork harmless (below), so pacing need only
  keep it rare, not prevent it.
- **A checkpoint placing an operation a device does not hold ends the chain there** on that device until the
  operation comes (0899's R2 asks every device connected, and bounds the wait). Nothing is written on top of a chain
  that waits: a device cannot fork the chain past what it lacks.
- **Settling never stops for good.** No base to begin again, no chain of bases, no `base-order.json`, no second
  store, no second replication channel, no membership to match, no odd number of indexers, no 0733 and 0735 guards.
  The owner gone for good leaves the chain where it was, the tail judged by the fallback rule, and the way on is
  founding again or claiming ownership ([0753](0753-recovery-made-simple.md)).

## What the spike found

In `core/host/src/peers/checkpoints.ts` (the reading rule and the next checkpoint, over policy entries, unwired) and
`core/host/test/checkpoints.test.ts`, 2026-12-18. Kept in the tree, as the build wires this module as it is.

- **One order from the same records, however they came.** Property-tested: every shuffle of the entries and of the
  checkpoints reads the same order and the same chain; every subset reads a settled prefix of the whole. Nothing flaps
  as records arrive.
- **Backdating closed.** An admin taken out writes a grant naming the parent the removal names, its ID ground until
  it is lower than the removal's (400 tries sufficed). By the fallback order alone it falls before the removal and
  counts. Under the checkpoint that placed the removal it falls after, and counts for nothing. This is the hole the
  fallback rule has and the base closed; the checkpoint closes it too.
- **A fork is harmless.** Two of the owner's devices each let one person in apart and write a checkpoint from the same
  previous. The chain takes the least ID; the loser's operations are in the tail, judged there (both people are in),
  and the next checkpoint, by whichever device writes next, places them. A side continued once (two long) beats the
  least ID alone: a fork from far back is pointless.
- **The pen passes at a handover.** The old owner's device places the handover as its last checkpoint; after it, a
  checkpoint by the old owner's device is not read and one by the new owner's is. A device of the old owner's that
  never saw the handover forks from before it, one checkpoint against two, and loses.
- **A missing operation waits, and the tail is still judged.** A checkpoint placing an operation not held ends the
  chain before it; what is held is judged in the fallback order after the chain; nothing is written on top.
- **What the rule costs.** Reading the chain evaluates the policy once per checkpoint to know who owned the workspace
  then. Memoised by the records' digest as the policy is today (identity.ts, `policyMemo`), it is one pass per change
  to the records. A `checkpoint` carries one hash per operation it places: a workspace's whole history is a few KB.

## Steps

1. **The record kind** (`records.ts`): `checkpoint`, its `subject` the checkpoint's ID, `previous` and `places`;
   taken only from a device whose person owns the workspace as the records stand, else refused. `checkpoints.ts`
   wired into `Identity.policy` in place of the base's order (`inOrderOf`): who is who first, as `movingOrder` has it,
   then the operations in the chain's order and the tail. A checkpoint also places key revocations (`revoke-key`), whose
   place says what they cut (`policyOrder.ts`, `leavingBehind`); and until [0899](0899-what-the-policy-audit-of-18-december-found.md)'s R5, the marks that a secret
   was made (`rekey`), whose order says which secret counts ([0517](0517-the-secret-by-the-order.md)).
2. **The writer** (a module of its own, `checkpointing.ts`): on each of the owner's devices, when the records change
   and the tail is not empty, a wait of a second or two at random, then the next checkpoint as `nextCheckpoint` reads
   it, unless one placing the tail came meanwhile. Nothing on a server, nothing on any other device.
3. **The carry** (`carries/checkpoint-from-base.ts`, scope workspace, on the owner's device alone): where
   `base-order.json` names a settled prefix and no checkpoint is on record, the first checkpoint places that prefix's
   operations in the base's order. So what the base settled stays settled, and no workspace is founded again (the
   owner's question, answered in 0899's memory of it). Every device then drops `kuraa/base/` and `base-order.json`
   ([0754](0754-transitions-marked-to-go.md)'s drops).
4. **Health.** The status says how far the chain has come (`settled` of `of`), since when the tail has waited, and
   the operation a checkpoint waits for, where one does; the sync light says, as trouble, only what is wrong: no
   device of the owner's seen for a long while with changes unsettled ([0876](0876-the-invite-and-move-pages-say-less.md): a line when wrong, nothing when right). *Begin settling again…* goes from Settings, with
   its route (`settle-again`), the `Settling` type, 0733's and 0735's words.
5. **Autobase removed.** `policyBase.ts` (307 lines), `baseKeeper.ts` (412), `policy-base.test.ts`, the `base`
   record kind (read no more: devices on the old protocol do not sync), the base's replication over the link,
   `BaseOrder`, `Identity.takeFromBase`, `baseWriter`, `baseRecord`, `baseOrder`; the `autobase` dependency, and
   `corestore` where sealed packs (`sealedPacks.ts`) do not keep it. The wiki's Policy, Policy in full, Working
   together and Known limits pages say checkpoints. A protocol bump (`PROTOCOL` 31).

## Not decided

- Whether this goes out in the same protocol bump as 0899's R4, R5 and R7 (0.34), so phones are cut off once, or in
  one of its own first. The spike's module is ready; the bump's other three are not begun. Recommended: one bump, R6
  built first on the branch, the others following on it. *Settled by the owner (2026-12-18): one bump; the build begun.*
- Whether a checkpoint should also place the `signs` records (which log a device writes to), as the base did, or
  whether their order never matters once the base is gone. Read as never: a `signs` record names a log the base kept.

## Later

- A server as an opt-in settler, for an owner away for weeks: a `checkpoint` from a server the owner named so, read as
  the owner's. Not wanted now.
- The checkpoint as the place a commit's policy line points into ([0897](0897-commits-point-into-the-policys-log.md)):
  a commit naming the checkpoint its maker held, and a device waiting only until its chain is as long.
