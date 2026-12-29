---
status: done
area: interface
changes: [0205, 1000, 1018, 1090]
---
# 1092 · A change to your settings the host has not taken yet is kept

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1093](1093-a-change-to-your-settings-as-its-steps.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-29): the two cases 1090 left. Built.** Points 2, 3 and 5 are as
[1093](1093-a-change-to-your-settings-as-its-steps.md) has them since: as built here, a list was held whole, and one held
could undo another device's change.

[1090](1090-settings-asked-for-as-they-open.md) had the page hold what is changed until the host says whether it keeps
your settings. Two ways to lose a change were left: the page closed before then, as it was held in memory alone; and a
new device still waiting for your settings from another one (1018), where the host said that it kept none, and a
component's setting changed there stayed in that browser for good.

## What it decides

1. **What the host has not taken is kept in the browser until it has**, and sent by the next page if this one is closed
   first: what was changed before the host first answered, and what did not reach it since. *Built* (`youHeld.ts`).
2. **A change sent late says when it was made**, and the host takes it only over what was set before then. Without this,
   a change held for a day would undo one made on another device since. *Built* (`at` in `PATCH /hub/api/you`).
3. **Of a component's settings, what was changed is held, not the whole**, so that sending it late takes nothing else
   away. *Built.*
4. **The host says that your settings are awaited from another device**, apart from keeping none (`awaited`, with the
   404 an older page reads as before). The page then holds a component's setting changed there, and sends it once they are
   here. *Built.*
5. **A device that waits knows none of your settings, so it replaces no list of yours.** Your shortcuts, or what is on
   for you, are each kept whole: one changed on a blank device and sent as the later word would replace all of them. So
   while they are awaited, a single value of a component is the later word; a component's list or map is taken only where
   you have none; and settings of yours that are not a component's are as at any joining (0205): yours are taken, and this
   device's fill in what you have not set. *Built.*

## Later

- Two windows of one browser keep what is held in one place, the last to write winning: a change held in one, the host
  not reached, may be lost where the other writes and both are closed before it is. *Done in [1093](1093-a-change-to-your-settings-as-its-steps.md).*
