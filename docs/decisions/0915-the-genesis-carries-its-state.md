---
status: done
area: people
changes: [0712, 0747, 0753, 0899]
replaces: [0746, 0819]
---
# 0915 · The genesis carries its state

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1020](1020-the-log-begun-again-in-place.md) and [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

> Changes [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md), whose fresh start follows a genesis as a second
> operation; [0747](0747-left-behind-by-the-break-said-and-mended.md), whose People says whose start is not followed;
> [0753](0753-recovery-made-simple.md), whose claim's genesis is foreseen from its owner alone; and
> [0899](0899-what-the-policy-audit-of-18-december-found.md), whose R4 this builds. Replaces
> [0746](0746-where-the-policy-begins-the-records-say.md), where the policy begins worked out from the records each time,
> and [0819](0819-a-start-held-whole-by-its-genesis.md), a start held whole by its genesis: there is no start apart from
> the genesis any more.

**Status: 0899's R4, asked for by the owner (2026-12-18: "merge, then start R4"); built in the one protocol bump with
[0903](0903-the-policy-settled-by-checkpoints.md) (31, in 0.34).**

## What there was

Since 0712 a workspace's policy began with two operations by the same key, one after the other: a `genesis` naming its
first admin, and a `start` saying its whole policy as it stood (owner, groups, permissions, spaces, servers, keys
dropped, publications, sealed or not), from which every device judged it by one set of rules. The start was made so
that workspaces from before 0712 could be carried over (their owner's device signed their policy as it was, once), and
every new workspace has had one straight after its genesis since, its owner its one admin. A device kept the genesis
it trusted (`kuraa.genesis`) and worked out from the records, each time, which start of it to follow (0746: `startFrom`,
`whyNotFollow`, some two hundred lines): the owner's, by the genesis's word, going on from that genesis, lifting no drop.
What the device was pinned to (the start) differed from what it kept (the genesis), the base's order had to begin with
the start the device would follow, links named the start, commits named it, and a start whose own parents a device had
let go of had to be held whole by its genesis instead (0819). A workspace whose genesis had no start waited for its
owner (`Policy.waiting`), with People saying so in four ways (0747) and Begin again… to make a start.

## Decided

**The genesis carries its state.** One operation begins a workspace: `genesis`, with the state the start used to say
(`GenesisState`, 0712's `StartState`): its owner is the state's owner, its admins the state's. The pin is the genesis,
always: what a device keeps, what every link names, what commits name, what the first checkpoint places first. Nothing
is worked out about where the policy begins; nothing waits for its owner. Founding a workspace, and founding it again
(a claim, 0753), makes the one record.

**A workspace from before is read as one.** Its records hold a genesis of the old form (`admins`) and a start from it;
the start that its devices followed is its genesis now: read as a genesis with the start's state and no parents, its ID
its own, so that links, commits and checkpoints naming it go on naming it. A carry on each device moves the pin it kept
from the old genesis to that start, once, by the rule 0712 followed it by (the carry holds that rule, and goes with it).
A device pinned to an old genesis with no start of it to follow (a workspace never started, judged no more until now)
has nothing to carry (the log says why each start is not followed): it reads the genesis as one whose state is its
owner alone, the owner its one admin, and what follows it is judged by today's rules from there. `TRANSITION(0915, until 0.36)`: the old forms read, the carry, and the first checkpoint's
reach.

**One protocol bump with 0903.** A device of before would drop the new genesis as unreadable and judge the workspace as
having no policy, so the floor rises to 31 (`MIN_PROTOCOL`), as 0903's checkpoints already needed: a device on 30 or
older does not sync until it is updated. The floor holds in a sealed workspace too (`minProtocolFor` never below it),
whose own floors (27, 30) are under it now.

## Steps

1. *Built.* **The operation.** `genesis` with `state`; the `start` kind made no more, read as a genesis during the transition
   (`SignedOp`: what records hold, as signed; `PolicyEntry`: what judging reads). Judging from the pinned genesis's
   state; `Policy.waiting`, `waitingPolicy` and `droppedByOwner` gone; `start.ts` gone, `firstState` in policyOps.ts,
   `foundedState` in founding.ts.
2. *Built.* **The pin is the genesis.** `Identity.pin` is what is kept; `setPin` keeps it; `followStart`, `startNotFollowed`,
   `mayBeginAgain`, `pinIn`'s start, `startFrom` and `followable` gone; `wholeOps` holds a start whole by itself. A
   claim's genesis foreseen from the state it will have (`genesisOf`), which `Founding` carries.
3. *Built.* **The carry** (`carries/genesis-from-start.ts`): where the pin kept names a genesis of the old form and a
   start from it is on record that its devices followed, by 0712's rule, the pin moved to that start; needed no more
   where none is followed, which the log says, with why. *Built after 0.34.0:* the same in your settings' store
   (`carries/settings-genesis-from-start.ts`, scope settings, listed before `settings-sealed`). The store is a workspace
   judged as any (0830) and 0.34.0 carried workspaces alone: a computer of yours read its settings from the old genesis,
   its owner alone, turned away the servers it had handed them to ("the link was used, or revoked", every 30 s on
   kuraa.theopen.institute), and `settings-sealed`, reading them as never sealed, sealed them again (a `sealed` from the
   old genesis, which the moved pin passes over).
4. *Built.* **People and Health say nothing of waiting**: the four waiting states, Begin again…, Health's line and the route's
   `waiting` gone; a claim's dialog says there is no owner where there is no policy.
5. *Built.* **The protocol floor** at 31, held in sealed workspaces too, with the wiki's Policy, Policy in full and Working together pages said anew.

## Reserved for 0914

[0914](0914-a-workspace-unsealed-by-its-owners-choice.md) founds a workspace unsealed by its owner's choice by writing
`sealed: false` into what the workspace begins with, and unseals one by an owner-only operation. The state's `sealed`
is a boolean here (`true`, sealed as founded; `false`, founded unsealed; absent, not said, as in every genesis carried
from a start of before, which 0778's carry seals), read, signed and sent as such, so that 0914's first step needs no
bump of its own once 0.34 is out; nothing writes `false` until it is built. Its operation is a new kind, which rides
this bump only if it is built before 0.34 ships.

## Not decided

- Whether a workspace never started, read now from its old genesis with its owner alone, should rather be begun again by
  its owner as 0712 step 5 had it. None is known to exist: every workspace of the owner's and the testers' was founded
  or started on 0.29 or later. *Dropped: none is known to exist.*

## Later

- The transition (the old forms read, the carry, the first checkpoint reaching the start) goes at 0.36. *Settled by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md): the old forms stay read, as
  workspaces in use still begin with them.*
