---
status: done
area: people
---
# 1011 · Three weaknesses in the policy's reading

**Status: all three mended** (2026-12-22): the first here, the second and third by
[1012](1012-the-policy-reviewed-settled-work-judged-once.md). Found by the reviews of [1003](1003-an-identity-retired-into-another.md)'s
branch, but in what `main` has (at `2cd06b302`), so in 0.36.3 too. The first is shown by a test; the other two are found
by reading the code, and are to be shown by a failing test before they are mended. The mends are proposals.

## 1. Made-up recoveries crowd out the true one

*Mended (`peopleQuota.ts`). An event names the hash of the recovery key, so a recovery is checked against the event it goes
on from: one made up ranks last. One whose event before is not here may be true, come early: it is kept ahead of a
thief's moves, as before, but no more of those than half the share. The identity's first event ranks before all: made-up
recoveries going on from events no one has could push it out too, and the identity with it. Vouches under a made-up key no longer
rank with the identity's own. Its tests: `people-shares.test.ts`, *recoveries anyone makes up*.*

*What is left: a thief who holds the identity's key and floods moves, together with a flood of recoveries going on from
events no one has, where the true recovery and the move it goes on from never come in one message.*

- **What.** Anyone in reach of a workspace can sign a recovery (`rot`) of anyone's identity with a key of their own. It
  recovers nothing (`kel.ts` does not follow it), but it counts in that identity's share of changes (1,000,
  `PEOPLE_MOST.keyEvents`), and `linesOf` in `peopleQuota.ts` ranks every `rot` first, true or not. Past the share,
  which of them are let go of falls to their place and hash. The true recovery can be one, and the identity then
  stays with the key it was recovered from.
- **To reproduce.** Shown on `main`'s `peopleQuota.ts` with the share at 4 and 40 made-up recoveries: the true one is
  over the share. An identity with its first event (`icp`), and its true recovery at `seq` 1. Beside them, 40 events
  `{ t: 'rot', id: <hers>, seq: 1, prior: <hash of her icp>, key: <a new key>, next: <anything> }`, each signed with its
  own new key. Then `overShares(list, { ...PEOPLE_MOST, keyEvents: 4 })`, and look whether `over` has the true one. It is
  `people-shares.test.ts`, *take no room from the true one*.
- **Tried, and wrong.** Ranking last what does not go on from the identity's first event, by keys that could make it.
  `identity-properties.test.ts` then failed (seed 792): a device was left without a true recovery. Probably it had come
  before the change it goes on from, and was let go of as made up; not traced.
- **Perhaps.** Rank last only what is held with the event it goes on from and is not made by a key that one names; one
  whose `prior` is not here yet ranks as now. Those could still be made up, with a `prior` no one has, so they need a
  bound of their own.

## 2. A handover undone by what its giver does after

*Mended (1012): signed by a key the identity has moved from since, a handover counts still; signed by one a recovery
replaced, only on a device that followed it, as a stolen key could have made it. Its test: `policy-1012.test.ts`.*

- **What.** A handover by the giver's identity ([0979](0979-a-handover-the-identitys-own-act.md)) counts only if signed
  by the identity's key *now* (`judging.ts`, `case 'owner'`; `identityKeyNow` in `who.ts`), and now is by the identity's
  whole log, whatever was said after the handover. Reading the chain, `readChain` asks this again to say which
  handovers are final ([0942](0942-a-handover-is-final.md)). So once the giver moves their identity to another key, or
  recovers it, the handover may be read as never having counted. A device that followed it may then find no chain that
  makes it final and settle nothing; one reading the workspace anew may read the giver as the owner.
- **To reproduce** (not run). Ada founds a workspace, adds Bo, and hands it to Bo by her identity's act; her device
  places it in a checkpoint. Read it with `recordOrder` and `policyRead`: Bo owns it. Add to the records a `mov` of
  Ada's identity to a new key, and in a second case a `rot` by her recovery key. Read again, with the handover followed
  given and without: Bo should own it still, and `final` should name the handover.
- **Perhaps.** Judge the act by the identity's log as it stood when the act was placed. 1003's branch did it by having
  checkpoints place each change of a log, which is a large part of what it added. A smaller way is to be looked for
  first.

## 3. A former owner's longer chain with the same handover in it

*Mended (1012): a branch that ends at the handover loses to one the new owner went on from. Its test:
`policy-1012.test.ts`.*

- **What.** A device that followed a handover reads only chains that make *that operation* final (`readChain`:
  `finalOf(e.step).includes(handover)`), and of two branches that both make it final neither loses by it
  (`givenAway`), so the longer is read. The former owner can write another chain from before the handover, longer, that
  places what they like first (an admin made, a key dropped) and the same handover after. Every device takes it, those
  that followed the handover too.
- **To reproduce** (not run). Ada founds a workspace and adds Bo. Her checkpoint C1 places the handover to Bo, and
  Bo's C2 goes on from it. Ada's device then writes, from the genesis, D1 placing a new operation of hers that makes
  Cy an admin, D2 and D3 placing anything, and D4 placing the handover to Bo. Read with the handover followed: D1 to D4
  should lose to C1 and C2, and Cy should be no admin.
- **Perhaps.** A device keeps, and an invite link names, the checkpoint that made the handover final, not the operation
  alone. That changes what a link says, so it is a question of the protocol too.

## Steps

1. A failing test of each. *Done.*
2. Each mended. *Done.*
