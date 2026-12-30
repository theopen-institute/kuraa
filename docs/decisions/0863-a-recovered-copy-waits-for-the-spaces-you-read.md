---
status: done
area: people
changes: [0828, 0830]
---
# 0863 · A recovered copy waits for the spaces you read

**Status: built.** [0828](0828-one-recovery-pushed-or-pulled.md) left open (*Not decided*) whether the spaces only you
read come back from a member's computer alone, by your recovery key, as they come back from a server
([0830](0830-your-servers-carry-your-settings-sealed.md)). No test had tried it. The test written for it found that
they did not.

## What it found

Ada and Bo in a sealed workspace, no server; Ada's diary in a space she alone reads, carried sealed by Bo's device
([0829](0829-carrying-apart-from-past-versions.md): every device of a sealed workspace carries); every device of Ada's
lost. A new device with her recovery key and a link to the workspace found Bo's device, recovered her, and copied the
workspace from it, with what her lost laptop wrote in it. Her backup key opened the space's lockboxes, and its sealed
pack log came from Bo's device. Then its history was refused: *holds changes not its makers' to make (diary.md)*.

The cause: a recovery leaves the lost devices' keys behind, and the copy cuts them when it says its person's revocations,
with the commits it holds then as the cutoff (0066). 0830 made a copy from a carrier alone wait for its history before
it says them (`awaitHistory`), but only a copy that began with none. One copied from a member begins with the workspace's
history, which the member reads, so it said them at once, before the space came. Everything the laptop's key wrote in
the space was then past the cutoff, and no one's.

## Decided

1. **A copy, or a join, of a sealed workspace also waits while a space its person reads is not here yet**: those it
   reads by the policy and holds no history of, as it goes on as a member (node.ts, `becomeMember`). Until each has come
   (`spaceBrought`, as bringing a space's history succeeds) or ten minutes have passed (0830's limit), it passes on no
   revocation; the last to come starts 0830's quiet of 20 seconds. It holds back nothing else. *Built*
   (nodeMembership.ts, node.ts, bringing.ts).
2. **The test** (recoveryByLink.test.ts, *in a sealed workspace…*): the case above, ending with the diary and the
   laptop's last file in the new copy. *Built*; it failed before step 1 and passes with it. The same wait covers a copy
   from a carrier alone (a server) where its person reads a space of their own, which 0830's test did not have.

## What it costs

A recovered device's revocations wait for the spaces its person reads. Meanwhile what the lost keys signed counts as
their person's, as it did for 0830's copies; a thief holding one of them is cut once the wait ends. A space its person
reads that no device carries any more keeps the wait to its limit, ten minutes.

## Later

- A space no one holds a history of (made, nothing written in it) is waited for too, to the limit: the policy does not
  say whether a space has any. *Known limit.*
