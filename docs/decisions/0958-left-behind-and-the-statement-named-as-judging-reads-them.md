---
status: done
area: people
changes: [0806, 0918, 0929]
---
# 0958 · Left behind, and the statement named, as judging reads them

**Status: two of [0929](0929-the-policy-read-checked.md)'s Later items, asked for by the owner (2026-12-20); built
2026-12-20.**

## What there was

Two places asked whether a key counts by a rule of their own, where judging reads it otherwise (0929, weakness 1):

1. **Which changes leave keys behind** (policyOrder.ts, `leavingBehind`). An identity's changes that leave keys
   behind go after the last operation its person's revocations of those keys had seen, else last (0806). A key counted
   as left behind once any change's `keep` lacked it, though a later recovery kept it again (0801: a thief's move
   undone), and its person never revokes a key that is still theirs. So the thief's move, the recovery and every
   later change of that identity went last in the order for good, whatever the person revoked.
2. **The statement an operation made here names** (policyMaking.ts, `statementFor`). It took the highest number of any
   statement naming the person for the key, whoever signed it, where judging reads only those signed by a key ever
   their identity's (`statementsOn`). A statement naming them by any other key (0939: whoever holds the device's key
   can make one) with a higher number made this device's operations name one judging never reads, so they counted
   for nothing.

## What is decided

1. **Left behind by vouchCounts' rule.** A key is left behind where no statement of it counts by the identity's log as
   far as that change (kel.ts, `vouchCounts`) and none counts again further on. A change that stops a key's word that a
   later one gives back moves with it, so the key's word does not stop in the order where the log gave it back. A
   thief's move undone by a recovery keeping every key now leaves nothing behind, and stays with who is who at the
   start of the order; one whose recovery leaves the thief's devices behind goes after what the person's revocations
   of those devices had seen, as 0806 has it. *Built.*
2. **The statement named, as judging reads it.** `statementFor` takes the number from `statementsOn`, the one function
   judging reads statements by. *Built.*

Both are pure over the records, so every device reads the same. Only the place of an identity's changes in the order
moves, and only for a history with such a recovery or a key stated again after a change left it out; what counts
hardly can: judging reads who is who from the whole records, and a key's word ends at its revocation, no later than
the changes now placed after it. Read against main, each of this Mac's workspaces is read the same (`policy-replay`),
its records in the same order.

The property test of the plain reading (0929, step 1) now reads its random histories in the order as arranged too.
