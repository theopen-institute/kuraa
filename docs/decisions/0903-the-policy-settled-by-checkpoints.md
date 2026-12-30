---
status: done
area: people
changes: [0504, 0899]
---
# 0903 · The policy settled by checkpoints

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0916](0916-the-removal-carries-the-secret.md), [0918](0918-an-operation-names-its-person.md), [0929](0929-the-policy-read-checked.md), [0931](0931-three-holes-in-the-policys-reading-mended.md), [0939](0939-a-keys-first-claim-stands.md), [0940](0940-a-checkpoint-is-its-signing-keys.md), [0942](0942-a-handover-is-final.md), [0974](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md) and [1013](1013-one-log-read-from-the-top.md).
<!-- /made -->

**Status: decided by the owner (2026-12-18); the spike done (its findings below); built the same day (what the build
found, below).** The audit of the
policy ([0899](0899-what-the-policy-audit-of-18-december-found.md), R6) offered two ways to settle the order of policy
operations, and the owner chose the second: a `checkpoint` record in the workspace's records instead of the Autobase
of [0504](0504-the-policy-settled.md). The owner then narrowed who writes one: *"owner seems simpler and cleaner
without clear downsides"*. This record is the spike's findings and the design for the build, which replaces 0504.

The owner's design words, from the audit: workspaces are not contested goods; everyone has a copy; if the people of a
workspace disagree, the workspace splits and each side keeps its own. Nothing votes. The tech facilitates agreement
among people who are already on the same page, and keeps out those pretending to a place they do not have.

## What is decided

- **A `checkpoint` record settles the order.** Made by a device of the owner's, it names the checkpoint before it
  (none: the first) and the records it places after it (`placed`, by their keys), in the order it judged them: the
  tail as that device read it, the operations parents first then by ID
  ([0616](0616-one-evaluator-where-there-is-no-base.md), `linearOrder`), then the key revocations and the secrets'
  marks as they came to it. Its ID is the hash of what it says. Signed and gossiped as any record.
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

1. **The record kind** (`records.ts`): `checkpoint`, its `subject` the checkpoint's ID, `previous` and `placed`;
   taken from a device whose person is known here, else waited for. `checkpoints.ts` wired into `Identity.policy` in
   place of the base's order (`policyOrder.ts`, `recordOrder`): who is who first, as `movingOrder` had it, then what
   the chain places in its order, then the tail. A checkpoint also places key revocations (`revoke-key`), whose
   place says what they cut (`policyOrder.ts`, `leavingBehind`); and until [0899](0899-what-the-policy-audit-of-18-december-found.md)'s R5, the marks that a secret
   was made (`rekey`), whose order says which secret counts ([0517](0517-the-secret-by-the-order.md)). *Built.*
2. **The writer** (a module of its own, `checkpointing.ts`): on each of the owner's devices, when the records change
   and the tail is not empty, a wait of a second or two at random, then the next checkpoint as `nextCheckpoint` reads
   it, unless one placing the tail came meanwhile. Nothing on a server, nothing on any other device. *Built.*
