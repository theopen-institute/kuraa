---
status: done
area: people
changes: [0670, 0778]
---
# 0799 · A device held back, under load: given nothing by any way, and let go of however the records came

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1058](1058-what-only-fraud-asked-for-taken-out.md).
<!-- /made -->

**Status: 0778's open question (*0670 under load*), asked for by the owner ("Do #1", 2026-12-15); built.**

## Why

0778 found that a device held back by 0670 (one that let this one in by a link it did not make) was given this device's
space keys and pack logs in a sealed workspace, mended that, and left one question: the test of the hold failed once
among a dozen networked files run together, so whether anything else reached a device held back when devices are slow
was not known.

## What running it under load found

The test was made stricter first: Joe's work must not be among Bo's objects at all while the hold lasts, not only absent
from his folder (`git cat-file -e` of its commit). Then ten copies of it ran at once, three times over, with the peers'
log, on the code as it was:

- **Nothing reached the device held back,** in any of the thirty. What did reach it once the link's maker was back came
  by the maker's device, which holds the records and carries Joe's sealed log on to Bo's as any device of a sealed
  workspace does (0073, step 6): the way meant.
- **Two in thirty never let it go.** A device that takes records from another sent every other device a new hello
  saying which records it now holds, but not the one they came from (gossip.ts, since devices first synced). Joe's
  device, which ends a hold when another says it holds the same records (`confirmHeld`), knew only the hello of before,
  which lacked Joe's join: the two never matched, and Bo's device stayed held back for good. It passed where Ada's
  device happened to take Joe's join from Bo's first, as it mostly did.
- **One in thirty read the hold's file a moment before it was written down**: the test's own race.

And reading every way a device gives its own to another found three more the hold did not cover:

- **Space keys** were said to every device after a change (`sayAll`), and a device held back that said which it held
  was answered with them: lockboxes this device made, for epochs that open its sealed logs wherever a carrier passes
  them on.
- **Device data said live** (a run's outputs as it runs: 0062) went to every device of the workspace.
- **Runs and renders asked of another device** (0368) could go to one held back, which would be handed the document.

## What is decided

1. **A device that took records tells the one they came from, too, which records it holds now**: by a new hello, not
   the records back. Holding the same, the other asks nothing; lacking some, it asks for them (*want*), as it would of
   anyone. One hello more for each change, to one device. *Built* (gossip.ts, `changeNow`).
2. **A device held back is told no space keys and answered none** until another shows it in, when they are said
   (0778's `sayKeys`). *Built* (spaceKeyring.ts).
3. **Nor sent device data live, nor asked to run or render anything.** *Built* (peers.ts, `workspaceLinks`;
   workElsewhere.ts, `offering`).

0670 said a device held back is given "nothing of this device's own": these make it so for every way there is, and
0778's question is answered: under load the hold holds, and now it also ends.

## Tests

`peers-forks`' test of the hold checks the commit, not the file, and waits for the hold's file to go. The keyring's
own tests give a device held back nothing, then everything once it is shown in. Ten copies of the hold's test at once,
three times over: 27 of 30 passed before these, 30 of 30 with them; `peers-forks`, `peers-invites` and `peers-joining`
pass whole.
