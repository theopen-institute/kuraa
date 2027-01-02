---
status: done
area: formats
---
# 0765 · Office documents drawn as printed, in their own fonts

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1109](1109-ten-more-open-questions-answered.md).
<!-- /made -->

> Adds to [0219](0219-office-documents.md) (office documents drawn and edited by LibreOffice) and
> [0683](0683-word-files-in-fixed-colours-and-drawn-as-typed.md) (Word files drawn as typed).

**Status: built.** The owner opened a CV, a Word file laid out in a table without borders and set in Lato, beside the
same file as Word shows it: in Kuraa, grey lines boxed every row, and the text was in a serif, its lines broken in other
places. Two causes, both LibreOffice's defaults as Kuraa ran it.

## Writer's boundaries off

Writer draws aids to editing that are not in the document: grey lines around a table that has no borders, marks at
the corners of the text area, lines around sections. Word shows none of them by default, and a document opened in
Kuraa is read far more than its tables are edited, so none are drawn. They are set off in LibreOffice's user profile
(`/instdir/user/registrymodifications.xcu`, written before it starts: `ShowBoundaries`, which since LibreOffice 25.2
governs them all, and the three it took over, `TableBoundaries`, `TextBoundaries`, `SectionBoundaries`), so every view
has them off from its first tile. The `.uno:ShowBoundaries` command, posted to each view as it opened, was tried first:
LibreOffice runs it later, and a tile painted before it showed the lines.

## The document's own fonts

LibreOffice brings some 47 families of its own (Liberation, Carlito, Caladea, DejaVu, Noto …) and draws any other
font a document names in one of them; Lato became a serif. Now each family a document names (Word's font table and
runs, DrawingML's Latin, East Asian and complex-script typefaces, Excel's fonts, OpenDocument's font faces) that
LibreOffice lacks is looked for, in this order, before the document is opened:

1. **On this computer**: its system's fonts, the person's own, and those Microsoft Office installed (Calibri, Cambria,
   kept inside its apps on a Mac). Looked over once and again every ten minutes (a quarter of a second on a Mac). A
   file over 40 MB (a whole CJK collection) is left out, as LibreOffice holds each in its memory.
2. **From Google Fonts' open fonts**, fetched once per computer and kept in the cache beside LibreOffice (0219):
   regular, bold and their italics, or the weight a Word family's name ends in (*Lato Light* is Lato's 300, and its
   file is named *Lato Light* too). Only the open catalogue's files (`fonts.gstatic.com/s/…`), never the others its
   API also serves, the fonts Google is licensed to show in its own apps (Calibri among them). A family Google Fonts
   does not have is not asked for again for a week. A document waits four seconds at most: a font still coming is kept
   for the next time it is opened.
3. Otherwise LibreOffice's own, as before (Calibri is still drawn in Carlito, made to its measure, where Office is not
   installed).

What Google Fonts is told is only a family's name and the styles asked for, never the document; the component already
may reach the network (`network`, for LibreOffice itself).

**Giving them to LibreOffice.** Its fontconfig looks in `/usr/share/fonts`, empty in its build: the fonts are written
there before it starts, and it reads them as it first lays out text. LibreOffice reads its fonts only then; its
LibreOfficeKit option for adding one later (`addfont`) is built for Linux alone, not WebAssembly. So a font asked for
while it runs is carried in by a document of its own: an empty OpenDocument text embedding it, which LibreOffice takes
as it opens it, for every document, and lets go when it closes it, so that one is never closed. A font whose maker
allows no editing with it is not taken from an embedding (LibreOffice asks, and in Kuraa nobody can answer); it waits
for LibreOffice's next start, as does one too large to carry.

## Not decided

- Whether a person may turn the fetching from Google Fonts off. Not asked for; it would be a setting of the office
  documents component's own. *Settled by [1109](1109-ten-more-open-questions-answered.md).*
- Fonts embedded in a Word file itself (`w:embedRegular`) are LibreOffice's to read, as it does; not tried here. *Settled by [1167](1167-formats-and-files-closed-video-sheets-pages-and-versions.md).*
