---
status: withdrawn
area: people
---
# 0897 · Commits point into the policy's log

**Status: withdrawn (the owner, 2026-12-22): overtaken.** The log a commit would have pointed into went with Autobase
([0903](0903-the-policy-settled-by-checkpoints.md)); the wait it was for is gone where later work vouches for the earlier
(0898), and elsewhere ends after an hour with a device there to ask, shown meanwhile
([0899](0899-what-the-policy-audit-of-18-december-found.md), R2). A commit naming the checkpoint its maker held stays
0903's *Later*, to take up if such waits show in use. Would have changed 0071 and 0504.
Proposed 2026-12-18, written with
[0898](0898-policy-named-before-a-fresh-start-not-waited-for.md), as the larger fix of the two the owner was offered:
*"build the smaller fix and write the record"*. A wider review of the policy's design is under way elsewhere; this is
one of its questions.

## What it is

A commit's `Kuraa-Policy` line ([0071](0071-network-review.md)) names policy operations by their ids: those its maker
held, the heads of the policy as their device had it. A device that lacks one waits for it, and cannot tell an operation
on its way from one no device will ever hold (an operation from before a fresh start, 0712), nor ask anyone but a
member's device: a server's word that it holds none counts for nothing, as a server could so have work judged by less
of the policy than there is. 0898 lets a device go on where later work vouches for the earlier; where none does, it
waits for a member's device to be online.

The policy itself is in an Autobase ([0504](0504-the-policy-settled.md)): one order on every device, settled by the
indexers (the workspace's servers where it has any). A commit's line could name a place in that order, not ids.

## Proposed

1. **A commit's line names the policy's log and how far its settled order had come** as its maker made it, and the
   ids of the operations its maker held beyond it, unsettled: `Kuraa-Policy-At: <log> <length> [<id> …]`.
2. **A device waits until its own copy of that log has come as far.** Any device holding the log brings it, a server
   too: what it brings is each maker's signed operation, in the order the indexers signed, which a server can neither
   make nor change (0504), so its word is no longer needed. Only the unsettled ids are waited for as now.
3. **A line naming another log than the workspace's is from before its fresh start**, which began a log of its own
   (0712, 3.1): never waited for.
4. **Lines as they are now still read**, as 0898 reads them, for the history already written; both lines written for
   two minor versions, so a device not yet updated still judges the new work fairly
   ([0754](0754-transitions-marked-to-go.md)).

## Not decided

- Whether the settled length alone is enough: work made under an operation not settled yet names that operation by id
  (step 1); how often that is, and whether a maker should wait for settling before it commits, is not known.
  *Dropped: the base went with Autobase ([0903](0903-the-policy-settled-by-checkpoints.md)); what remains is 0903's checkpoint item.*
- Whether the line should name the log by its key or by the start that began it.
  *Dropped: the base went with Autobase ([0903](0903-the-policy-settled-by-checkpoints.md)).*
- Whether this belongs with the wider review of the policy's design, and waits for it. *Answered: it does: the review
  ([0899](0899-what-the-policy-audit-of-18-december-found.md)) bounds the wait instead (R2, built: every device asked,
  an hour, then judged without), and its R6 replaces the base whose log this would name; where a commit should point
  is the checkpoint's question.*
