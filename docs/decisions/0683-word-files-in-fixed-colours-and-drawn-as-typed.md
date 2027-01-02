---
status: done
area: formats
---
# 0683 · Word files in fixed colours, drawn as typed, their layout tables read

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0972](0972-the-page-and-the-app-hold-what-they-are-given.md).
<!-- /made -->

> Adds to [0219](0219-office-documents.md) (office documents drawn and edited by LibreOffice), [0297](0297-any-file-dropped-on-the-file-list.md)
> (any file added as it is), [0116](0116-importing.md) (importing a Word document) and the Word export. kuraa.format 4.7.

**Status: built.** A tester's report: *"It seems like the default text color for adding documents is white. For .docx"*,
with the Word file it happened to (a CV). Looking at it found three more things wrong.

## White text: colours the system's, made fixed

The file's theme named its text colour and its page colour by the system's: Word's `<a:sysClr val="windowText"
lastClr="000000"/>`, "the computer's window text". Written on a light system it is black; shown where the system is
dark (Quick Look, Pages, a phone in dark mode) it is white, on a page that stays white. Kuraa's own viewer draws it
black, as LibreOffice reads it; the file as kept was what showed white elsewhere. The owner: it should be fixed black.

- **A Word, Excel or PowerPoint file added to a workspace** (dropped, Add files…, Import's *Add it as it is*) is kept
  with its themes' system colours made the colours they stood for where it was written (`lastClr`; else black for
  window text, white for the window): fixed. Nothing else in it changes. A file with none, an older binary file, or
  one that cannot be read is kept as given.
- This is a shown type's to say (`ShownType.kept`, kuraa.format 4.7): the office format does it, the host runs it on
  each file of the type added to a folder, keeping the bytes as given where it fails. A file already in a workspace
  is not rewritten; LibreOffice's own save, the first time one is edited, fixes its colours the same way.
- **A Word file Kuraa exports** has its theme's system colours fixed too, as it is finished.

## Drawn as typed

LibreOffice says nothing here of what to paint again in a text document: no `INVALIDATE_TILES` came from Writer in
this build, so text typed into a Word file stayed unseen until its save drew the page again (four seconds after the
first change, then two minutes). The viewer now paints again itself after an edit LibreOffice says nothing of within
150 ms: the tiles from the cursor's line down, as often as that while typing goes on; once it stops (700 ms), all in
sight, and the document's size asked for (a page added). Where LibreOffice does say (a spreadsheet, a presentation),
it is as before.

## No speckles beside the page

The buffer each tile was painted into was memory LibreOffice paints nothing in beyond the document's pages: the
margins showed coloured noise, and an earlier tile's text (a ghost of the page, offset). Each is cleared first, so
the viewer's own surface shows there.

## Layout tables read

A Word file laid out in tables (the CV's sections were tables, title rows joined across, lists in cells) came in by
Import as grid tables the editor cannot hold, shown as raw text: screens of `+---+|`. The editor holds a table of one
header row and a paragraph in each cell ([0102](0102-grid-tables.md)). Now, in pandoc's tree before it is written:

- a table the editor can hold stays a table;
- one it could hold but for a header row gets its first row as one (Word's tables often say none);
- any other is laid out as what its cells hold, row after row, cell after cell, its caption first: the CV reads as
  its headings, paragraphs and lists.

Every import goes through pandoc's tree for this (as one with Word comments did already, 0199).

## Not done

- A table with joined cells kept as a table: the editor's tables have no spans (0159). *Known limit.*
- Asking LibreOffice why Writer sends no tile invalidations in its WebAssembly build: the viewer no longer depends on
  them. *Dropped: the viewer no longer depends on tile invalidations.*
