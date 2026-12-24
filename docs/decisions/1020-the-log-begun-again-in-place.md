---
status: in progress
area: people
changes: [0136, 0702, 0753, 0915, 0941, 1013]
---
# 1020 · The log begun again in place: tidied by the owner's device, rewound by the owner, and no one's share of it counted

**Status: decided by the owner (24 December), from the seventh audit's finding on the shares. Steps 1 and 2 built (the host's side, tried between devices in tests, not on real ones); the rest not.**
The owner: *"I really don't like these arbitrary caps. Isn't there a better way to do this, to distinguish between
valid and spammy policy statements?"*; of claiming the workspace again as the answer to a log spoiled: *"is there any
possibility of rewinding the log rather than refounding the workspace? I'm concerned about buggy code, as we've seen
that happen before"*; and *"I'd like to do this properly now, rather than waiting for post 0.37. Time isn't a
problem."*

## What was wrong

Each maker that is not the owner nor an admin had a share of the policy's operations for the life of the workspace
(1,000 each, 10,000 together; a key that is no one's 16, 10,000 together: 0702 H6, 0941), and a device took no more
once it held 20,000 (0136). They were sized for a flood and are met by use: a server lets in 1,000 people and no
more; a member's 1,001st change, their leaving too, counts for nothing; and no one is told. They are for life because
the log only grows: every operation, counted or refused, is kept and read again at each start. A rule cannot tell a
flood of changes its maker may make from use; only their number can, and with no clock all agree on, a number is
counted over the whole log.

## The decision

**The log begins again, in the same workspace.** The device that writes the checkpoints (the writer, 1013) makes a
new genesis that carries the policy's state in full and says which genesis it goes on from. Every device that reads
it, signed by the writer as that device reads the chain, goes on under it by itself: it pins the new genesis and lets
go of the operations, checkpoints and links of before. No one joins again; who signs with which key stays on record
as it is. It is what claiming ownership already does (0753, 0915: a genesis with its state, read by every part of the
app), without a new owner and without anyone choosing.

Two uses of the one act:

- **Tidied.** The writer begins the log again from the state as it stands, by itself, once the log has grown
  (`TIDIED_AT` operations). Nothing changes for anyone.
- **Rewound.** The owner, by hand, begins it again from the state as it stood at an earlier checkpoint, or at an
  earlier beginning their device kept: what was made after counts for nothing, and is made again if it was meant. The
  answer to a flood, to a fraud, and to what a fault of the app has written. The dialog says what is undone.

**No share is counted.** The shares, the totals and the stop at 20,000 go from the judging. What is left is one
number that protects a device, not a rule on anyone: a device holds no more than `HELD_MOST` operations of other
makers than the owner and the admins under one genesis, and past it takes theirs alone (and what a checkpoint
places), so whoever floods it can be taken out and the log rewound. Use never meets it, as the log is tidied long
before; and it refuses nothing for good, as a new beginning puts every device on the same state again.

### What it costs, said to the owner

1. **The past is let go.** A device that held the log of before can check the new state against what it worked out
   (said in Health where it differs, and followed all the same, as a checkpoint's state is). A device that joins
   later reads from the new genesis, which its invite link names.
2. **A change in flight is not kept.** One made under the genesis of before that the writer had not counted when it
   began again counts for nothing after. (The owner was first told it would be kept across a tidying. It cannot be,
   simply: an operation is rooted in its genesis. The writer tidies only with nothing waiting at its own device, the
   maker's device says in Health which of its changes were not kept, and tidying is years apart in a workspace as
   they are used.)
3. **Open invite links end at a beginning**, as each names its genesis; they are made again.
4. **Only the writer begins again.** An owner whose writer is lost signs it out first; their other device is the
   writer then, and may. A stolen device of the owner's that is the writer can rewind too: that is fraud, and the
   workspace claimed again.
5. **A device that was away across both a change of writer and a beginning** cannot tell that the new genesis is
   the writer's: it is told to ask for a new invite link (0933's way back).
6. **Not carried over**: who took whose place by a `continues` naming a removal of before (the places given stay).

### Not touched

The limits on the records of who people are (peopleQuota.ts: how many changes of an identity, statements and
bindings a person's records may hold here) are of another kind and stay; whether they are met by use is to be looked
at apart (*Later*).

## Steps

1. **The state in full, from a policy.** A genesis's state holds all a policy is judged from that outlives its
   links: with what 0915 has, the spaces' tips of those out (1000 A1) and the spaces left to their readers (0959).
   With them the removals and drops that counted (what a reader's cutoff names), the count of handovers (so not
   lost after all: 6 below) and the keys that were servers. `Policy.state(after)` (judging.ts, `stateOf`); a judging
   begun from the state a policy says stands as that policy's, but for its links and which operations there were
   (policy-properties.test.ts). *Built.*
2. **A genesis that goes on from another** (`after`, in its state). *Built* (`begun-again.test.ts`: tidied,
   rewound, one forged by an admin followed by no one, a device that was away). As designed:
   - **What it carries beside the state.** The order the entries of who is who (changes of identities, claims on
     keys, revocations of keys) were settled in (`who`, their keys in the log): they stay on record, and of several
     claims on one key the first in the log stands (0939), so placed again in the tail's order a key could become
     someone else's. They are read as placed, before the chain's places (`log.ts`, `policyOrder.ts`). And the
     workspace's secret sealed to every device in (`secret`, as a removal carries it, 0916), so a device that had
     missed a removal's reads on: the old revocations, placed before the genesis, no longer say the secret.
   - **Made** by the writer (`Identity.beginInPlace`), from a state and the order up to it.
   - **Followed** (`Identity.goOnUnder`) by a device that holds a genesis naming its own as `after`, signed by the
     chain's writer as this device reads it (no chain yet: by a device of the owner's); of several, the least ID.
     It pins it, and lets go of the operations, checkpoints, acks, links and link revocations of before.
   - **The door** takes a genesis only where it is the pinned one or goes on from it; an operation only where it
     holds its parents; a first checkpoint only where it places the pinned genesis. So nothing of before is kept
     again from a device still behind. Asked only where the log has begun again: records of before 0915 that
     some workspaces hold (a genesis of the old form beside a start) are taken as they were.
   - **Left of it:** the seventh audit's simplifications 2 and 4 are not taken with it after all. `lacks` is now
     reached (a device that does not hold yet an entry the genesis says was settled reads the log up to it and
     waits), and `parentsFirst` still serves the logs never begun again. **To check with real devices:** someone
     put back by a rewind after a removal that made the secret anew is not among those the genesis seals it to
     (it is sealed to the devices in as the rewind is made), and is handed it as their device connects.
3. **Tidied**: the writer begins again by itself past `TIDIED_AT`, with nothing waiting. It keeps the states of the
   last beginnings, for a rewind. *Not built.*
4. **Rewound**: the owner's device begins again from the state at a checkpoint of the chain, or a beginning kept.
   The route, and the dialog that says what is undone. *Not built.*
5. **No share counted**: `shares`, `others`, `strangers` and PolicyTooLarge out of the judging and the intake (with
   the records set back and those refused remembered); `HELD_MOST` at the door (records.ts, `fullFor`: a full
   device takes an operation only from a key the owner or an admin signs with, or where a checkpoint held places
   it), said as before by the People line and Health. With no share of them counted, an operation refused of a key
   that is no one's here is no head: anyone makes such keys, and each tip of theirs was a parent of the next
   operation made. *Built* (`policy-too-large.test.ts`).
6. **Said**: Health says a beginning (tidied or rewound, by whom), a state that differs, and a device's own changes
   not kept. The wiki's Policy pages. *Not built.*

## Not decided

- Where the owner finds *Go back to an earlier point…*: with what Health says of the workspace, or under People.
- `TIDIED_AT` and `HELD_MOST`: 5,000 and 20,000 proposed, the second as large as a device has held since 0136.

## Later

- **The limits on the records of who people are** (peopleQuota.ts), looked at as the shares were: which are met by
  use over years.
- **A device's own changes not kept, made again by itself** where they still may be.
