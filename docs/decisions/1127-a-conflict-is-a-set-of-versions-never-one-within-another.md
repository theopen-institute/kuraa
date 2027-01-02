---
status: done
area: sync
changes: [0025, 0247, 0892]
---
# 1127 · A conflict is a set of versions, never one within another

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1160](1160-what-is-typed-in-a-conflicts-original-is-kept-after-it.md).
<!-- /made -->

> The people sim's third run ([1119](1119-people-simulated.md), [1125](1125-what-the-people-sim-found-mended.md)): two
> people typed at the end of one document while their devices were in two sessions of it. In half a minute one conflict
> became 920, and a sentence was lost. The owner: *"fix all remaining bugs observed"*.

**Status: built.**

Each device committed every two seconds, and each merge met a passage that already held a conflict and had been changed
since. It kept the two as a new conflict, the old one whole inside it. The same happened as the merge came into the open
document. So each exchange doubled them.

## What is decided

1. **A passage in conflict that is changed again keeps its versions, each once.** The versions of both sides are put
   together, less those one side has gone on from: there before, and no longer on that side. So a version goes on in its
   place, whether it was changed within the conflict or by someone who had not met it yet; one chosen on one side is
   chosen; and two versions of one person's whose words merge are one. What is there with the conflict in the passage
   goes with each version. The original stays the first one.
2. **A conflict within a conflict, as releases kept them, is one again** as its passage is next changed.
3. **The cursor stays in one's own version.** As a conflict comes over the passage being typed in, its paragraph is
   replaced, and the cursor was left at the end of the block: in the original, where what was typed next went, to be
   dropped as a version was chosen. It is put where it was in the text it was in.
   What was typed last and is in no version is put back there: a letter typed as the merge was on its way went with the
   paragraph, and a version's text ends with its last word, not the space after it (*byhand*; found by the release's CI,
   2026-12-31). Not in a conflict there already, where someone else may have taken it out.
4. More than two versions are said as so many (*3 versions of this passage*). Each is chosen as before, and *Keep both*
   keeps them all.

Pandoc's merge is version 3 (0428 §8): between a device that has it and one that has not, only one makes merges (0038).
The merge of other files is as it was, so `MERGE_VERSION` stays 13.

## Later

- Two sessions of a document meeting though people in both go on typing: neither gives way until one pauses (0077), so
  they go by commits meanwhile, and a conflict can be kept that a shared session would not have had.
