---
status: done
area: people
changes: [1045]
---
# 1055 · What an admin had taken stands when they restrict

**Status: done (2026-12-27).** Rides on protocol 36, which is not released.

The part of "Authority one way" on a restriction saying where its line is, built in the lightest form found: no
copy of the policy kept with each restriction, one set of commits in the policy's state.

## What was wrong

A change is judged by the policy as it stands when it comes (`gate.ts`). Bo changes a file while he may, and Ada's
device takes it; Ada then keeps the file to herself. A device that was off hears of both at once, refuses Bo's change,
and its merge keeps the file as it was; Ada's device, bringing that merge in, honours it, and the change it had taken
is gone ([1045](1045-mends-to-joining-and-leaving-from-failing-tests.md), fault 6, shown there by a test marked as
failing). A removal has said where its line is since 0075 (`cutoff`: what the remover's device held); a restriction
said nothing.

## Decided

1. **An operation that takes a right away says what its maker's device held.** A `perm`, a `revoke` from a group
   other than the workspace, and a `grant` that makes an admin of a group a member carry `cutoff` and `inSpaces`: the
   tips of the workspace's history and of its spaces' on the device that made it, as a removal's do. The signature
   covers them.
2. **Where its maker is an admin of the workspace, that history stands as that device had it.** The policy keeps the
   set of such tips (`stands`, `standsIn`). A change the path rules now refuse is taken all the same where it is in
   the past of one of them: the admin's device had judged it by the rules of the time, and what it took, it took.
   The work done after the line by someone restricted is refused, as before; so is work made offline before the
   restriction that the admin's device had not received (the owner's choice, 2026-12-26).
3. **What it had refused stays refused.** The admin's device kept a refused change out by its merge, and the merge is
   in the same history: a device that reads the history as standing takes the file as that merge left it. So one set
   of commits carries both what was taken and what was not, and no restriction needs the rules of its time kept
   beside it.
4. **Never for what is not the admins' to give.** Someone's own files (`@<their ID>…`) and the workspace's form
   are judged as ever; so are removals, signed-out keys and unsafe paths, which a line does not reach.
5. **A tip not here yet is waited for**, as a removal's is: the commit that might be within the line waits until the
   tip comes or the wait ends, and is then refused.
6. **Only a workspace admin's line counts.** A group's admin restricting their group says the tips too, but they
   are not read: a group's admin could otherwise name a history of their own making and have it stand in folders
   that are not theirs.
7. **The set is carried across a beginning** (`stands`, `standsIn` in the state a beginning says), so a change taken
   before one is not refused after it.

## Steps

- The operations' form and the state's (`policyOps.ts`, `judging.ts`, `policy.ts`). Built.
- The gate: a refused path within the line is taken; an absent tip waited for (`gate.ts`: `stood`, `countsByRule`).
  Built.
- The tips attached where the operation is made (`members.ts`, `adminOp`). Built.
- The test of 1045's fault turned; one that a change refused before a later restriction stays out; one of the
  wait (`gate.test.ts`). Built.

## What it costs

- An admin's device is trusted to have judged what it held. One that was wrong (a fault, or tampering) makes its
  mistake stand everywhere. That is the trust an admin has already: they could grant the right outright.
- The state grows by a few commit names for each restriction made, never pruned. A beginning could drop those that
  are in every device's past; not done.
- Devices on an earlier build of protocol 36 refuse the new form of `perm` and `grant`: they update together, as
  for [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md).

## Later

- The set pruned at a beginning.
- A restriction made by a device that held nothing of a space (a server, a device with a part of the workspace) says
  no line there, and work in that space is judged as before this record. *Known limit.*
