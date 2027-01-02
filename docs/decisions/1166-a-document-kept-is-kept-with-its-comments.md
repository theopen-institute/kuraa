---
status: done
area: sync
changes: [1120, 0222]
---
# 1166 · A document kept though someone deleted it is kept with its comments

> Found by the people sim ([1119](1119-people-simulated.md)), 2027-01-02: one person deleted a document in the second
> in which another wrote in it. The document stayed, and everyone's comments on it were gone.

**Status: built.** `core/host/src/merging.ts` (`mergeTrees`). `MERGE_VERSION` is 17.

## What happened

A document deleted on one side and changed on the other is kept, changed ([0025](0025-merging.md)). Everything kept
beside it goes with a deletion ([1120](1120-others-comments-go-with-their-document.md)), and a merge decides each file
alone: the comments, which no one had changed, were deleted. Undoing the deletion did not bring them back: the document was there
again already.

## What it decides

1. **A document a merge keeps is kept with what was beside it**: whatever the one who deleted it took with it, in
   folders named after it. What the other side took out itself stays out. *Built.*

A comment taken out for good on its own, before its document was deleted on the same device, comes back with it: a merge
sees only that both are gone. *Known limit.*
