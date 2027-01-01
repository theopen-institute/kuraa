---
status: done
area: sync
changes: [0025, 0247, 0851]
---
# 0892 · Merge version 12: fewer conflicts kept for nothing

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0894](0894-a-change-both-made-taken-once-where-a-word-repeats.md), [1127](1127-a-conflict-is-a-set-of-versions-never-one-within-another.md) and [1142](1142-what-one-side-went-on-with-follows-the-other.md).
<!-- /made -->

**Status: built.** Every conflict Kuraa's merges kept in the owner's workspaces was made again with merge version 11
(`pnpm merge-history`, over each workspace's history, read only): four in all, in about 150 merges. The one in
`.kuraa/features.json` (`{}` against `{"annotations": …}`) merged already, since version 6. The other three still kept
a conflict, and none needed to: they are the three steps below. So `MERGE_VERSION` is 12, and Pandoc's merge's own
version 2 (0428 §8): devices on 11 and 12 could merge the same commits differently, so between them only one makes
merges (0038).

## Decided

1. **An emptied document is every block deleted, not one block changed to nothing.** A blank document was read as
   one empty block, so a document emptied on one side and changed on the other was one conflict holding all of it,
   one of its versions blank (*Feature Requests* in the testers' workspace, 27 November: one side cleared it, the
   other's editor had saved its list again with a blank line between the items). Now a blank document has no blocks,
   and 0025's rule holds: a block one side deleted and the other changed is kept, changed. Emptied on one side and
   left on the other, it is emptied, as before. Lines (files read as code) are left as they were: there, lines deleted
   against lines changed are a conflict, as git has them. *Built* (format-pandoc `merge.ts`, `read`).

2. **Words one side's version holds whole, with more of its own, are the longer's, wherever they are.** 0851 put in
   once words both sides put in alike where there was nothing, one side with more at their start or end. The same
   happens where there were words before: two devices each commit what a session typed (a rewritten list, say), and
   one types on in it. *Bug Reports* (27 November): both sides had the same eleven new items in place of the old list,
   and one had then put a box (`[ ]`) in each; the whole list was a conflict. Now, in a text merged word by word, where
   the shorter side's words are all in the longer's, in their order, and are at least half of them, each stretch both
   changed is the longer's, so long as what the longer adds there is new: a word of the base there that the longer
   kept and the shorter took away is a deletion against a keeping, which clashes as before. Words one side took away
   and the other put others in place of, the rest alike, are the other's, as a document keeps a block deleted on one
   side and changed on the other, changed. Where each side has words of its own, they clash, rather than interleave,
   as 0851 has it. Whether one holds the other is asked of the whole text, not of each stretch: a word or two met by
   chance in two different rewritings does not let one swallow the other (`I saw the` against `I saw a dog by the
   river` still clashes). And of the words without the space after them, so that a word typed after the last one,
   which then has a space, is the same word. *Built* (kernel `mergeWords`: `holdsTheOther`, `heldWhole`, in place of
   0851's `addedOnce`, which it holds).

   Only words, not lines. In code, a line met by chance (a brace, a blank line, `end`) would make one side's change
   seem to hold the other's, and a merge that takes the longer there could drop nothing and still be wrong. git's own
   merges keep such a conflict, and lines are merged as git does (0222).

3. **Blocks both sides put in at one place are both kept, beside each other.** Where there was nothing between two
   blocks both left, and each side put in its own, the merge kept a conflict block, as git keeps two sides' lines put
   in at one place. In a document that is the most usual thing two people writing together do: each adds a passage at
   the end. Now both are kept. The same where the place held blocks both changed: the sides are read as those blocks
   (at their start, or else at their end), each merged as both changed it, with what each put in after them (or before
   them). *Moral Judgments study* (16 December): one side added a DAG and an R chunk after a paragraph, the other a
   heading, a Mermaid diagram and an empty DAG, and had taken two words out of the paragraph; it is now the paragraph
   with the words taken out, then the blocks of both. What both put in alike comes once. *Built* (format-pandoc
   `merge.ts`: `besideEachOther`, `bothPut`).

   Which side's blocks come first is the order of their text, not which side is first: so the merge is the same
   whichever device makes it and whichever side it reads first, as the document merge's properties ask
   (merge-properties.test.ts). A block both changed must merge without a clash and be of one kind on all three, or
   the place stays one conflict, as before. Words put in at one place by both still clash, rather than interleave
   (0851): interleaved words are nonsense, blocks beside each other are not. This is the document merge's own; lines
   are not merged so.

## Made again

`pnpm merge-history`, against a run of version 11:

- The testers' workspace (`shared-workspace`, to 27 November): 2 conflicts kept, now 0; both files nearer what was
  committed after.
- *Moral Judgments study*: its file was renamed (`.md` to `.Rmd`) on one side, which merge-history passes over; the
  case was made again from its three versions (the merge's base, each side) and merges with no conflict.
- *Field notes* (31 merges, 19 files both changed): all as before.
- Kuraa's own history (3601 merges, 3839 files both sides changed; its code merged by lines, as before): files that
  keep a conflict 1001, now 981; merged as committed 2397, now 2403. 33 files merge otherwise, none to a conflict
  they did not have; 31 of them nearer what was committed, 2 (`open.md`, fewer conflicts kept) a few lines further.

## Not decided

- Where both sides put in blocks at one place, the two sides' own come in the order of their text. Who wrote later
  would be a better order, but a merge knows only its two commits, and the same merge must come out the same on every
  device (0222). *Known limit.*

## Later

- A word put in that the text has already can be put in twice. Base `counted the`, one side `counted counted the`, the
  other that with a word before it (`new0 counted counted the`): diff3 matches the base with each side apart, and the
  base's `counted` with the first `counted` on one side and the second on the other, so the merge has three. And one
  taken out can be taken out twice: base `out out out the`, one side `out out the`, the other that with a word before
  it, merges to `new0 out the`. Found by this record's random test; version 11 merges both so too. The same can happen
  with lines and blocks that repeat. *Done in [0894](0894-a-change-both-made-taken-once-where-a-word-repeats.md).*
