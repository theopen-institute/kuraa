---
status: done
area: sync
changes: [0247, 0892]
---
# 0894 · Merge version 13: a change both made taken once where a word repeats

**Status: built.** 0892's random test found that a merge could take a change twice where a word of it is in the text
more than once (its *Later*): base `counted the`, one side `counted counted the`, the other `new0 counted counted the`
merged to `new0 counted counted counted the`; base `out out out the`, one side `out out the`, the other `new0 out out
the`, to `new0 out the`. Lines did the same, with no conflict said. So `MERGE_VERSION` is 13: devices on 12 and 13
could merge the same commits differently, so between them only one makes merges (0038).

## Decided

1. **A run both sides left alone, between the same change seen twice, is no anchor.** diff3 matches the base with
   each side apart (0247). Where an item repeats, the two matchings can take a different copy as the one both kept:
   the same change then lies before it on one side and after it on the other, and each is taken. Now, where the
   stretch changed before such a run holds a copy of its first item and the stretch after it a copy of its last (so
   that the run could have been matched with another copy), and one side's version of the three holds the other's
   whole with only new items of its own (0892's rule), the three are one stretch both sides changed. In words it is
   the longer version; in lines, which have no such rule, a conflict: a brace two sides each put in may be two braces,
   and a conflict says so where three in silence would not. Changes on either side of a run with no copy of it nearby,
   or that are not one in the other (`x` to `y x` and to `x z`), stay apart and are each taken, as before. *Built*
   (kernel `merge.ts`, `oneChangeOnce`, after `regions`).

   Matching the two sides with each other as well, and keeping only the items all three matchings agree on, was tried
   first and dropped: the two sides' own matching can pair a repeated line across a line both left alone, and so made
   a conflict of changes either side of it that merged cleanly before.

2. **0892's random test of the longer version takes words that repeat.** It drew words that did not, to keep clear of
   this; now it draws from ten words, as the other tests of prose do. *Built*.

## Made again

`pnpm merge-history`, against a run of version 12: every merge made again the same, file for file. Kuraa's own history
(3623 merges, 3845 files both sides changed), the testers' workspace (38), *Field notes* (19) and *Moral Judgments
study* (1): none merges otherwise. The bug was in none of them; it is closed before it is met. The random tests of
merging (kernel and Pandoc's), 3000 runs each, pass with the seed they keep and three others.
