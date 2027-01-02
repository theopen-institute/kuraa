---
status: done
area: sync
changes: [1142]
---
# 1161 · What two devices both put in comes once, whatever is changed beside it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1164](1164-merged-from-the-latest-version-both-had.md).
<!-- /made -->

> Found by the people sim ([1119](1119-people-simulated.md)), 2027-01-02: two people wrote in one document together, and
> each one's device saved what was typed. One then deleted the paragraph above it. The passage came twice, for everyone.

**Status: built.** Pandoc's merge's own version is 6; `MERGE_VERSION` stays 14.

## What happened

A passage typed in a shared session is committed by more than one device. Where nothing beside it changed, a merge has it
once (0851, [1142](1142-what-one-side-went-on-with-follows-the-other.md)). Where one side had deleted the paragraph before
it, that paragraph and the passage were one stretch changed on both sides, merged by its words: the one side had "put in"
the passage after the paragraph, the other "instead of" it, and both were kept.

## What it decides

1. **In a stretch both sides changed, a block both put in alike is a fixed point.** It comes once, and what is before it
   and after it is merged apart, by the rules there were. So a conflict, too, holds only what clashes, not what both
   have. *Built.*
   - What the base had there stays on the side of it where either side still has it. What neither still has goes where
     something most like it is, else where both have something else in its place.
   - Blocks were paired by their place where the three had as many of them: now only where what both have is in one place.
   - Where the blocks cross, the stretch is merged whole, as before.
2. **A file renamed or moved as it goes is answered as one that is not there** (404), not as a fault of the host (500):
   it is looked for in its turn, after whatever moved or deleted it. *Built.*
