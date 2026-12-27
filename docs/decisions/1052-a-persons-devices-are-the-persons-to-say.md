---
status: proposed
area: people
changes: [0708, 0713, 1013, 1041, 1051]
---
# 1052 · A person's devices are the person's to say

**Status: proposed (2026-12-27); to be tried on random histories before anything is built.** Part 3 of the proposal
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

## Proposed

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
4. **What is not confirmed yet counts while its maker's key is not signed out**, by what the reading device holds.
   Two devices can differ on it for a while, as they can today on anything not yet confirmed; it ends as the
   sign-out reaches them, or as the primary device confirms the change.
5. **The primary device confirms nothing made by a key it holds signed out.** This is the whole of what a sign-out
   does to the log: the order between a device's last changes and its signing out is the primary device's act, not
   an entry.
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

## What it costs

- **A stolen device's last changes** count where the primary device confirmed them before it heard of the sign-out.
  So it is today. Under the owner's rule, what a thief did with it is undone by hand, or answered by a fork.
- **The primary device is believed** on which of a signed-out device's changes came in time. A device can no longer
  check that for itself. The primary device is the owner's; an owner who lies about it is answered by a fork.
- **Protocol.** The state a beginning carries, and its hash, change. Protocol 36 is not released: it goes out with
  this in it, or this is 37.

## To be tried first

On the policy's simulator, behind a switch, as 1050 was: the rules above against today's, on the set histories of
the audits and on random ones (sign-outs, recoveries, a signed-out primary device, changes made beside each),
counting

- **whether every device reads the same policy** once all have met (the measure that matters: 3 and 4 claim it);
- a settled change undone, and whether it is said;
- the workspace going on as two.

## Not decided

- **Which new secret counts** where two sign-outs each carry one. Today the log's order picks
  (`workspaceSecret.ts`); with sign-outs out of the log something else must: each naming the one before, or the
  secret staying as it is and only what is sealed made anew (the proposal's part 6).
- **Whether a person's identity events need any order against the log at all.** 3 and 6 say not. A recovery that
  leaves the owner's primary device behind is the case to try.
- **Logs that hold device entries today**: read as they are until the primary device has tidied once, the reading
  dropped two versions later ([0754](0754-transitions-marked-to-go.md)), with 1051's.

## Later

- **The person's own record as one signed list**, in place of a statement for each key, so that a new device is
  told all its person's devices at once.
- **The writer handed on by the owner's identity's word.**
