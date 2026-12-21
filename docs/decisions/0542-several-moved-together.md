---
status: done
area: interface
---
# 0542 · Several moved together

Files and folders chosen together in the file tree ([0150](0150-files-chosen-together.md): ⇧⌘-click, Shift-click)
could only be moved one at a time: Move to… ([0312](0312-move-to.md)) moved the row pressed, and to another workspace
([0393](0393-move-to-another-workspace.md)) the same. Now **Move to… on a row chosen with others moves them all**, within
the workspace or into another.

**Status: built.** The owner (2026-12-08): *"You can't select a bunch of folders or files and move them together to a
new workspace."*

## In the menu and the dialog

- The menu of a row that is one of two or more chosen says **Move N items to…** (a file's and a folder's alike); a row
  not among them has its own menu, as before, as file lists do.
- The dialog is headed *Move N items to*. In this workspace, the folder they are all in, if they are in one, is shown
  *where it is* and not offered; a folder among them, or inside one of them, is not offered. In another workspace,
  every folder is offered, as for one.
- What is inside a folder chosen goes with it, not on its own.

The core knows what is chosen from what it shows together (`shownFiles()`, 0150), so the components' contract is
unchanged.

## Within the workspace

Each is moved as one is (a rename), in turn. Before any is moved, two of one name, or a name taken in the folder, is
refused and nothing moves. Those already in that folder stay. Undone together: one ⌘Z (or the note's Undo) moves them
all back. Their tab, showing them together, follows them (as a rename's does), and the tree keeps them chosen where
they are now.

## To another workspace

`POST /hub/api/move` takes `paths` in place of `path` (`moveAllAcross`, `move-across.ts`). Each is checked before any goes:
a name taken there, two of one name, a link, one this person may not take out. One refused moves none. Then each is
moved as one is (0393), in turn, each with its two commits. A move cut off part way leaves those already moved there,
and the rest here, never none of anything. A document kept beside one moved (its companions, its own files) goes with
it and is not moved again. The note says how many went, and, as for one, the documents left here linking to what went
(a document that went too is not named), and others' files that stayed. Their tab, with nothing of them left here, is
closed.

## Not decided here

Dragging several chosen together; deleting them together (0150's *Not yet*).
*Done in [0988](0988-several-deleted-together.md) for deleting.*

## Tested

`packages/host/test/move-across.test.ts`: a folder, a file in it, a file elsewhere and one at the top moved together, the
one inside the folder going with it, the one link left named; a name taken there, and two of one name, moving none.
`tests/e2e/hub.spec.ts`: two chosen moved into a folder, still chosen there; a folder and a file chosen moved to another
workspace.
