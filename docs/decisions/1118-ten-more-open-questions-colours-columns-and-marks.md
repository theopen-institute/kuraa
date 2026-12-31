---
status: done
area: interface
changes: [0096, 0142, 0149, 0150, 0179, 0210, 0216, 0220, 0413, 0999]
---
# 1118 · Ten more open questions, on colours, columns and marks

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-30): *"Yes, merge and build the next ten"*, the ten as recommended. Built.**

## What is decided

1. **Keywords in their colours on the corkboard's cards and in the outline** ([0210](0210-the-inspector.md)), as the
   inspector shows them; in a row of the outline they are changed too. *Built.*
2. **Label and Status called what the workspace calls them** ([0210](0210-the-inspector.md)): *POV* for Label, say, in
   Settings › Components › Document details, shown wherever the field is named; emptied, the name it had. Each label's
   colour is chosen there too, one of the eight or *Automatic*, as a keyword's is. *Built.*
3. **A bookmark to a heading** ([0210](0210-the-inspector.md)): `#` and the heading after a document's title, as `[[`
   takes one. It is kept by the document's id and the heading's, and follows both. *Built.*
4. **The outline's columns chosen, and sorted by** ([0096](0096-corkboard-and-outline.md)): **Columns** offers label,
   status, keywords, words, target and the workspace's own fields. A heading pressed sorts by it, up, then down, then
   back to the folder's order. *Built.*
5. **Several files chosen in the file list dragged together** ([0150](0150-files-chosen-together.md)): one of them dragged
   takes them all, into a folder or between two rows, as one change to undo. *Built.*
6. **The folders in a set's folder are shown** ([0149](0149-a-set-is-one-row.md)) above its
   documents, each opened by a press. They are no documents of the set's: no fields, not filtered or sorted. *Built.*
7. **A document's icon in the links picker** ([0413](0413-a-documents-icon.md)), `[[`'s and Link to document…'s. *Built.*
8. **What is marked on a library's PDF is shown over it** ([0179](0179-an-item-whole-in-the-main-area.md)): Zotero's
   highlights, underlines, ink, pictures' frames and notes, each in its colour; a comment is opened by its button. They
   are read here, and changed in Zotero. *Built.*
9. **Whose comments go into a Word file** ([0216](0216-comments-exported-to-word.md), [0999](0999-a-books-comments-in-word.md)):
   *None*, *Everyone's* or *Only yours*, asked in a book's Export and now in a document's, each time. *Built.*
10. **No saved searches in the file list** ([0220](0220-saved-searches.md)): they have a place of their own, under Search,
    and the file list shows files. *Decided against; nothing to build.*

## Why these

- **The header keeps `label` and `status`** whatever they are called, so naming one writes in no document, and another
  app reads them as before. Search is still typed by the key (`label:`).
- **The outline's columns and sort are this device's**, one choice for every folder: they are how you look, not what the
  folder is. The folder's own order is as it was once the sort is let go of.
- **Zotero's marks are asked for as the PDF is opened**, not kept: they are Zotero's, and seen as they are now.

## What to know

- While the outline is sorted, rows are not moved, one or several. A row changed keeps its place until the pointer and
  the keyboard have left the rows. Folders are sorted by title and words, and come last by any other column.
- A set's columns made before keep their own names; one added takes the workspace's.
- Zotero not reached, a PDF kept on this computer is shown without its marks, and nothing says so.
- *Only yours* leaves out your replies to others' comments, as the Comments panel's does.
- Where two documents have one title, a bookmark's `#` offers the first's headings: type the path instead.
- New: `details.fields` 1.0, `search.properties` 1.1 (`names`), `shown.view` 1.5 (`PageLayer.place`), `kuraa.drag` 1.1
  (`together`), `kuraa.renders` 1.2, `kuraa.compile-folder` 1.2, `kuraa.document-comments` 1.1, `references.sources` 1.1.
  Each only adds.

## Faults found

- Labels and keywords of a document changed without being opened were missing from Document details' lists until the
  next start: they are read again after each commit.
- A tag half typed was wiped when others' values arrived.
- An undo asked for while a move was still being written undid what was done before it: it undoes that move. Of two moves one
  right after the other, the later is undone first, whichever the host answers first.
- A file moved to where one of its name is was shown there until refused, and could leave its row drawn twice. It is not
  shown there now.
- A folder dropped on a set, which takes none, went to the end of the top level, whose order was then kept. It stays.
- Why a move was refused was taken off the screen at once, as the file list was read again. It stays until it is closed.
