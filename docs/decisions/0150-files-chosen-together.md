---
status: done
area: interface
---
# 0150 · Files chosen together, as one text

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0192](0192-one-page-tabs-and-beside.md), [0989](0989-several-deleted-together.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md) and [1118](1118-ten-more-open-questions-colours-columns-and-marks.md).
<!-- /made -->

**Status: built** (one at a time now by ⇧⌘-click, ⌘-click opening a tab: [0192](0192-one-page-tabs-and-beside.md)). Rows of the file tree are chosen together as file lists choose them, and two or more
are shown together in the main area, in the **Text** view ([0148](0148-a-folder-as-one-text.md)): one
text of every document chosen, a folder chosen with all that is in it.

The owner: *"it should be possible to select multiple files in the sidebar and then they should all
show up as continuous text. Use standard select controls to grab individual and ranges of files"*.

## What is decided

**Choosing, in the file tree** (`@kuraa/files`; `choose` in `tree.ts`, plain rules over the rows' keys):

- **A click** opens the row, as it always did, and chooses nothing; it is where a range begins.
- **⌘-click** (Ctrl-click on Windows and Linux) adds the row to what is chosen, or takes it away. Where
  nothing is chosen yet, it starts from the row open (the document open, or the folder shown), so a
  document open and ⌘-click another chooses both.
- **Shift-click** chooses every row from where the range began to this one, in the tree's order, closed
  folders' rows not among them. **Shift+↑ / Shift+↓** do the same from the keyboard, a row at a time.
- Rows chosen are marked as the open file is (without its weight), and said so to a screen reader
  (`aria-selected`). A folder's row may be chosen as a file's is.
- **Two or more chosen are shown together** (below); **one left** is opened, as a click opens it. Opening
  a document, or showing a folder, from anywhere, chooses none again.

**Shown together**: the core gives navigation `showFiles(paths, view?)` beside `showFolder`, and tells it
what is shown (`shownFiles()`). It shows them in a folder view that offers selections
(`FolderView.selection: true`): the one asked for, else the one last shown for a selection, else the
first. The view is told what it shows by `FolderViewContext.selection()` (the paths, a folder's ending
in `/`, in the tree's order; null for a folder); its views' switch offers only those that take
selections. All additions: `FEATURE_API_VERSION` stays 2.

**The Text view offers selections**: what is chosen, wherever it is, in the tree's order (`chosenSections`):
each document chosen, and each folder chosen as it stands in its own folder's text (by its text, where it
has one, else a heading over all that is in it); what is not a document to write in, passed over. It is
headed by how many were chosen (*4 chosen*).

## Not yet

- Dragging or deleting the rows chosen together (each is done one at a time). Moving them together by Move to… is
  built: [0542](0542-several-moved-together.md).
  *Done in [0989](0989-several-deleted-together.md) for deleting; and in [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) for dragging.*
- The corkboard and outline offering selections. *Done in [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).*
- Choosing in other navigation views, or from a search's results.
  *Partly built in [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), a search's results opened together; left: choosing in other navigation views.*