3. **The carry** (`carries/checkpoint-from-base.ts`, scope workspace, on the owner's device alone): where
   `base-order.json` names a settled prefix and no checkpoint is on record, the first checkpoint places that prefix's
   operations in the base's order. So what the base settled stays settled, and no workspace is founded again (the
   owner's question, answered in 0899's memory of it). Every device then drops `kuraa/base/` and `base-order.json`
   ([0754](0754-transitions-marked-to-go.md)'s drops). *Built.* Your settings' store kept a base too and was missed by
   0.34.0, which carried workspaces alone: carried as one since (`carries/settings-checkpoint-from-base.ts`, scope
   settings, after its pin is moved: [0915](0915-the-genesis-carries-its-state.md), step 3). *Built.*
4. **Health.** The status says how far the chain has come (`settled` of `of`), since when the tail has waited, and
   the operation a checkpoint waits for, where one does; the sync light says, as trouble, only what is wrong: no
   device of the owner's seen for a long while with changes unsettled ([0876](0876-the-invite-and-move-pages-say-less.md): a line when wrong, nothing when right). *Begin settling again…* goes from Settings, with
   its route (`settle-again`), the `Settling` type, 0733's and 0735's words. *Built.*
5. **Autobase removed.** `policyBase.ts` (307 lines), `baseKeeper.ts` (412), `policy-base.test.ts`, the `base`
   record kind (read no more: devices on the old protocol do not sync), the base's replication over the link,
   `BaseOrder`, `Identity.takeFromBase`, `baseWriter`, `baseRecord`, `baseOrder`; the `autobase` dependency, and
   `corestore` where sealed packs (`sealedPacks.ts`) do not keep it. The wiki's Policy, Policy in full, Working
   together and Known limits pages say checkpoints. A protocol bump (`PROTOCOL` 31). *Built.*

## What the build found

Built on `worktree-policy-r6-build`, 2026-12-18, the five steps as one change (51 files, 970 lines in, 1 300 out).

- **A checkpoint places records, not operations.** The field is `placed` (not `places`, the founded record's), a list of
  record keys (`p:<operation>`, `s:<signature>`), at most 500 in one checkpoint (`MOST_PLACED`; more waits for the
  next). So key revocations and the secrets' marks are placed by the same word as operations.
- **The tail's revocations and marks keep the owner's device's order.** An unplaced revocation falls after the last
  operation its maker had seen (0708), as `movingOrder` had it; an unplaced mark after the last revocation that came
  here before it, so a mark made after a revocation stays after it (0517). The owner's device places them as it read
  them, and so the order they came to it in is everyone's. The first test over the records found the hole: with every
  revocation after every operation, a stolen key's operation fell before its revocation and counted.
- **Who may write is read along the path.** `personOfKey` says whose a key *is or was*, so a revoked device of the
  owner's would have gone on writing valid checkpoints. The chain is read with the keys cut along it: a checkpoint by
  a key whose revocation an earlier checkpoint on the path placed counts for nothing; and at a fork, a branch with a
  checkpoint by a key since revoked (as the records held say, `cutKey`) loses to one without, before length and ID. So a
  stolen device, revoked, can neither write on nor fork from before its revocation. The maker's *signing* key is what
  is judged (its latest `signs`), not its device key.
- **A checkpoint placing a record twice, or nothing, counts for nothing**, and one whose ID is not the hash of what it
  says is no checkpoint. The policy is judged again along the chain only after a checkpoint placing a genesis, a start
  or a handover; otherwise the step before's stands.
- **Who may write is judged at the chain's end, not now.** After a handover the policy as it stands says the new owner,
  but the chain's end still says the old: the old owner's device would not write (not the owner now) and the new
  owner's checkpoint would not count (not the owner then). The writer judges itself by the policy over what the chain
  places (the first checkpoint: over everything held), as the reader does; so the old owner's device places the
  handover, its last, and the new owner's write from the next. The handover test found the deadlock.
- **A secret's mark says the policy its maker had seen** (`policyHeads`, as a revocation does), and the secret that
  counts is the one named by the mark made under the latest policy, of those the last in the order. The base ordered
  marks causally, each writer appending its own; with only the owner's device placing them, a mark made before a
  removal could reach it after one made after, and the removed device's secret would have counted. The tail places
  marks after the last operation their maker had seen, as revocations are; a mark from before 0903 as under the
  earliest policy. Until 0899's R5, which does away with the marks.
- **What settling says is read when asked**, not as last noted: the status lagged the wait before a write.
- **A checkpoint written is told at once.** The base replicated itself; a record made here reaches the others only as
  the device tells them (`membersChanged`: the records made since, and a new hello). The first host test found the
  server and a copy a checkpoint behind until their next hello; the writer now tells the devices connected after each
  it writes, as the makers of links and secrets do.
- **The carried first checkpoint reaches at least the start.** A first checkpoint counts only where its own places say
  who owns the workspace (0712's start, the pin): where the base's settled prefix ended between the genesis and the
  start, the carry places through the start.
- **Every device drops the base at once.** A device not the owner's has nothing to carry: it writes no checkpoint, and
  judges by the fallback order until the owner's first checkpoint comes. The writer writes nothing while
  `base-order.json` is still there (a `TRANSITION` until 0.36), so the first checkpoint is the carry's.
- **Judging a checkpoint on intake**: taken from a device whose person is known here (`persons`, `once`), else waited
  for, like a `signs`; whether it counts is the chain's reading, not intake's, as the owner at each checkpoint is the
  order's to say.
- **What is said of settling**: `settling { settled, of, unmovedSince, waitingFor }` on the peers' status, read on every
  device; Health's `order { records, settled }` and `checkpoints { first, count, lastDay }` in place of the base's
  counts; a `checkpoint` has a share of its own among a device's writes (60 an hour, `selfWrites.ts`). *Begin settling
  again* is gone, with 0733's and 0735's words.
- **Tests.** `checkpoints.test.ts` over the records (eight cases, the spike's five among them); the identity property
  test plays checkpoints too, the stolen phone placing the tail as the thief likes, and asserts the policy alike on
  every device in that waits for no record; the finding, server, copy and carry suites say what the base's said, of
  checkpoints.

## Not decided

- Whether this goes out in the same protocol bump as 0899's R4, R5 and R7 (0.34), so phones are cut off once, or in
  one of its own first. The spike's module is ready; the bump's other three are not begun. Recommended: one bump, R6
  built first on the branch, the others following on it. *Settled by the owner (2026-12-18): one bump; the build begun.*
- Whether a checkpoint should also place the `signs` records (which log a device writes to), as the base did, or
  whether their order never matters once the base is gone. Read as never: a `signs` record names a log the base kept.
  *Settled in the build: not placed; who is who is read first, as it came.*

## Later

- A server as an opt-in settler, for an owner away for weeks: a `checkpoint` from a server the owner named so, read as
  the owner's. Not wanted now.
- The checkpoint as the place a commit's policy line points into ([0897](0897-commits-point-into-the-policys-log.md)):
  a commit naming the checkpoint its maker held, and a device waiting only until its chain is as long. *Known limit.*
