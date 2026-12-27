---
status: done
area: people
changes: [0070, 0708, 0903]
---
# 0942 · A handover is final

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0945](0945-a-handover-placed-with-its-keys-revocation.md), [0974](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md), [0979](0979-a-handover-the-identitys-own-act.md), [1012](1012-the-policy-reviewed-settled-work-judged-once.md), [1013](1013-one-log-read-from-the-top.md) and [1050](1050-a-change-of-owner-is-a-new-beginning.md).
<!-- /made -->

**Status: step 7 of the plan after the audit of 19 December
([0931](0931-three-holes-in-the-policys-reading-mended.md), finding 7). The owner settled it 2026-12-19: "a handover is
final". Built 2026-12-19.**

## What there was

The owner hands the workspace to someone else by an operation (`owner`, 0070), which a checkpoint of theirs places;
from the next checkpoint the new owner's devices write the order (0903). Two ways led back, both open to the one who
gave it away.

- **A chain of their own.** The former owner's device, with the key it always had, wrote checkpoints from the genesis
  that never placed the handover, more of them than the chain that did. The longer chain is read, and they were owner
  again. The rule first approved (their checkpoints beside the branch placing their handover count for nothing) did
  not hold: their chain places a handover of its own, to an identity they made, and the two branches are alike.
- **A revocation that had not seen it.** No chain was needed. Their identity revoked the key that signed the handover,
  a device of theirs saying it had seen the genesis alone (0708), and the handover counted for nothing wherever it
  was placed. That is how an owner undoes what a stolen device of theirs did, and the records do not tell the two
  apart: the same key, the same signatures.

So which a handover is had to be chosen: final, or the giver's to take back. The owner chose final.

## What is decided

1. **A handover that counted when a checkpoint placed it counts for good.** Reading the chain, each `owner` operation
   that counts as the policy stands at the end of the checkpoint placing it (over what the chain had placed till
   then, nothing after) is *final* (`readChain`, `final`). The policy is worked out with those (`policyInOrder`'s
   `final`): a final handover is applied where it falls, asked nothing again, whatever is said since of the key that
   signed it, of what it was judged by, or of the person it names. Nothing else changes: what else that key signed
   and the revoker had not seen is cut as before, the handover alone stands. *Built.*
2. **A device keeps the latest handover it followed, as it keeps the genesis** (`kuraa.handover`, the operation's ID),
   and reads only a chain of checkpoints that makes it final. A former owner's chain from before it, however long, and
   whatever revocation it places first, is no chain there. As its chain makes a later one final, it keeps that. With
   no chain held that makes it final, none is read and nothing is settled until one comes (Health says the handover
   it waits for, as a record a checkpoint places and it lacks). Let go of with the genesis, where a copy leaves for a
   claim of ownership or a folder is made a workspace of its own. *Built.*
3. **An invite link names it**, signed with the rest of what the link says, and the device joining keeps it before it
   reads a record. So someone invited after a handover is not shown the giver's chain as the workspace's by whoever
   answers first. *Built.*
4. **The protocol is 32, and nothing older is synced with** (`PROTOCOL`, `MIN_PROTOCOL`): the one bump the owner
   settled for the plan's steps (0931), made here with the last of them decided. A device from before reads another
   policy from the same records (0939 to 0941, and a handover undone), and no link naming a handover, as its
   signature covers it. So the release that carries these is a minor one, and servers move with it. *Built.*

## What it costs

- **A handover a stolen device of the owner's makes is final too**, once a checkpoint places it without the
  revocation that had not seen it: the thief's device writes that checkpoint itself, at once. It was mended by
  revoking the key; now only by claiming the workspace again (0753), which whoever holds a copy may do. The owner
  weighed this and chose it: a handover its giver can quietly take back was never given.
- Where the owner's other device places the stolen device's handover *together with* the revocation, in one
  checkpoint, it is not final, and the owner stays: the revocation is placed before what its maker had not seen.

## Not decided

- **A device that never followed the handover** reads by the rules as they were: of two chains, first the one with no
  checkpoint by a key since revoked, then the longer. So the giver, revoking the key that wrote the checkpoint placing
  their handover, still shows their own chain to a device that was offline since before it, or that joined by a link
  made before it. A link made since names the handover, which mends the second for new joins. Whether a chain that
  makes a handover final should win over one that makes none, wherever both are held: not decided; a former owner's
  chain can place a handover of its own, so it would be told by what the handover's own chain went on to, not by
  there being one. *Settled by [0945](0945-a-handover-placed-with-its-keys-revocation.md): no such rule; a device
  trusts the first handover it follows.*
- **A copy of a workspace made from your settings or a backup** (0376, 0445) is not handed the handover followed: it
  takes it from the records your own device gives it, as it reads them first. *Settled by
  [0945](0945-a-handover-placed-with-its-keys-revocation.md): as it is.*
- **A handover followed in error** (the first chain a device read was the wrong one) is kept: joining again by a link
  from the right one is the way out. Nothing in the app says so yet. *Done in
  [0945](0945-a-handover-placed-with-its-keys-revocation.md): Health and People say so.*

## Later

- More than 500 records between a stolen device's handover and the revocation in one tail would put them in two
  checkpoints, and make it final: the owner's device should place a key's revocation with what it cuts. *Done in
  [0945](0945-a-handover-placed-with-its-keys-revocation.md), and where the revocation names a change not held yet.*
