---
status: done
area: sync
changes: [0376, 0464, 0898]
---
# 0935 · Your settings written less; work held here waits for nothing

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1088](1088-settings-written-as-something-changes.md).
<!-- /made -->

> Found in the sealed refs trial ([0868](0868-sealed-packs-on-refs-of-their-own.md)), 19 December 2026, before its step
> 7 moves your settings onto sealed refs, where each write is a sealed publish carried to every device and server.

## Work a device holds already waits for nothing

Work from another device waits for the policy operations its commits name that this device lacks (0071), save those
named only by commits later work was built on ([0898](0898-policy-named-before-a-fresh-start-not-waited-for.md)). The commits
looked at were those of the branch brought in that this device's branch of the same name lacks. A branch this device
holds none of by its name was read from its first commit, though every commit of it was held here, merged long since
into a branch it holds. So the iPhone's Field Notes waited, from each start, for seven operations named by a branch of 2
December merged into `master`, operations from before the workspace's fresh start (0712) that no device holds.

**Decided:** what a commit names is waited for only where no branch or space of this device's holds that commit
(`heldTips`): each was taken here, judged then, or made here. The commits are judged as before. *Built.*

## Each computer's holders said again together

Each computer says again once a day that it holds each workspace (0464), each at the hour it last said so: a write of
your settings for each workspace it holds, all day, on each computer. **Decided:** one due takes along every holder of
that computer's said more than half a day before, so they fall due together, in one write. *Built.*

## Why a workspace's entry is written again

Your settings were written about twenty times a day by each of your computers ("Change which workspaces your computers
know of"), which looked like the Mac and the iPhone writing workspaces' entries by turns
([0896](0896-behind-since-the-oldest-work-it-lacks.md), Later). Read with the settings key on 2026-12-19, each rewrite of
an entry was a computer's own view changing as a workspace started: written once under the old genesis and again under
the start the pin was carried to (0915, at the update to 0.34.0), or before its policy had its servers and sealed flag,
and again after. None was a lasting disagreement between the two; most of the writes were holders (above).

**Decided:** a rewrite of an entry says in the log which of its fields differ, by name, never what they hold, so any
that comes again says why. *Built.*
