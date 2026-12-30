---
status: done
area: interface
---
# 0372 · In and out of a document set by dragging

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0493](0493-a-sets-title-opens-its-document.md) and [1108](1108-ten-open-questions-answered.md).
<!-- /made -->

> Adds to [0149](0149-a-set-is-one-row.md) (a set is one row in the file tree) and
> [0142](0142-document-sets.md) (document sets).

**Status: built.** The owner: *"If you drag a folder into a document set in the sidebar, it just
sort of disappears. That shouldn't happen. Also, it should be possible to drag documents out of
document sets. Don't clutter the screen up to do this, though. dragging the title is enough."*

## What changed

**No folder into a set.** A set's list shows the documents directly in its folder, and its row in
the tree never opens (0149), so a folder dropped onto it was out of sight everywhere. The tree no
longer takes a folder dropped onto a whole folder (`FileMark.whole`): the row does not light up,
and the drop does nothing. Beside the set's row it lands as before, in the folder the set is in.
A folder dragged in from the computer onto a set's row goes beside the set, in the folder it is
in; files on their own go into the set, as before. Files that are not documents are still taken (a
set's list does not show them either); that is left as it was.

**A document dragged out by its title.** A set's row now carries a file's drag (`FILE_DRAG`,
`{ kind, path }`), as the tree's rows do, whether the list is sorted or not; so whatever takes the
tree's drags takes it: the tree (moved to the folder it is dropped on or beside, out of the set),
the sidebar's header (to the top level), a pane (opened there, 0178), a document's text (a link,
0182). Arranging within the list is as before, and only while no sort is chosen.

Nothing new is drawn. The title is the grip: until it is clicked, its field takes no pointer, so a
drag that starts on it is the row's, not a selection of its text. A click (no drag) types in it,
the caret put where the click was, measured from the title's text as it is drawn, so clicking into
a title to change a word works as it did. Once it is being typed in, a drag in it selects its text.
The row's other fields are as before: a drag from one selects its text.

## Not yet

- Files that are not documents (an image, a PDF) dropped onto a set: taken into its folder and
  shown nowhere, as before. *Done in [1108](1108-ten-open-questions-answered.md): listed.*
