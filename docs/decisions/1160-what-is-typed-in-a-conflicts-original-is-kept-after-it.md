---
status: done
area: sync
changes: [1127]
---
# 1160 · What is typed in a conflict's original is kept, after the conflict

> Found by the people sim ([1119](1119-people-simulated.md)), 2027-01-02: a document ended in a conflict, and two people
> each clicked at its end and typed. Eight sentences were lost, for everyone.

**Status: built.** Pandoc's merge's own version is 5; `MERGE_VERSION` stays 14.

## What happened

The last place in a document that ends in a conflict is in the conflict's `.original`, which is drawn last, and the
cursor went there. What was typed was saved in the original. The next merge in which both had changed the conflict kept
the original as it first was ([1127](1127-a-conflict-is-a-set-of-versions-never-one-within-another.md), 1), and dropped
what was in it since. Where no merge did, choosing a version did.

## What it decides

1. **A paragraph typed in the original, or changed in it, comes after the conflict.** It was meant for that place in the
   document, or for none in particular; there, it is read as text like any other, and stays whichever version is chosen.
   In its person's version it would go with that version. *Built.*
   - The original is the shortest of those the base and the two sides have, as it only grows, by what is typed in it.
     What is in the others besides is read as if it stood after the conflict, on all three, and merged there as any
     text is: each sentence comes once, though commits cross while it is being typed.
   - Where one side has chosen a version meanwhile, it comes after what was chosen.
2. **What is beside a conflict is merged apart from it.** Where a conflict was changed on both sides and someone had
   written beside it on one, what they wrote was taken into each of its versions (1127, 1), and went with those not
   chosen or came twice with *Keep both*. With 1 and 3, that is where people write. *Built.*
3. **In a conflict, only its versions are typed in.** A cursor put in the original, or between the versions, goes on to
   just after the conflict: in the text that is next, or beside the conflict where none is, where typing starts a
   paragraph ([0505](0505-the-cursor-between-blocks.md)). Going up from there with the keys leads into the last version.
   The original's text can still be selected, to copy, and chosen; what is typed over it comes after the conflict. *Built.*

The merge that comes into an open document is the same one, so 1 and 2 hold there too.

Between a device that has this merge and one that has not, only one makes merges
([0038](0038-equal-peers.md)): where that is the older, what is typed in an original on a device without 3 can
still be lost, until both have it.

## Later

- Where the base has no conflict and only one side has one, what that side typed in its original cannot be told from what
  was there: it stays in the original, and goes as a version is chosen. Only an editor without 3 puts it there. *Known
  limit.*
- Two devices that each made a conflict of one passage from a different text, where the base has none: which text was there
  and which was typed cannot be told, so the shorter is the original, and what the longer has besides comes as a
  paragraph after the conflict, rather than be lost. *Known limit.*
