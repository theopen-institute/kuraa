---
status: done
area: editor
---
# 0159 · Tables on prosemirror-tables

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0858](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md).
<!-- /made -->

> Follows [0040](0040-writing-in-the-editor.md) (tables in the editor, and why prosemirror-tables
> was not used then), [0102](0102-grid-tables.md) (grid tables) and
> [0132](0132-deleting-several-rows-at-once.md) (deleting several rows at once).

**Status: built.** The editor's tables were all our own code: finding the cell, moving between
cells, adding and deleting rows and columns. Every change rebuilt the whole table and put it in
place of the old one. 0040 left prosemirror-tables out because it needs spans and a header-cell
node. Neither is needed: spans can be attributes that are always 1, and the header can stay an
attribute of the one cell node.

## What changed

- **prosemirror-tables does the editing.** Its `tableEditing()` plugin selects cells (drag,
  Shift+click, Shift+arrows), moves between cells with the arrows (↓ to the cell below, not the
  next one in the text), clears selected cells with Backspace or Delete, and pastes cells into
  cells. Adding and deleting rows and columns are its commands (`addRowBefore`/`After`,
  `addColumnBefore`/`After`, `deleteRow`, `deleteColumn`, `deleteTable`), and Tab is its
  `goToNextCell`. Each touches only the rows and cells it changes: the other cells stay the same
  nodes, so the sync keeps them and a collaborator typing in one keeps what they type.
- **The schema says what each node is** (`tableRole`: table, row, cell), and a cell has `colspan`
  and `rowspan`, always 1. A pasted cell's spans are not read. There is still one cell node, with
  `header`. No `colwidth` and no `columnResizing`: a grid table's widths are counts of dashes in
  the file, not pixels.
- **What is Pandoc's stays ours.** The first row is always the header. The alignment has a letter
  per column and a grid table's widths a width per column. When a column is added or deleted,
  both follow it (`alignWith`, `widthsWith`). After any change this device makes, the tables it
  changed are checked against these rules, for changes that did not come from our commands (a
  paste that widens a table, prosemirror-tables making a short row whole). Also ours: the
  right-click menu and Shift+F10, Enter for the cell below, ⌘Enter to leave the table, `| a | b |`
  then Enter, and Insert table.
- **Tab keeps the cursor after the text.** `goToNextCell` selects the next cell's text. Here the
  cursor goes after it, as before, so typing goes on from there.
- **Selected cells are a rectangle.** **Delete 2 columns** over cells in several rows now deletes
  every column of the selection, not just the one it starts in: the cells shown selected are the
  ones it acts on. A right-click inside them keeps them. Selected cells are shaded (`.selectedCell`).
- **Backspace clears selected cells.** 0132 kept Backspace and Delete editing text, as a selection
  over part of two rows was text then. Selected cells are cells now, so the keys empty them and
  leave the rows.
- **prosemirror-tables tidies only after this device's changes.** Its plugin makes a short row as
  wide as the others. A row can end up short when two people change a table at once (a column
  added while a row is added). If both devices widened it, it would be too wide for the rest, then
  they would widen the rest, and so on. So the plugin does nothing after a collaborator's change.
  The row is made whole by the next change made in that table.
- **A short pipe-table row is read as wide as the rest**, its missing cells empty. It was always
  written that way, so files come out byte for byte as before. Only the editor's table is new, so
  prosemirror-tables never sees an incomplete table.
- **The Pandoc type's version is 6.** The spans are in every cell in the room, and short rows are
  read differently, so a room made before is not resumed.

## Not changed

- **BibTeX is still read by our own reader.** `@retorquere/bibtex-parser` (13.0.15, the parser
  behind Better BibTeX) was tried in place of `readBibtex`. It is left out:
  - Its plain-JavaScript entry (`/js`) adds about 575 kB minified, 113 kB gzipped, to a page of
    2.1 MB. Its default entry is WebAssembly (a 734 kB file), which has to be loaded before anything
    is read, and `readBibliography` answers at once.
  - Reading 3,000 entries took 1.1 s against 37 ms. The bibliography is read again whenever the
    header changes.
  - Turning off its sentence-casing of titles (`sentenceCase: false`) does nothing in this release:
    its options are merged with lodash, which keeps the default list of English languages.
  - It had three major releases in six weeks.
  The reader only has to find each entry's key, family names, year and title for citation chips.
  Pandoc reads the file in full when it renders. A test now covers the names and accents it reads.
- prosemirror-tables adds about 27 kB minified, 9 kB gzipped, to the page.
