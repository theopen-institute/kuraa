---
status: done
area: interface
changes: [0150, 0397]
---
# 0988 · Several deleted together

> Goes on from [0542](0542-several-moved-together.md), which moved files and folders chosen together
> ([0150](0150-files-chosen-together.md)) as one, and left deleting them together open. Changes
> [0397](0397-undo-for-files.md)'s delete for rows chosen with others.

**Status: asked for by the owner (2026-12-21); built.**

## What is decided

1. **The menu of a row chosen with others deletes them all**: *Delete N items* on a file's row, *Delete N items…* on a
   folder's (it asks); a row not among them has its own menu, as before. The file view's Delete key does the same
   where the row it is pressed on is one of them. What is inside a folder chosen goes with it, not on its own.
2. **Asked once where it is much**: where a folder is among them, or they are more than ten files in all (as
   [0821](0821-deletions-made-outside-asked.md) counts deletions made outside the app many): *Delete N items, M
   files in all? They are deleted for everyone. You can undo it.* Otherwise deleted at once, as one file is (0397),
   since Undo puts them back.
3. **Each is deleted as one is, in turn**; one that fails stops the rest, said as its error, those deleted before it
   staying so. They go from the list at once, as one does.
4. **Said once, undone together**: *Deleted N items.*, with Undo; one ⌘Z where no text is typed puts them all back,
   and redoes them together.

## Tested

`dev/tests/e2e/hub.spec.ts`: two files deleted together from the menu, unasked, said once, both back by one Undo; a
folder and a file deleted together, asked once, the file not chosen kept.
