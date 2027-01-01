---
status: done
area: sync
changes: [0136]
---
# 1138 · What was not sent is what was typed here, never what others typed

> Found by the people sim ([1119](1119-people-simulated.md)). A sentence stood twice in a document, after half of
> itself. One person had clicked in the document while another was typing it, and had gone on to another document. When
> they opened it again a quarter of an hour later, the half they had seen was put in again, as an edit of theirs.

**Status: built.**

While an edit is on its way to the host, the page keeps the room as the host last had all of its edits
([0136](0136-what-a-review-of-the-whole-application-found.md)). If the room is replaced, or the page is closed and the host lets go of the room, what
differs from that is taken for edits never sent, and is carried into the document as it is next opened.

Two things were wrong with it:

- **A click began it.** The editor's binding makes a transaction of each click and each move of the cursor, with nothing
  in it. The room was kept then too, and as there was no edit to arrive, it was never let go of.
- **What others typed since counted as this person's**, as the whole room was compared with the one kept.

So whoever clicked in a document with others at work in it, and opened it again later, carried in what the others had
written while they looked. Mostly that changed nothing, as the document said the same by then. Where it had been written
on, a passage stood twice; where it had been deleted, it could come back.

## What is decided

1. **Only an edit begins it**: a transaction that changed nothing keeps nothing.
2. **What comes from the host is added to what is kept**, as long as it is kept. The two then differ by the edits made in
   this page alone, and by those an earlier page made and never sent.

## Not decided

- What a page of an earlier version kept is read as it is: a document clicked in then may have others' words carried
  into it once more, the first time it is opened after the update. *Known limit.*
