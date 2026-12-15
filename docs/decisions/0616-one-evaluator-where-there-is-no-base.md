---
status: done
area: people
changes: [0504]
---
# 0616 · One evaluator: the policy in one order where there is no base too

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0806](0806-the-recovery-key-opens-and-finds.md).
<!-- /made -->

> Answers [0613](0613-what-the-core-review-of-10-december-found.md)'s 2C. Changes how a device with no base's order
> works the policy out ([0078](0078-restrictive-wins.md)'s rules, kept there by
> [0504](0504-the-policy-settled.md) step 3: "until a device has the base's order, its policy is worked out as before").
> No `PROTOCOL` bump and no rules version: every device is updated together (0504).

**Status: accepted; built.** Its cost where there is no base (below, *What it does not settle*) was put to the
owner with two alternatives (a guard for that case alone, or keeping 0078's evaluator); the owner (2026-12-10): *"do A"*,
this record as built.

## What was there

Two evaluators. Where a device had the base's order, `policyInOrder` (who.ts) judged each operation by everything
before it in that order, and what had come that was not in it yet after it, placed by `movingOrder` (parents first, then
by ID). Where it had none (a device still joining, a base not yet opened, a workspace its owner's device has not
moved), 0078's `evaluate` (policy.ts, about 430 lines: `apply`, `fold`, `settle`, `rings`, `build`, `claimsOf`, the
permissions and audiences narrowed together) judged each by its own past, and of two made at the same time the one
giving less counted. So a device without the base could hold another policy than its peers: a grant and a removal made
at the same time came out by restriction on one, by position on the other.

## What is decided

- **Where there is no base's order, every record held, in `movingOrder`, through `policyInOrder`**: who is who first,
  the operations parents first then by ID (`linearOrder`), each revocation and mark of a held key after the last
  operation its maker had seen. The rule a device with the base already applies to what its order lacks, and the order
  a workspace moves into its base in. `Identity.policy`, `devicesIn`, `devicesOf` and `proven` all take it (`proven`
  from the base's order where there is one, as `policy` does).
- **0078's evaluator is gone**: `evaluate`, its settling of what was made at the same time, its fast path along the
  line, `WORK_MOST`; the state's fronts of permissions and audiences narrowed together, which in one order were never
  more than one. `linearOrder` stays (`movingOrder` uses it). A clash is now only `refused`, with why (`once`, a join
  by a link for one person used before it, was already refused, `linkUsed`, in one order).
- **`PolicyTooLarge` only past `OPERATIONS_MOST`.** Operations made side by side cost no more than one after another
  (before, each was put together from its own past: hundreds side by side were too many to work out).

## Which of 0078's rules no longer hold where there is no base

All of them that settle what was made at the same time (docs/policy.md's steps 4 to 6, as they were): a removal no
longer beats what its subject did at the same time; out no longer beats member beats admin; an unlink no longer beats a
join by its link; two handovers are not settled by ID but the second refused; rules, permissions and audiences are not
narrowed together, the later says; nothing is "unfounded". Each operation is judged where it falls, and one not allowed
there is refused, on record. 0504 had already put these aside wherever there is a base.

## Why that is safe

- **Every device converges on the base's order.** The no-base case is a passage: the owner's device moves a workspace
  into a base when it next opens it; a device joining gets the base's order with its first records; a base not yet
  opened opens. Once a device holds the order, it judges by it, as every other does.
- **What came in the meantime takes its place.** An operation judged in `linearOrder` before the base held it is
  appended to the base when it arrives at a writer, after what was there: it is judged there again, by everything
  before it, and what the base says is what counts. Nothing settled is judged otherwise.
- **The same rule as the tail.** Two devices with the base, one of which has not appended a record yet, already judged
  it by `movingOrder` after the order. A device without a base now judges the same way, so it comes to what its peers
  would over the same records, not to a policy of another kind.

## What it does not settle

- **Old parents, with no base.** In `linearOrder` an operation is placed right after its parents, among those made
  since by its ID; its maker chooses both. Someone who names old parents (an admin since taken out, an admin undoing
  what the owner did since, a space "made again" by another) may so be judged before what was made after it, and
  counts where 0078 would have let the later removal win, or rules 13 (0121) would have guarded someone ever an admin
  (which, in one order, is "ever, as far as the order has come"). The base bounds it: there, an operation falls where
  it arrived, after what was there. Without one, nothing does until the owner's device moves the workspace, as 0504
  says of "at the same time" there. A space made with a nonce (0121) stays its maker's whatever the order.
- **The secret where there is no base.** `currentSecret` and `secretAnewSince` keep the latest by its maker's clock
  where there is no order (0517). Not the same fork: a `rekey` mark names no parents, so without the base there is no
  order to place it in but the clock or the order records arrived in here, which differs from device to device; the
  clock is at least the same for every device holding the same records. A device with the base places a mark it has not
  appended yet in the order it arrived (movingOrder keeps it), for as long as it takes to append.

## Tested

`policy-properties.test.ts`: the histories made at random judged with no base (`linearOrder`), the same from the same
operations in any order they came in, and keeping the rules as they read in one order, on every device whatever each
holds (the held key's marks too). The concurrent cases of `policy.test.ts`, `servers.test.ts`, `policy-rules13.test.ts`
and `policy-publish.test.ts` moved to in-order semantics, each in both orders where the order decides.
