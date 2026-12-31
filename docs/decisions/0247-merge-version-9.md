---
status: done
area: sync
---
# 0247 · Merge version 9: what both started from, blocks moved, prose rewrapped

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0513](0513-the-header-merged-by-its-fields.md), [0851](0851-what-a-busy-device-typed-comes-in-once.md), [0892](0892-merge-version-12-fewer-conflicts-kept.md), [0894](0894-a-change-both-made-taken-once-where-a-word-repeats.md), [1087](1087-a-sets-file-merged-by-its-settings.md) and [1127](1127-a-conflict-is-a-set-of-versions-never-one-within-another.md).
<!-- /made -->

Interprets [0025](0025-merging.md) and builds on [0222](0222-kuraa-makes-its-own-merges.md): Kuraa still makes its
own merges, by the same rules; three things change in what a merge keeps, so `MERGE_VERSION` is 9.

## A conflict keeps what both started from

A conflict showed the two versions and not what they came from, so whoever chose between them had to work out
which side changed what. Now it shows the original too, as git's diff3 style does:

- **A document's conflict block** has a third div, after the two versions, where there was something before
  (both adding a passage at one place had nothing): `::: {.original}`. The editor draws it below them, dimmed,
  as **Before both changes**, with **Keep this** like either version: neither change kept. **Keep both** keeps
  the two versions, not it.
- **A line conflict** (code, plain text) has git's diff3 section: `||||||| original`, between the two versions.
- **The header's YAML**: beside the second version's comment, `# original: …` for each line both changed.
  (Since [0513](0513-the-header-merged-by-its-fields.md) the header is merged by its fields: both comments stand
  before a field both changed, every line of each, in these words.)

A device on version 8 shows the original as a plain div inside the conflict, and its **Keep both** keeps it with
the versions: harmless, and gone once the device is updated.

## A block one side moved and the other changed

A move inside a document was a deletion and an insertion, so where one side moved a paragraph and the other
changed it, the merge kept both: the changed one where it was (a change against a deletion is kept, 0025), and
the unchanged one where it was moved to. Now a block one side moved is followed, as a file's move is (0222):
the same text gone from one place and come at one other, that text once in the base and once on that side; never
a guess by likeness. The other side's change to it (or its own move of it: the first side's place wins) is made
where it was moved to, and nothing is left behind. Several blocks moved together keep their order. Where the
other side deleted the block, or changed it together with blocks around it, nothing is followed: it is kept where
it was moved to, as before.

## Prose rewrapped

Prose is merged word by word (0025), each word with the space after it. A paragraph rewrapped on one side (its
line breaks moved, as hard-wrapped Markdown is) changed the space after many words, so the other side's change to
a word beside one of them was a conflict. Now, in prose (paragraphs, headings, quotes, lists, footnotes,
definitions), a line break or several spaces count as one space, a blank line as a paragraph's end: rewrapping
changes no word. Each space is kept as the side that changed it had it (the first side's where both did); a word
changed comes with its own. Code, tables, math and the header keep their spaces as they are.

## A library's diff3, tried and not taken

The line merge (diff3, and the longest common subsequence under it) was to be node-diff3's (MIT, used by
OpenStreetMap's iD and isomorphic-git), for less of Kuraa's own to keep. Both were made to merge every two-parent
merge in Kuraa's repository (591), all else alike, and each file where they differed (15) was held against what the
people who merged it committed, not against either. node-diff3 kept conflicts in all 15; Kuraa's own merged five of
them cleanly and rightly (two exactly as committed, three but for what was changed by hand after: a decision
renumbered, a line), where node-diff3's conflicts there ran to 40–414 lines (a whole table). Of the rest, Kuraa's
own came nearer what was committed in seven, node-diff3 in three. Neither merged anything wrongly without saying.
Both find a longest common subsequence, but where lines repeat (a closing brace, a blank line, a table's bars)
they match different ones, and a change then touches another where it did not. So Kuraa's own stays: on its
merits, not to merge as before. It runs under Bare and on iOS as any of the host's JavaScript does.

## Measured

Every two-parent merge in Kuraa's repository, 591 (353 of them merges, the rest fast-forwards), made by version 8
and by version 9: the same tree for every one, but that each of the 131 with conflicts keeps the original in
them (lines and documents). 48 s for all with either. None of Kuraa's own merges moved a paragraph that the
other side changed, or rewrapped one; those are shown by tests (`format-pandoc/test/merge.test.ts`,
`kernel/test/merge.test.ts`), and the original in the editor by `tests/e2e/conflicts.spec.ts`.

## How merging is checked from now on

- **`pnpm merge-history`** makes every two-parent merge on `main` again with the checkout's merging, in a copy of
  the repository (nothing written to it), and holds each file both sides changed against what was committed: kept
  a conflict, merged as committed, merged otherwise. `--save` keeps a run; `--against` a saved run lists each file
  the two merge otherwise, both held against what was committed. A change to merging is run against the code
  before it (`merging.ts` says so where `MERGE_VERSION` is): better is fewer conflicts and more as committed, not
  "as before". Over 599 merges, version 9: 1,009 files both sides changed, 265 kept conflicts, 536 merged as
  committed, 208 merged otherwise (most changed by hand after); with node-diff3's matching, 270, 534 and 205.
- **Properties, over changes made at random** (fast-check, fixed seeds, `KURAA_FUZZ_SEED`;
  `kernel/test/merge-properties.test.ts`, `format-pandoc/test/merge-properties.test.ts`): the one side that changed
  anything is taken, and either where both changed alike; the same either way round, but for a conflict's order;
  nothing either side put in is lost, and what neither changed keeps its order; changes either side of a line both
  left alone merge; prose rewrapped on one side merges with any change of words on the other, to the other's
  words, and no word is matched across a paragraph's end; a paragraph one side moved and the other changed is
  changed where it was moved to, once. They found one case at once: B put before A is A put after B, and the block
  a move is put beside may be the one the other side changed (now followed; `merge.test.ts` keeps the case).

## Devices on 8 and 9 together

As between 7 and 8 (0222): no `PROTOCOL` bump. Devices whose merge signatures differ are kept from making each
other's merges (0038, 0071), and a merge naming another version is judged by what it changed rather than made
again; a server's merges, always made again (0099), count where they differ as the server's own change until it
is updated. Servers first.

## Not done

- **A block moved and changed on the same side**, then changed on the other: not followed (its text is not the
  same), merged as before. *Known limit.*
- **A paragraph split or joined** on one side and changed on the other: the blocks do not line up, so most often a
  conflict.
- **Conflicts the size of a paragraph**: one word both changed differently makes the whole block a conflict. A
  sentence between block and word would make them smaller; where sentences end depends on the language, so it
  wants a rule that is the same on every device.
- **Moves and renames outside Kuraa**, of files (0222) and of folders: as before.
  *Settled: said in [0222](0222-kuraa-makes-its-own-merges.md), and kept there.*
