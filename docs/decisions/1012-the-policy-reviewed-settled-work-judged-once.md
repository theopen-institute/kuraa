---
status: proposed
area: people
changes: [0942, 0974, 0979, 0711, 0937]
---
# 1012 · The policy reviewed: mends, and settled work judged once

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1013](1013-one-log-read-from-the-top.md).
<!-- /made -->

**Status: the mends built on a branch (2026-12-22); the simplification proposed, not decided.** From a review of the
policy's code as 0.36.3 has it, asked for by the owner: less to it, and sturdier.

## What the review found

The chain of checkpoints ([0903](0903-the-policy-settled-by-checkpoints.md)) settles the *order* of what is done, not
its *outcome*. Every device judges all of it again at each reading, from the genesis, by who is who as all records held
now say. So what someone's identity does today can change whether what they did last month counted. Records 0918, 0939,
0942, 0945, 0974 and 0979 each close one way that happens, and Mateo's loss in 0.34.0 was one: a
mistake in that version's code, against the rule that a key good when it signed counts, and mended in 0.34.1. The design does not
mean such things to happen; it lets a mistake in how it is read reach all that was ever done, not only what is new. The twelve files that read and judge
the policy went from 2,905 lines (0.33.0) to 4,009 (0.36.3), and were 4,961 on the branch meant for 0.37 while it held
1003.

## Mended

Each shown first by a test that failed (`policy-1012.test.ts`), unless said.

1. **A handover undone by its giver's next move** ([1011](1011-three-weaknesses-in-the-policys-reading.md), 2). It counted only
   where signed by the giver's identity's key *now*: once they moved their identity to another device, every device read
   them as the owner again, and those that had followed the handover settled nothing more. A key the identity has moved
   from counts still, as the move is that key's own word. One a recovery replaced does not, as a thief may have used it;
   but a device that followed the handover knows it counted, and goes on reading it so. *Built.*
2. **A former owner's longer chain with the same handover in it** (1011, 3): it was taken by every device, with whatever it placed
   before the handover (an admin made). A branch that ends at a handover loses to one where the new owner wrote on. *Built.*
3. **A link granted by a revoked key** let its holder in, as an admin too, where a server admitted by it. Honest devices
   refuse, so it took a server gone bad and a stolen key together. No join counts by a key whose word had ended before
   it, as by one dropped. Whoever joined just as the key was revoked, unseen by who revoked it, is refused and said so,
   and an admin makes it again: as for a key dropped. *Built.*
4. **A policy not here is not no policy.** Where the genesis a device is pinned to was not held (its records damaged and set
   aside, or not come), everything said "no policy: anyone may". Now work coming in waits for it, others' live
   edits are not taken, no one is let in, and no device manages (`Policy.awaits`). A device's own person writes on. Devices stay connected, as that
   is how it comes. *Built.*
5. **Nothing refused left on record.** Sealing, a space's readers, a device dropped and the owner's settings are tried
   before they are made, as 0937 has it for the rest. *Built, by reading, with no test of its own.*
6. **Make it again** for a space's readers is offered only to who may make it. *Built, by reading.*

The replay of this Mac's 28 workspaces reads each as 0.36.3 does. Devices on 0.36.3 and before read cases 1 to 3 as they
did, until they are updated.

## Known, not mended

- **Made-up recoveries crowd out the true one** (1011, 1). *Mended since, on the same branch: 1011 says how.*
- **A device new to the workspace that is told of no handover** still reads the giver as owner after the giver recovers their
  identity. An invite link names the handover, so this is a device let in some other way. Step 2 below closes it.
- **The secret may fall back to an older one**, for a moment: a key's revocation carries it only while the device that made it is
  in, so if that device goes with no secret of its own drawn, the one before counts again (shown on `currentSecret`; no
  honest way to it lasting longer than until the next removal was found). Step 2 closes it.
- **Two things done apart are ordered by their hash** until the owner's device settles them: of an admin letting someone in while
  the owner takes that admin out, which comes first is a coin's toss (20 of 40 runs), and can turn over as records come.

## Proposed: settled work judged once

1. **What 1003 added is kept out of 0.37.** *Done (the owner, 2026-12-22): 0.37's branch is made without it, and
   [1010](1010-an-identity-retired-without-a-new-rule.md) is there in its place.* Its placing of the changes of identities
   in checkpoints is what step 2 needs; its successors and places are not.
2. **One fold over the order, kept.** Everything the policy is judged from has a place in the order: identities' changes
   and statements too, as revocations and claims have. Who is who becomes part of the state, and judging is one function from a
   state and a record to the next state. A device keeps the state at the last checkpoint it followed, and judges only
   what comes after. Nothing later, no identity's change and no new version of Kuraa, judges it again. A checkpoint says the
   state's hash, so two devices that read it differently say so at once. A device follows the *checkpoint*, not the handover.
   - It takes the place of: the final handovers and their transition, a branch given away, `followed`, keys' words
     ending and starting again by place, the judge of the chain beside the judge of the order, and cuts by what a revoker had seen, for what is settled.
   - It must keep: a sealed space's readers' own word for who reads it (`agreed`), which each device checks as it takes a checkpoint, the
     owner's word not being enough; and the owner's devices forking, read as now.
3. **Someone let in is a grant.** An admission counts only from someone who could have made the link (0711), so their
   device can grant the place itself. Only a server admitting needs the link's signed grant. Most of the reasons a join is
   refused go, and most of where a link's state is kept.
4. **One answer to "may they?"** Judging, making, offering and letting in each write the rules again
   (`refusal`, `adminOp`, `mayRedo`, `refuseGrant`, `refuseLetIn`, `mayGivePlace`). One `policy.refuses(op, by)`.
5. **What is left over goes:** once an admin, always the owner's to change (`everAdmins`, from when things happened at the same
   time); `rule`, which `perm` replaces; the four settings of the owner's as one operation; a clash's `won` and `why`, always the
   same; and the transitions due at 0.36, still in the code.

## Not decided

- Whether 2 is built before 0.37, whose protocol is raised anyway, or 0.37 goes out without it.
  *Settled by [1013](1013-one-log-read-from-the-top.md), in its place.*
- Whether a server may settle while the owner is away (0903, *Later*): it would choose the order, and nothing else.
  *Settled: said in [1021](1021-the-writer-is-the-device-its-owner-says.md) too, and kept there.*
