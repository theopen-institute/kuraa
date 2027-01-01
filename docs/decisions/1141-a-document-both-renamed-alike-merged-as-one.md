---
status: done
area: sync
changes: [0222, 1087]
---
# 1141 · A document both renamed alike is merged as one (merge version 14)

> Found by the people sim ([1119](1119-people-simulated.md)). Two people each wrote more at the end of one paragraph of a
> new document, while apart. When they met, the paragraph stood there twice, once with each one's words, and nothing said
> so.

**Status: built.**

A merge finds what both sides started from by the file's name. A file one side renamed is followed
([0222](0222-kuraa-makes-its-own-merges.md)); one *both* had renamed was not, as neither changed anything at the old
name. A new document is named by its title on whichever device closes it, so two people apart in a fresh one both rename
it, and to the same name. It then looked like two documents made apart that happen to share a name: with nothing known of
what they started from, all of both was kept, and all they shared was there twice.

## What it decides

1. **A file both sides moved to the same new name is merged from what it was at the old one**: by the moves each side's
   commits say, or the same content under the new name. Written in two places, both are taken, and what they share is
   there once; at one place, it is two versions to choose from, and said so, as in any document. Where two files went to
   that name, or the two sides' moves differ, nothing is assumed. *Built.*
2. **`MERGE_VERSION` is 14.** [1087](1087-a-sets-file-merged-by-its-settings.md) (a set's file merged by its settings), kept
   for the next change of it, goes with it. *Built.*

## Not decided

- A document the two sides gave different names is two documents, each with all of it. *Known limit.*
