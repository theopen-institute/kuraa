---
status: done
area: research
changes: [0082, 0824]
---
# 1120 · Others' comments go with their document, and come back with it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1166](1166-a-document-kept-is-kept-with-its-comments.md).
<!-- /made -->

> The people sim of 31 December (three people, thirty-three days) left twelve folders such as
> `tide-tables-955.md.annotations` in everyone's file list: a document deleted took only its deleter's own comments with
> it, as [0082](0082-annotations.md) had decided. Asked whether others' should go too, the owner: *"Yes, remove others'
> comments with the document, restore on undo."*

**Status: asked for by the owner (2026-12-31); built.** Replaces 0082's *A document deleted leaves others' annotations on it as
theirs*.

## What is decided

1. **A document deleted takes everything kept beside it**: everyone's comments, codings and whatever else a component
   keeps in people's own files. A folder deleted takes those in it.
2. **Undo puts all of it back**, each file as it was and in the space it was in. Where someone's own file has come again
   meanwhile (a comment made on another device before it heard of the deletion), theirs as it is now stays, and the undo
   goes on.
3. **So does *Put them back for everyone*** ([0824](0824-put-back-for-everyone.md)).
4. **What was left before can be deleted** by anyone who may change files there: a folder beside no document is no one's own.

## How every device takes it

A person's own file is theirs alone to change while its document is there (0082), and that stays. What is beside no
document is judged as any file. So a deletion is two commits: the document with the deleter's own, then the others',
beside nothing by then. Put back, it is the other way round: the others' first, then the document. No rule of the gate
changes, `PROTOCOL` stays, and a device of an older version takes both.

A folder of comments deleted by itself, its document still there, keeps others' as before.

A device with the document open, its person's own comments on it, finds their file gone with the document. That was read
as comments not yet written, for which a document is written again (1000 A3). They are compared with the file as the
branch last had it: only what was never committed brings a document back. (A device of a version before this one, with the document
open and its person's comments on it, still brings it back.)

## Not decided

- A comment committed on one device while the document is deleted on another is on no document once the two are merged: it
  stays, shown greyed in the file list as before, for anyone to delete. *Known limit.*
- A document deleted in the file browser leaves what was beside it where it was
  ([0800](0800-a-move-made-in-the-file-browser.md)), as Kuraa cannot always tell a deletion there from a rename. *Known limit.*
- A document moved to another workspace leaves others' own files that may not go with it, theirs.
