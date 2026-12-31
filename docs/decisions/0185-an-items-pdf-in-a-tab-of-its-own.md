---
status: done
area: formats
changes: [0179]
---
# 0185 · An item's PDF in a tab of its own, fetched only when asked for

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0192](0192-one-page-tabs-and-beside.md) and [1131](1131-ten-more-open-questions-built-or-closed.md).
<!-- /made -->

**Status: built** (revised by [0192](0192-one-page-tabs-and-beside.md): the PDF opens in the item's place, Back going back to it; in a tab of its own by ⌘-click). Revises [0179](0179-an-item-whole-in-the-main-area.md). An item's page shows its bibliographic
data alone; its PDF (or an image of it) opens in a tab of its own when it is asked for, and only then is it fetched,
how far it has come shown as it comes.

The owner: *"In the zotero plugin, don't try to fit the details window and the pdf side by side. Instead, show the
bibliographic data first, then open the pdf in a tab if the user clicks on it. Don't download any pdfs unless
requested explicitly, and show progress as it goes."*

## What is decided

### The item's page: its details first, nothing fetched

The page of 0179 keeps everything but the PDF beside it: the library, title and authors; Cite, Open in Zotero, New
note, Back; where the workspace cites it; its details, abstract, notes and files. Showing it fetches no file.

- **Open PDF**, at the top beside Cite, where it has a PDF kept at the library (its first).
- In **Files**, a PDF or an image kept at the library has **Open**; any file kept there has **Save…**, which says how
  far it has come as it comes (*Saving… 40%*, or its size so far where the size is not known).

### The file's tab

**Open** shows the Library's second page, `file` (*A file of your library*), with the item, the file's key, its
name and type, the item's title and the library's label. It is a tab of the pane worked in, **kept** (not a preview),
beside the item's: the item's page stays in its own tab, and the next row clicked in the Library takes the item's
preview tab's place, not the PDF's. Opened again, the tab it has is shown. The tab is named by the file's name.

In it: the file's name and the item's title, a progress bar, and *Fetching from Zotero… 3.2 MB of 12.0 MB (26%)*
(its size so far where Zotero does not say its size); then the PDF, drawn by pdf.js as in 0179, or the image. A
failure says why, with **Try again**. Its tab closed while it comes, the fetch stops: in the page, at the host, and
from Zotero.

The contract: `showPage(page, arg, { keep })` (a core from before it shows a preview), and `ReferenceService.file`
told `progress` and a `signal` (a core from before it says nothing of its progress).

### Progress from Zotero, not only from the host

The slow part is Zotero to this computer, not the host to the page, so the host gives the file **as it comes**:
`ReferenceLibrary.fileStream` (optional; the host uses `file` where a source has only that) gives its type, name,
size (null where the source does not say it) and its bytes as they arrive. Zotero's: from this computer where kept,
else from where Zotero keeps files, written to this computer as it comes and kept once whole (a fetch stopped early
leaves nothing, not half a file); its size from Zotero's answer, a file larger than 300 MB refused before it comes;
waiting at most 30 seconds for the answer, and as long between one piece and the next. The host says the size
(`content-length`) where known and sends each piece on; the page reads them as they come.

## Why this way

- **A tab, not a column**: a PDF wants the width of a pane, and the details want to be read first. As tabs, each has
  the whole pane, both stay open, and a pane split (0178) puts them side by side for whoever wants that.
- **Kept, not a preview**: a PDF opened on purpose is something to read; a preview would be lost to the next row
  clicked in the Library.
- **Streamed through the host**: progress of the host's answer alone would sit at nothing while the host fetched
  from Zotero, then jump to the end.

## Not decided

- A PDF's tab restored after a reload fetches it again: from this computer, where it is kept, and from Zotero only
  where it is not (it changed there meanwhile, or the copy's files were cleared).
  *Answered in the item itself, and built so (FilePage.vue).*
- Opening a PDF from the Library's list without the item's page. *Done in [1131](1131-ten-more-open-questions-built-or-closed.md).*
