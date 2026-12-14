---
status: done
area: sync
---
# 0731 · A device on another log is not out

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0747](0747-left-behind-by-the-break-said-and-mended.md).
<!-- /made -->

Interprets [0504](0504-the-policy-settled.md)'s step 4, settling begun again by the owner's device by itself where
most of those it counts on are out.

**Status: built.** Found on the owner's devices (2026-12-13), looking into a slow start on the iPhone.

## What was wrong

From about 11:30 UTC that day, two of the owner's workspaces each began a new base every few seconds, by turns on two
of the owner's devices (the iPhone and another): some 900 `base` records an hour, each signed, kept, carried to every
device and read at each start, against one to three in every other workspace.

How, as a test with the owner on two devices shows: one of them begins settling again in a new base, and names its own
log there (its `signs` again, with the new log). The other, still in the base before, sees the first device's log there
no longer among the writers, and counted it out; most of those settling counted on being out, it began a base of its
own from the one before, as the owner's device. Each then did the same on seeing the other's.

## What changed

- **Settling has stopped for good only where most of those it counts on are devices that write under no log now**
  (`stoppedForGood`, baseKeeper.ts): a log whose device names another that writes has moved on, to a base begun again
  that this device follows once it takes its record, and is not out. A device taken out, or whose keys were dropped
  (the only server taken out), is out as before, and settling is begun again for it.
- A test: the owner on two devices begins settling again; one new base, settled on both, and none after it.

## Later

- The `base` records the loop left (900 and more in each of the two workspaces) stay: each names the one before, and
  the chain says which base is the workspace's now on every device. Letting go of those passed over is for every device
  at once, by a rule on record, not one device's. *Settled by [0747](0747-left-behind-by-the-break-said-and-mended.md): they stay,
  and go as their workspace is founded again; 0745 keeps another such line from being made.*
