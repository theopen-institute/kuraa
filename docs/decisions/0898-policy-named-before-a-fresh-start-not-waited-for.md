---
status: done
area: people
changes: [0071, 0712]
---
# 0898 · Policy named before a fresh start is not waited for

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0935](0935-settings-written-less-and-held-work-waits-for-nothing.md) and [0975](0975-the-gate-and-commits-bound-to-their-workspace.md).
<!-- /made -->

**Status: decided by the owner (2026-12-18); built.** Shown why a phone joining App Testing waited for its history until
the Mac was open beside it, and asked for the smaller of two fixes: *"yes, build the smaller fix and write the record"*
(the larger is [0897](0897-commits-point-into-the-policys-log.md)).

## What it was

Each commit carries a `Kuraa-Policy` line naming the policy operations its maker held ([0071](0071-network-review.md)),
and a device taking in history it has not seen waits for every operation those lines name before it judges any of it
(gate.ts), so that a commit is judged by at least the policy its maker had.

The fresh start ([0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md)) began each workspace's policy again
from one signed state: what came before it is not judged again, and its operations were let go of. No device holds them
since. But the commits from before it still name them. A copy taking in the whole history, a new device's or a join's,
waited for operations that will never come: App Testing's commits from 24 November to 13 December name 19 of them. It
went on only where a device of a member, connected, said it does not hold them either (`noteUnheld`), a word not taken
from a server and kept only while that device runs; so the phone waited, with only the server online, until the Mac
was open (0868's trial, Stage 3, 2026-12-18).

## Decided

**A device does not wait for operations named only by commits that later work was built on, where that later work's
own policy line names nothing this device lacks.** That later commit's maker took the earlier ones in, judged by the
policy its line names, which holds every operation an honest maker held then: what the earlier ones name beyond it is
held by no device, as the operations before a fresh start are. Those commits are still judged, by the policy as this
device holds it, which from the start holds everyone who was ever in the workspace and each key's cutoff; only the wait
goes. Work naming operations not here yet, and not built on so, is waited for as before: those exist and come with the
records within seconds. No time is waited out anywhere (the owner: no waiting periods).

*Built* (gate.ts, `unheldNamed`, for the gate and for `policyWaits` alike).

## What it does not do

- **A workspace with no commit since its start** has no later work to go by: it still waits for a member's device to
  say it holds nothing of them (`noteUnheld`). 0897 would end that too.
- **A dishonest member** could name less in a commit's policy line than they hold, built on another's commit that names
  an operation still on its way, so that this device judges that commit before the operation comes. They could as well
  leave the line out of their own commits: a commit's policy line was never a defence against its maker, only a way to
  have honest work judged fairly. 0897 would take that choice from the maker.
