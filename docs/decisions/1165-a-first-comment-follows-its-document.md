---
status: done
area: sync
changes: [1142]
---
# 1165 · A document's first comment follows it to its new name

> Found by the people sim ([1119](1119-people-simulated.md)), 2027-01-02: someone commented on a document on a device that
> was off the network, and someone else had renamed it. The comment was left under the old name as well.

**Status: built.** `core/host/src/merging.ts` (`addedInMoved`). `MERGE_VERSION` is 16.

## What happened

A file one side adds in a folder the other moved goes where the folder went, by the moves the commits say
([1142](1142-what-one-side-went-on-with-follows-the-other.md)). A document's comments have a folder beside it,
made with the first of them. A document with none yet is renamed alone, so its commit says nothing of that folder, and a
first comment made elsewhere stayed at the old name, beside no document. Where the page it was made on was still open it was
written again under the new name, and was there twice; where it was not, no one saw it.

## What it decides

1. **A folder named after a document goes where the document went** (`notes.md.annotations/` with `notes.md`), said in
   the move or not: everything kept beside a document is named so. Otherwise as 1142 has it: not where the old folder
   still has something in it, nor over what is at the new name. *Built.*

One left behind before this stays where it is, at the old name.
