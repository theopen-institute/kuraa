---
status: done
area: people
changes: [0708, 0793]
---
# 0801 · The identity played on several devices

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0929](0929-the-policy-read-checked.md).
<!-- /made -->

**Status: done.** From [0792](0792-what-the-architecture-review-of-15-december-found.md), A2.

A property test (`identity-properties.test.ts`, fast-check) plays the identity and the policy on three devices at once:
Ada's laptop (where she revokes and recovers), Bo's (an admin, who passes a lost revocation on: 0708), and Ada's phone,
stolen. The thief signs operations and commits with the phone, passes Ada's revocation of it on again, and, where they
took her identity's key too, moves it, floods moves beside its first ones past her share (0793), vouches for a device of
their own, which acts, and revokes her laptop. Ada moves her identity, revokes, recovers; each device takes what another
holds, all of it or some, in any order, through the device's own intake (judged, each maker's share kept, with shares
made small); what a device in takes or makes goes into the base (0504). Then every device takes all from every other
and reads the base. Each fix below came with the history the test shrank it to, as a plain test
(`identity-regressions.test.ts`).

## What is promised

- **Convergence.** The same records in any order make the same identities, people, cuts and policy (0616). Every device,
  once it has taken all and read the base, comes to the same people, devices, keys and policy as every other in the
  workspace; without the base, the same people and keys. Compared as the shares keep them: a device's own records past
  its maker's share it alone keeps (0793), and they are compared as the others keep them.
- **Safety** (0708, 2). Where a device of Ada's other than the phone passed her revocation of the phone on, no operation
  the phone signed counts unless one of those revocations had seen it, and no commit of the phone's but those they had;
  where only an admin's did, nothing after the revocation in the order. After a recovery, nothing the thief vouched for
  is hers, and no operation the thief's device signed after the rotation counts.
- **Liveness** (0702, 0708, 0793). Once Ada has recovered (rotated from what her laptop kept, keeping the laptop), every
  device follows her log to the key she now holds, not in dispute, and her laptop is hers, whatever the thief did with
  her old key: moves (up to three in a line), a flood of moves beside the log's first ones past her share, a vouch for
  their own device, the revocation of her laptop. Not promised: a recovery key the thief holds too (a dispute, as 0708
  says), and a line of the thief's moves longer than the share (0793's known limit).

## Decided

1. **A revocation is its person's word only from a device of theirs other than the key it revokes** (`who.ts`,
   `ownWrapped`). Ada's identity signs the key alone; the device that passes it on adds what it had seen. The thief,
   holding the phone, passed her revocation of the phone on again from the phone, with heads naming all they did:
   heads are taken together, so the revocation cut nothing.
2. **Only a key's own person's revocation cuts its commits** (`who.ts`, `cutKeysOf`, moved out of `Identity.cutKeys`).
   Any identity's key now "revokes" any key (`revocationCounts`); another member's, of a key that was Ada's, added the
   commits of their choosing to the phone's.
3. **The policy is worked out again when the key a device signs with comes** (`intake.ts`, `POLICY_KINDS` holds
   `signs`). Whose device passed a revocation on says which cut it makes (1), and the memo did not change with it.
4. **A recovery's word on the keys it keeps stands over the moves before it** (`kel.ts`, `vouchCounts`). A key vouched
   for counted only where every later event kept it; a thief's move keeping their own device alone took Ada's laptop
   from her for good, though her recovery kept it, and her laptop then revoked itself (`droppedKeys`). From the last
   rotation after the vouch, its `keep` alone says.
5. **An identity's share keeps the lines its rotations are on first** (`peopleQuota.ts`, changing 0793's ranking).
   Each rotation and every event it goes on from first; then the events that go on from a rotation; then the inception,
   other rotations and other moves, each by place, as before. A thief's flood of moves at the log's first places ranked
   before the moves Ada's recovery went on from and the moves she made after it: once those were let go of, her
   rotation was followed no more, and she was in dispute again. Ranking by the log as followed instead differed between
   a device holding its own events beside the rest and one without them. Within what an identity's keys said, the
   vouches that count come first: a flood under a key the recovery replaced pushed out what it kept.
6. **What is its makers' word in their own signatures is taken from a device out too** (`records.ts`, `judge`): key
   events, statements, X-Wing keys, and operations, as from a device never seen, which anyone can make themselves be.
   Refused, they reached only the devices that took them before the device was out: Ada in dispute on some devices and
   not on others, an operation her revocation had seen counting on some alone. And a device whose own key was revoked
   (by a thief holding the identity's key) still passes on its person's revocation (`Standing.once`: whose its key is
   or was), as `who.ts` counts it: else her laptop's revocation of the phone reached no one once the thief had revoked
   the laptop.

`PROTOCOL` stays: no record changes, only how those on record are read, as 0616's did. A device not yet updated reads
them as before, and may differ from one updated in these cases until it is.

## Known limits

- A device keeps its own records past its maker's share (0793): those it holds beside the rest can still make it rank
  others' differently than a device without them does, where what it holds puts a rotation's line in or out. The test
  compares them as the others keep them, and found none since (5).
- Before a recovery, a thief holding the identity's key makes vouches that rank with the person's own, by the key they
  are said with: a flood past the share can push out a device's vouch until the person recovers.
- A thief holding two of a person's devices can pass the person's revocation of one on from the other with heads of their
  choosing (1 only stops it from the revoked key's own device). A device of the person's whose key is revoked later
  keeps the heads it passed on before.
- Without the base, the policy is a passage (0616): a device out refuses records that are not their makers' word, so
  devices differ until the base settles it.
- An operation after a revocation in the base's order is cut even where the revoker had seen it (the order says first).
