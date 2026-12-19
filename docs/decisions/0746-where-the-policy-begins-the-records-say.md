---
status: done
area: people
changes: [0712, 0737]
---
# 0746 · Where the policy begins, the records say

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0915](0915-the-genesis-carries-its-state.md). Changed by [0749](0749-a-base-begun-again-chosen-by-its-key.md).
<!-- /made -->

Changes [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md)'s fresh start, which a device pinned as it pins a
genesis, and [0737](0737-a-start-not-to-follow-let-go.md), which brought a device pinned to a start not to follow back
to its genesis after the fact.

**Status: built.** From the review of 2026-12-14, after the 0.29 releases' loops.

## Why

Two answers said where a workspace's policy begins. Each device kept its own (`kuraa.genesis`: a genesis, or the fresh
start it had pinned), and worked out its policy, its base and its links from it; the base worked out who writes and who
settles from its order alone (`pinIn`), as every device must alike. Where the two differed, the device and its base
disagreed on who was in: the base loop of 0735 (a base begun every few seconds, from a start the device had pinned and
the records did not follow). 0737 mends that disagreement once it is seen; nothing kept it from happening.

## Decided

- **A device keeps only the genesis it trusts**: the one it made, or the one named by the link it joined by. That has
  to be its own: a history that is not this workspace's cannot talk it into another.
- **Which fresh start it follows is never kept.** It is worked out from the records each time (`Identity.pin`, worked
  out once for the same records), by the function the base uses on its order (`startFrom`: the start from that genesis
  that is one to follow, of the least ID of those that are, else the genesis). So the device and its base give the same
  answer for the same records, and a start the records do not follow is not followed here for a moment either.
- **What was kept as a start** (by 0712's steps, by founding again, or as a link names it) is read as the genesis it goes
  on from, and kept so, once the records hold both and whose key signed it is known; until then, as it was (a device
  still taking the records in, as 0737 had it).
- `followStart` no longer pins: it keeps the genesis alone, says each start not followed and why once (it said so at
  each announcement), and says whether where the policy begins moved since it last asked, for the members and topics to
  be taken again.
- **A start whose key was taken away later is still one to follow.** The base's rules asked whether its signer was still
  a member's key when the records were read; a revoke-key after the start (0072: Bo, an admin, losing a device once
  founded again) left the start unfollowed and the workspace waiting. The signer is now known as of the start, as
  [0708](0708-four-holes-in-the-identity-closed.md) has it for an op of a revoked key (`opCounts`): what was signed before the key
  was cut stands.

## Not decided

- **Which base comes next, by the clock.** A base begun again carries on from the one before; of two begun from the same
  one (the owner's computer and phone, three minutes apart, 2026-12-13), the earlier by its maker's clock is the next.
  That is the same on every device for the same records, but a wrong clock decides it. Choosing by ID instead would have
  devices of this release and of the one before disagree on the current base wherever two were begun from one, until all
  had updated: a disagreement of the kind this record removes. Left until a release that changes the protocol anyway. *Settled by [0749](0749-a-base-begun-again-chosen-by-its-key.md): the least key.*
