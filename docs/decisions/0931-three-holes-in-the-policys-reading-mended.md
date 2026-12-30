---
status: done
area: people
changes: [0903, 0929]
---
# 0931 · Three holes in the policy's reading mended

**Status: asked for by the owner (2026-12-19) after an audit of the policy's code as it is; its plan's steps 1–3,
built 2026-12-19. The plan's other steps are records of their own, as they are begun.**

## What the audit found

An audit of the code that reads the policy (policy.ts, policyOps.ts, judging.ts, who.ts, policyOrder.ts,
checkpoints.ts, checkpointing.ts, records.ts, the intake), each suspicion tried with signed records. The judging of
one operation after another in a fixed order held: no operation gained a role it should not have. The holes were in
what fixes the order, in who is who, and in the limits:

1. ~~A revocation of the owner's signing key by anyone's identity, placed, stopped the owner's checkpoints counting,
   so the order never settled again.~~ *Step 1.*
2. ~~An unlink was judged by its link and group, and said by its link alone: an admin of one group shut a link to the
   workspace on every device that would let someone in by it, though a join by it counted.~~ *Step 2.*
3. ~~A device of the owner's dropped in the policy still wrote checkpoints that counted.~~ *Step 3.*
4. A space may still be made without a nonce: someone copying a new space's ID, their operation's hash ground below
   its maker's while neither is placed, becomes its maker.
5. The limit of operations kept (20,000) counts those judging passes over, and new operations name them as parents:
   junk taken a thousand at a time fills it, and then the owner's own are refused. Keys that are no one's draw on the
   share all members have together.
6. A checkpoint's writer is read from its device's latest `signs`: a later one naming another key ends every
   checkpoint the device wrote.
7. A former owner writes a longer chain from the genesis that never places the handover, and is owner again.
8. A key vouched for by a second identity is no one's for the whole history (0929, *Later*): reachable by someone
   taken out, whose records of who they are are still taken, and it takes out everyone they let in.

## What is decided

1. **Only its own person's revocation stops a key writing checkpoints.** Reading the chain, a revocation placed cuts a
   signing key only where it is by the person whose key it is, or was, and counts by their identity's log
   (`ChainJudge.revokes`: `revocationsCounting`, and the key's person). Any identity's key signs a revocation naming
   any key, and a member's device passes it on; it is placed as before, and cuts nothing. *Built.*
2. **An unlink says what judging does.** An unlink by an admin of the workspace shuts the link for every group,
   whatever group it names: the group says only who may make it, and a device unlinking a link it did not make can
   only guess it (it guessed the workspace, which did nothing to a group's link). One by an admin of a group alone
   shuts it for that group. `Policy.unlinked` holds the first, which every reader that knows no group asks;
   `Policy.unlinks(link, group)` is what judging refuses a join by, and what a device asks before it lets someone in
   or makes the unlink again. *Built.*
3. **A key dropped writes no checkpoint.** A checkpoint counts only where its writer's signing key is not dropped as
   the policy stands at the end of the one before it; the policy is judged again after a checkpoint that places a
   drop, as after a handover. *Built.*
4. **The replay says the chain too.** `policy-replay.ts` compares how many checkpoints the chain holds and how many
   records wait, beside who is in: a chain read shorter is an order unsettled, and no one is out by it. *Built.*

On this Mac's workspaces, read with this and with main: no difference.

## What it gives up

- A drop is made by a signing key, and a stolen device of the owner's holds one as good as any: two of the owner's
  keys dropping each other on two branches are told apart by nothing but length. A device of one's own lost or stolen
  is revoked by its person's identity (Remove this device), which no device can answer in kind: that is what taints
  its branch. Step 3 ends the plain case, a dropped device writing on in the chain that placed its drop.

## Not decided

- Whether steps 1–3 need a protocol number of their own. They change how the same records are read: a device of
  before reads a chain shorter than one with this does (step 1, where a fake revocation is on record), or longer
  (step 3), and counts a join this refuses (step 2, where an admin of the workspace named another group). None is on
  record in any workspace at hand. The plan's later steps change more; recommended: one bump for them all.
  *Settled by the owner (2026-12-19): one bump for every step of the plan, made with the last of them: 32, with
  [0942](0942-a-handover-is-final.md), the oldest still synced with too.*

## Later

- A space made only with a nonce (finding 4). *Done in [0932](0932-a-space-made-only-with-a-nonce.md).*
- Junk kept out of the limits (finding 5): heads only of operations judged; those passed over let go of first; an
  allowance apart for keys that are no one's. *The heads and the allowance done in
  [0941](0941-junk-kept-out-of-the-heads-and-the-members-share.md); what a device keeps is known and left for now, by the owner (its Later).*
  *Done in [0941](0941-junk-kept-out-of-the-heads-and-the-members-share.md).*
- A checkpoint that names its signing key and is signed by it (finding 6). *Done in
  [0940](0940-a-checkpoint-is-its-signing-keys.md).*
- A handover made final (finding 7): proposed, the giver's checkpoints on a branch beside the one placing their
  handover count for nothing. The owner's to settle. *Found since (2026-12-19): that rule does not hold (the giver's
  chain places a handover of its own, to an identity they made, and the two branches are alike). Each device
  remembering the handover it followed, and reading only chains that place it, would; the owner agreed to it. But
  there is a shorter way back, which no chain is needed for: the giver's identity revokes the key that signed the
  handover, by a device of theirs, as having seen the genesis alone (0708), and the handover counts for nothing
  wherever it was placed. That is what takes back a stolen device's handover, and the records do not tell the two
  apart. Which a handover is was the owner's to settle: final, a stolen owner's device then mended only by
  claiming the workspace again (0753); or the giver's to take back.* *Done in
  [0942](0942-a-handover-is-final.md): the owner chose final.*
- An operation judged by the person it names alone, whatever another identity claims of its key (finding 8; 0929's
  *Later*). The owner's to settle, for the operations from before 0.34 that name no one. *Done in
  [0939](0939-a-keys-first-claim-stands.md): the owner chose the checkpoints placing each claim, the first standing,
  which covers those operations too.*
