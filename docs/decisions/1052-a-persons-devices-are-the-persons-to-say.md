---
status: done
area: people
changes: [0708, 0713, 1013, 1041, 1051]
---
# 1052 · A person's devices are the person's to say

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1057](1057-the-reviews-of-27-december.md) and [1067](1067-a-change-names-its-person-alone.md).
<!-- /made -->

**Status: built (2026-12-27), in four steps (below), after a trial on set and random histories.** Part 3 of the proposal
*Authority one way*, in the form the owner asked for: devices out of the workspace's record altogether, each person
keeping the record of their own. (The proposal's own part 3 put a person's devices in one chain of their identity's,
and still had each workspace's log place its events.)

## What is so today

A workspace's log holds two kinds of entry. Some are about **people**: who is in, in what role, what they may read
and change. The others are about **devices**: that a key is a person's (`vouch`), that it is theirs no more
(`revoke-key`), and each event of a person's identity (`key-event`). The primary device places both kinds in one
order (`log.ts`).

So every change is judged by *whose key made it, as the log stood just before it*. From that come: an order of its
own for claims and for cuts; changes that wait for a claim they name by number
([0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md)); "the first claim stands"; a primary
device that counts only where its key was the owner's *as placed*, and whose term ends where its key is cut *as
placed*; the people's devices in the state a beginning carries and in its hash. And beside this reading there is a
second, by all the records a device holds whether placed or not, which membership, sealing and the judging of
written work go by (`identity.ts`). Most faults of the audits of 24–26 December were a case where the two disagree.

Nothing about a device is a workspace's to decide. A person's identity signs for each device, and signs it out; no
admin and no owner has a say. The log places those facts only to give them an order.

## Decided

**The workspace's log holds people and nothing else. Whose device a key is, is read from that person's own
records, which have no order and need none.**

1. **A person's record of their devices is a set that only grows**: each device their identity signed for, and each
   it signed out. *Out wins over in*, whichever is heard first, and a key signed out is never in again (a device
   signed in again has a new key, as now, [0433](0433-a-removed-device-signs-in-again.md)). A recovery or a move of
   the identity leaves keys behind as it does now (`kel.ts`, `keep`): those are out by the same rule. The records
   travel as they do today, with each workspace's and carried to the person's others; they are no entry of any log.
2. **A change says which person makes it**, and is signed by one of their devices' keys. It needs nothing else of
   the person's record: the identity's signature for that key shows the key was theirs.
3. **What the primary device has confirmed stands**, whenever its maker's key was the person's, signed out since
   or not. A device that reads a confirmed change asks one thing: did this person's identity ever sign for this key?
   That has no "when" in it, so every device answers alike, whatever it has heard.
4. **The primary device, hearing a key is signed out, notes it in what it confirms next**: *this key signs nothing
   from here on*, after everything it holds. That note is the whole of what a sign-out does to the log, and the one
   thing of a device the log holds. It is the primary device's word on what came first, not an entry with an order
   of its own: it stands where the primary device put it. The same for each key a recovery or a move leaves behind.
5. **What a signed-out device made counts up to that note, and not after it.** So nothing is taken away from what
   was made without knowing of the sign-out (the owner, 23 December,
   [1013](1013-one-log-read-from-the-top.md)): a change the device made beside its signing out, which reaches the
   primary device before the note, counts as it does today; one that comes after is passed over, for every device,
   holding the sign-out or not. What is not confirmed yet counts on each device until the note reaches it.
6. **The primary device is a key of the owner's**: one the owner's identity ever signed for
   ([1050](1050-a-change-of-owner-is-a-new-beginning.md) fixes the owner for a log, so this too has no "when"). One
   signed out is followed no further by a device that holds the sign-out; and what it confirmed stands as far as
   the next primary device built on it, and no further. The rules for who is next are as they are
   ([1021](1021-the-writer-is-the-device-its-owner-says.md)).
7. **Written work is judged as now.** A sign-out still says, for each workspace, the commits its person's device
   had seen ([0708](0708-four-holes-in-the-identity-closed.md)), and work by the key past those does not count. That
   is the workspace's part of a sign-out, and it stays with the workspace.
8. **A server that is a member** is a member, named in the log by its key as now. A person's server is one of their
   devices as any other.

What goes: device claims, sign-outs and identity events as entries of the log, and their ranks in its order; the
waits of a change for a claim; the numbers a change names a statement by; "the first claim stands" (a change says
whose it is); the devices in a beginning's state and hash; the judging of a key "as placed"; and the second reading
as something that can disagree with the first, since both now ask the same records. With it,
[1051](1051-one-kind-of-beginning.md)'s step: a handover made as its beginning, the `owner` operation retired.

What stays: the identity's own chain of keys and its disputes (`kel.ts`); one holder signing for an identity
([0702](0702-one-holder-and-devices.md)); the person's own sealing key and how it is made anew at a sign-out
([1041](1041-a-persons-key-and-three-acts.md)), which this neither needs nor mends.

## Steps

1. **The new reading the only one.** *Built.* The log holds operations alone (`log.ts`): one placed is its maker's
   where it names them and their identity ever signed for its key; the primary device notes a key signed out or
   left behind in its next checkpoint (`o:` and the key), after all it holds; what that key made placed after the
   note is passed over. No claims, identities' changes or sign-outs as entries, no ranks or waits for them, no
   "first claim stands", no devices in the state said (its hash is another). An operation made here always names
   its maker. A primary device that notes its own key ends its term, and one signed out as the records held say is
   waited for no more.
2. **Logs of before carried across.** *Built.* A log that places a claim, an identity's change or a sign-out is
   read at its edge (the first two say nothing, the third is the note of its key), its state not compared, and is
   begun again once by its primary device, to hold operations alone. An operation of before 0918, which names no
   maker, is read as naming the one identity that ever signed for its key. Both until 0.41
   ([0754](0754-transitions-marked-to-go.md)).
3. **The handover as one record** ([1051](1051-one-kind-of-beginning.md)'s step). *Built.* The owner's identity's
   word is made with no operation, and carried by the beginning that hands the workspace on, made at once on the
   primary device with all it holds confirmed (People, a link for the owner's new identity, and `kuraa owner`,
   which confirms for itself). Each device that follows works the new state out from the one it held and the
   word. The `owner` operation is made no more; one placed by a version before is read still, and begun from,
   until 0.41.
4. **The secret a sign-out brings.** *Built.* It stands where the primary device noted its key, and after
   everything until it is noted; of two in one place, the one with the greater signature (`workspaceSecret.ts`).
   The same on every device, whatever order the records came in.

## What it costs

- **A key two identities have signed for is no one's device now.** Only whoever holds a key can make that so.
  What it made stands, as each change names its maker; the device itself is in again once signed in anew.
- **A key a recovery left behind and signed for again under the same key** is in as a device by its person's
  records, while the changes it makes are passed over once the primary device has noted it. Rule 1 says such a
  key is out for good; the reading of who is in does not say so yet (*Later*).
- **An old change whose key is first signed for after it was placed** (a key that acted before 0702 named devices)
  reads otherwise once that statement comes, where it names no maker: the one case the old form's reading is not
  the same whatever is heard. It ends as the log is begun again.
- **A handover only on the primary device**, with all it holds confirmed: from another of the owner's devices it
  is refused with words saying where to make it, as People already did.
- **Tests let go of**: those of sign-outs and statements by their place in the log, of a handover placed beside a
  sign-out, and of a handover begun by its taker's device, each a state the log can no longer be in.

- **A stolen device's last changes** count where the primary device confirmed them before it heard of the sign-out.
  So it is today. Under the owner's rule, what a thief did with it is undone by hand, or answered by a fork.
- **The primary device is believed** on which of a signed-out device's changes came in time, and that the key it
  notes is signed out at all. A device can no longer check the first for itself, and need not hold the sign-out to
  read the log as the others do. The primary device is the owner's; an owner who lies about it is answered by a fork.
- **Protocol.** The state a beginning carries, and its hash, change. Protocol 36 is not released: it goes out with
  this in it, or this is 37.

## What was tried

The rules above behind a switch (`KURAA_OWN_DEVICES=1`; `log.ts`, `policyOrder.ts`, `checkpoints.ts`,
`checkpointing.ts`), against today's with it off, on the policy's simulator.

- **Set histories** (`own-devices.trial.test.ts`, six): a change confirmed before the primary device heard of the
  sign-out stands; one made beside the sign-out and reaching the primary device before its note counts; one reaching
  it after the note is passed over, also on a device that never held the sign-out; the primary device signed out,
  the owner's one device left takes over with nothing to place; a signed-out primary device's last confirmations
  stand once the next holds them (as today, 1013); an owner who recovers on another device, leaving the primary
  device behind. Each ends with every device reading one policy.
- **Random histories** (`own-devices.random.trial.test.ts`), 300 of 30 steps in the mix of 1050's trial and 300
  weighted to sign-outs, recoveries and changes by devices signed out, the same seeds each way:

  | | devices under one log reading another policy | two logs (unsaid) | a handover undone (unsaid) |
  |---|---|---|---|
  | today, first mix | 0 | 21 (5) | 23 (4) |
  | own devices, first mix | 0 | 21 (4) | 23 (4) |
  | today, sign-outs | 0 | 13 (0) | 13 (0) |
  | own devices, sign-outs | 0 | 13 (0) | 13 (0) |

  Seed by seed the same histories split and the same handovers are undone. Who ends up in differs in 2 of the 300
  weighted to sign-outs: someone made a member again on one device beside their removal on another. Today the
  making falls after the removal because its maker's new claim on their key (after a recovery) happens to; with no
  claims in the log the removal goes after what was made beside it, as the log's own rule says (1039).
- **Today's tests**: with the switch off, all 286 of the policy's pass. With it on, 58 differ. Those looked at build
  chains by hand that place claims and sign-outs by key, read logs made by earlier versions, or assert the order of
  device entries: the old mechanics, to be rewritten or retired with them. Not each of the 58 was read.

What the trial changed in the proposal: 4 and 5. As first written, nothing a signed-out key had made and the
primary device had not confirmed counted, which took away what was made without knowing of the sign-out.

## Not decided

- **Which new secret counts** where two sign-outs each carry one. *Settled by step 4: by the place of each key's
  note.*
- **Whether a person's identity events need any order against the log at all.** 3 and 6 say not. A recovery that
  leaves the owner's primary device behind is the case to try. *Tried: none needed; the keys it leaves behind are
  noted as any signed out.* *Settled here: they need none.*
- **Logs that hold device entries today**: read as they are until the primary device has tidied once, the reading
  dropped two versions later ([0754](0754-transitions-marked-to-go.md)), with 1051's. *Done in step 2.*

## Later

- **The person's own record as one signed list**, in place of a statement for each key, so that a new device is
  told all its person's devices at once.
- **The writer handed on by the owner's identity's word.**
  *Done in [1053](1053-the-primary-device-passed-on-by-itself.md)*, in another form: the primary device names the next
  in its own checkpoint, signed by its own key.
- **A key left behind and signed for again**: out for good in the reading of who is in too, as rule 1 says.
- **The number a change names its maker's statement by** (`n`, 0713): written still and read by no one; to leave
  the form with the next change of it. *Done in [1067](1067-a-change-names-its-person-alone.md).*
- **With the transitions (0.41)**: the `owner` operation's reading, its rank in the log, a checkpoint's handovers
  made final, and the beginning made from one placed.
