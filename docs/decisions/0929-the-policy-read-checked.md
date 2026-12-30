---
status: done
area: people
changes: [0744, 0801, 0903, 0918]
---
# 0929 · The policy's reading checked

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0931](0931-three-holes-in-the-policys-reading-mended.md), [0958](0958-left-behind-and-the-statement-named-as-judging-reads-them.md) and [1106](1106-small-open-items-the-easy-ones.md).
<!-- /made -->

> Changes [0744](0744-a-workspaces-health-in-settings-workspace.md), whose Health says a reading changed by an update;
> [0801](0801-the-identity-played-on-several-devices.md), whose kept key now has its word back from the recovery keeping it;
> [0903](0903-the-policy-settled-by-checkpoints.md), whose chain is read by the order's own judge and whose
> checkpoints settle nothing that names a record not held; and [0918](0918-an-operation-names-its-person.md), whose one
> pass is checked against its rules read plainly.

**Status: asked for by the owner after 0.34.0 (2026-12-19), for 0.34.2 or 0.35: an audit of how the policy is read,
and the three weaknesses 0.34.0's bug showed mended. Built 2026-12-19.**

## What there was

0.34.0 took Mateo and one more out of App Testing on every device: a key stated by a later key of its identity had its
word end at the identity's first event, so a revoked key lost all it had signed, the first admits among it (0918,
mended in 0.34.1). Nothing said so; it was found by people missing. Three weaknesses let it through:

1. **One question answered in many places.** Whether a key counts for a person at a point of the order is worked out
   by whoOf, by policyInOrder's one pass, by the chain of checkpoints' judge of its own, by the gate, by the intake and
   by the carries; each a writing of the rule, and they drift apart.
2. **Tests that check agreement, not correctness.** The property tests asked that devices agree, never that what they
   agree on is what the rules say; and their people's devices were always stated by their identity's first key.
3. **An update re-judges all history, silently.** Since 0.34 every operation is judged again by the new code as the
   workspace opens; a mistake in it changes who is in, and nothing says that it did.

An audit of the policy's reading (who.ts, judging.ts, policyOrder.ts, checkpoints.ts, checkpointing.ts, records.ts,
gate.ts, kel.ts, the carries) found, besides:

- A. A person whose identity is in dispute (0712, 3.3) kept their devices, but every numbered operation they made was
  no one's: the statements an operation names were not read from a disputed identity.
- B. A revocation naming as seen an operation not held yet was put first in the tail, and a checkpoint settled it
  there: once the operation came, it was placed after the revocation and cut for good, though its maker had seen it
  (against 0708). A recovery whose revocations named one not held went before every operation meanwhile.
- C. The chain of checkpoints was read by a judge of its own, whose keys' word never ended by its place, while the
  device writing checkpoints asked the order's: the two could read different owners, so the owner's checkpoints
  counted for nothing and the order never settled.
- D. Judging passed over operations (parents not held, no maker, a key cut, past a share) leaving no trace.
- E. A key that a recovery left behind and a later recovery kept again (0801: a thief's move undone) had its word end
  at the first and never start again, so once revoked, all it signed since counted for nothing. Found by step 1.

## What is decided

1. **The one pass checked against a plain reading** (weakness 2). `policyPlain` (a test file) asks the rule again
   for each operation, from scratch: a key's word has ended where a revocation of it by its person that counts comes
   before it, or where its identity's changes before it say whoOf cuts it. A property test makes random histories
   (identities moved and recovered, devices stated by any key their identity has had, numbered or not, revoked with or
   without what was seen, operations by any device) and compares the two in the order made and shuffled.
   0.34.0's code fails it at once. *Built.*
2. **What it found, mended.** A key's word ends by its identity's log's own points, not the order its events came in
   (an inception placed after a move); and stops and starts again with its identity's changes, a later recovery
   keeping it giving it back (E). Whether a revocation counts is the whole log's to say; its place, where it falls.
   *Built.*
3. **A disputed identity's statements read** (A): its log stops before the fork, so what was said under it still is,
   and whether its key is still the person's is whoOf's. The statements one function (`statementsOn`), which the plain
   reading shares. *Built.*
4. **Nothing settled where it fell only for lacking a record** (B): a revocation naming an operation not held goes
   last, cutting nothing by its place until it comes; a checkpoint places the tail only up to the first record naming
   one not held (Health: settling waits for it); a recovery whose revocations name one not held goes last meanwhile.
   *Built.*
5. **One judge of the order** (C, weakness 1 in part): the chain is read by the policy as the order makes it
   (policyInOrder over what it places, arranged as the order is), and says the owner at its end, which the checkpoint
   writer asks. A device's signing key by its latest `signs`, as whoOf has it. *Built.*
6. **A reading changed by an update, said** (weakness 3, D): judging says why it passes over an operation (`parents`,
   `maker`, `cut`, `share`: `Policy.passedOver`). Each reading is kept with the records it was read from
   (`kuraa/policy-reading.json`); where the same records are read differently, which only a change of code can do, who
   is in now who was not, out who was in, in another role, and how many operations count otherwise is logged and said
   in Health for two weeks (`policy-reread.json`). *Built.*
7. **Real workspaces read again before a release** (weakness 2): `tsx dev/scripts/policy-replay.ts --against
   <last release>` reads each workspace on this Mac (or folders named: a workspace's `config` and `kuraa/records.json`)
   with this checkout's code and the release's, and says where they differ: owner, who is in, roles, operations
   counting. Before a candidate whose changes reach how the policy is read (Releasing). Against 0.34.0 it names Mateo
   and this-gavagai in App Testing. *Built.*

## Later

- The rest of weakness 1: one `wordOf(key)` for every place asking whether a key counts (the gate's personOf, the
  intake's judge, cutKeysOf, statementFor in policyMaking.ts, leavingBehind, droppedKeys), each moved to it in a merge of
  its own; "left behind" alone has three definitions (leavingBehind, policyInOrder's marks, droppedKeys).
- A key vouched for by a second identity (only whoever holds the device key could) is no one's, for the whole history:
  the first person's past word erased, and a revocation of it cuts nothing, since a cut needs one person. Its first
  person's word should stand, the second claim cutting it, placed last. *Done in
  [0939](0939-a-keys-first-claim-stands.md): the first claim the chain places stands, a later one counting for
  nothing.*
- In a dispute, a key its person revoked earlier is neither in nor cut (whoOf's `once` reads no disputed identity), so
  its past word goes; reading it would also give it all its commits (cutKeysOf), so it waits for the gate's rule.
- leavingBehind (policyOrder.ts) counts a key left behind by a change's `keep` alone, where vouchCounts lets a later
  recovery keep it (0801): such a recovery's changes go last for good. Decide it by vouchCounts. *Done in
  [0958](0958-left-behind-and-the-statement-named-as-judging-reads-them.md).*
- The genesis-from-start carry (0915) follows the start a device held when it ran; a start of a lower ID arriving
  later is never followed. Until 0.36, follow again while the pin is a start from an old-form genesis.
  *Settled by [1020](1020-the-log-begun-again-in-place.md): logs are begun again.*
- statementFor (policyMaking.ts) takes the highest number of any vouch naming the person, where judging reads only
  those by a key ever their identity's. *Done in [0958](0958-left-behind-and-the-statement-named-as-judging-reads-them.md).*
- An admit whose statement has not come yet is judged as the bare key and refused (a clash), where it could wait. *Settled by [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md): no admit is made.*
- passedOver in Health beside the clashes, and in policy-replay's comparison.
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*

## Not decided

- Whether a reread should ask the owner to confirm before it takes effect, rather than be said afterwards.
