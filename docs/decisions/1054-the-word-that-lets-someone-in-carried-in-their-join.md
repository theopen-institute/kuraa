---
status: done
area: people
changes: [0075, 0711, 1013, 1040]
---
# 1054 · The word that lets someone in, carried in their join

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1057](1057-the-reviews-of-27-december.md).
<!-- /made -->

**Status: done (2026-12-27).** Rides on protocol 36, which is not released.

The part of "Authority one way" on ways in, built as its two reviews and the owner chose
([0711](0711-only-those-who-may-invite-let-people-in.md) kept: only a device that may invite lets anyone in, by
either kind of link).

## What was wrong

Someone let in by a link was in by two operations of the policy made on two devices: the `admit` of the device that
let them in, and their own `join`, which counted only where an `admit` of its link and key stood before it. The two
were made beside each other, so the log had a rule of its own to hold a join back for its admit, a second for the
ring where the admit rested on the join, and a third for two such rings; four audits found faults in them. A device
that could not write its `admit` used a link up and let no one in. And a link for one person was kept as used in a
record of its own, written as someone was let in and before their join had come, so a join that stopped midway left
the link used for good, which a further rule then let its own holder past.

## Decided

1. **A join carries the word of the device that let its maker in**: that device's signing key, when by its clock,
   and its signature that it let the holder of the join's signing key in by that link, in this workspace and under
   this beginning (`letIn`; `kuraa-let-in`). The device checks the link as before, by its own clock, and sends the
   word with the welcome. Nothing is said in the policy by the device letting in.
2. **The join is judged alone**, where it falls: its word is that key's, the key was not dropped or signed out by
   then, and whoever signs with it could have made the link there (an admin of the group; the owner, for a link that
   makes admins or one for a server; a server, for a link for one person). It waits for nothing: the log orders it
   as any operation.
3. **The join that counts uses its word up.** Made again (someone taken out of a group, trying the same join), it
   counts for nothing until a device that may lets them in again, which is a word of its own.
4. **A link for one person is used once a join by it counts**, as the policy has always read it. No device keeps it
   as used before that, and a join that stopped midway is let in by it again as at first.
5. **A refusal is said as a code** beside its words (`others`, `server-one`, `again`, `awaited`, `older`,
   `removed`): the device turned away acts by the code, and reads no one's words.

## Steps

1. *Built.* The join's word, judged and used up (`policyOps.ts`, `judging.ts`); the join's wait for its admit taken
   out of the log's order (`log.ts`).
2. *Built.* The device letting in gives its word and writes nothing (`admission.ts`, `inviting.ts`); the welcome
   carries it, and the join is made with it, or again where its maker is not in by the one made (`welcomes.ts`).
3. *Built.* Used links read from the policy; the record of a link as used no longer written.
4. *Built.* The refusal's code (`link.ts`, `hearing.ts`, `join.ts`).

## What it costs

- **Logs of before are read by the rule of before until begun again.** An `admit` and a join without a word are
  still read (`TRANSITION(1054, until 0.41)`), and a log that places an `admit` is begun again once by its primary
  device, as a log of before 1052 is. A join made before the update and not yet placed, whose `admit` came after
  something the join's own order does not reach, may count for nothing: its maker joins again.
- **A device at an earlier build of protocol 36** refuses a join with a word, and lets no one in whose join a newer
  device counts. Every device updates together, as for 1050 to 1053.
- **A link for one person lets a second holder in for the moment** between the first being let in and their join
  reaching the device asked: both are welcomed, and the policy counts the first join. Before, the gap was the time
  the record of its use took to arrive.
- **Whoever a key let in beside its being dropped is in**, where their join falls before the drop: a join is its
  maker's, and nothing is taken away from what was made beside a removal (1013). A key signed out and noted before
  the join lets no one in.

## Later

- **The ten minutes for which a device let in counts as in before its join has come** (`admission.ts`, `letIn`).
  A device that knows the secret and is not known to be in is asked to show it is, and its join shows it; the list
  is then a round trip saved, and what a server keeps a joining device's remote by until its join comes. Not taken
  out here.
- **A link closed one way.** A link is closed by `unlink` in the policy and by a `revoke-link` record beside it. In
  a workspace with a policy only an admin's device makes a link, so the record adds nothing there; it is still what a
  workspace without a policy reads. It goes with those.
- **One journal for a way in** ([1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), Later).
  *Settled: said in [1064](1064-one-answer-each.md) too, and kept there.*
- **A live ask to join without an admin's device on**, where there is no server: weighed as (b) in "Authority one
  way" and not taken, as it loosens 0711.
  *Decided against: it loosens [0711](0711-only-those-who-may-invite-let-people-in.md).*
