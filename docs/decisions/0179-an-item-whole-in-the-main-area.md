---
status: done
area: research
---
# 0179 · An item of a reference library, whole, in the main area

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0185](0185-an-items-pdf-in-a-tab-of-its-own.md), [0786](0786-a-folder-view-kept-as-the-workspaces-list-is-read.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).
<!-- /made -->

**Status: built.** Clicking an item in the Library (the sidebar's view of your reference libraries,
[0177](0177-reference-libraries.md)) shows it whole in the main area, in a document's place: its
bibliographic details, its abstract, its notes, its files, and its PDF beside them, drawn by pdf.js.
For that, the core lets a component show **pages** of its own in the main area.

The owner: *"Next phase for zotero. When clicking on an entry in zotero's sidebar panel, the main
panel should show the full content, including bibliographic details, notes/files, and the pdf."*

## What is decided

### A component's pages, in the main area

The main area showed a document, or a folder in a component's folder view
([0096](0096-corkboard-and-outline.md)). Now a component may also show a **page** of its own there:

- `ClientFeature.pages` (each `{ id, label, mount(element, ctx) }`), asked for with
  `FeatureClientContext.showPage(page, arg)`, `arg` what it is to show (an item's address). The
  page is given navigation's context and `arg()` (`FeaturePageContext`), and drawn anew for another
  `arg`. `shownPage()` says which is shown, for navigation to mark it.
- It takes the document's place, as a folder view does: opening a document, or showing a folder, takes
  it away. Nothing about files changes for it: it is no file.
- A core from before it has neither; a component asks `showPage?.()` and does without.

### The item's page

`@kuraa/library`'s page `item`:

- **At the top**: the library it is in, its title, its authors; **Cite in ‹the document last open›**,
  **Open in Zotero**, **New note from ‹that document›** (made from it, linked, as in 0177), and **Back
  to ‹that document›**. Where the workspace cites it, and whether the entry there differs from the
  library now (**Update**).
- **Details**: its type (Zotero's, in words: *Journal article*), authors, editors, year, where it
  appeared, volume and issue, pages, publisher and place, edition, ISBN, ISSN, language, collections,
  when it was added, its DOI and its address.
- **Abstract**, whole.
- **Notes**: as the sidebar listed them under an item (read, linked, copied, edited in place;
  `NoteList`), now here.
- **Files**: each of its attachments: one kept at the library (a PDF or an image **Shown**, any of them
  **Saved…** by its name), a web page (**Open**), or one on the disk of whoever added it, said to be
  out of reach from here.
- *(Revised by [0185](0185-an-items-pdf-in-a-tab-of-its-own.md): the PDF opens in a tab of its own when asked for, and is fetched only then.)* **The PDF**, its first, shown at once beside the rest (the details in a column of their own, the PDF
  the rest of the width; one above the other in a narrow window).

The sidebar's list goes on as it is scrolled: the next page of items (fifty at a time) is asked for as its end
comes within reach of its bottom, **More** staying for where that does not come about. The owner: *"Also, add
infinity scroll (auto next page) to the zotero list."*

The sidebar's rows no longer open below themselves: a click shows the page, the row marked while it
is shown. They are still dragged into a document to cite there.

**Citing from the page.** While the page is shown, no document is open, so there is no cursor to cite
at. **Cite** goes back to the document last open and cites at the place its cursor was as it closed:
an editor that closes now leaves its cursor's place behind (`EditorReferences.onInsert`'s `where`), and
a citation asked for before it is written in again goes there (`at`), waiting for its text to be there.

### The PDF: pdf.js

The browser's own PDF viewer is not the same in every engine, nor in the desktop app on every system
(WebKitGTK has none). So the PDF is drawn by **pdf.js** (`pdfjs-dist`), Mozilla's renderer, an
established library: read in its worker (which evaluates nothing; XFA forms off), each page drawn as it
comes into view, sharp on dense screens, with its text over it to select and copy (pdf.js's text
layer, its CSS as its own viewer has it); zoom out, in, and to the width.

### The files: fetched once, kept on this computer

The copy of each library now keeps its attachments' title, type, file name, kind and address (format
4; a copy of format 3 fetches its attachments alone again). `ReferenceItem.files`, and
`ReferenceLibrary.file(item, key)`: only one of that item's own attachments kept at the library (never a
link, a file on someone's disk, or another item's), fetched through Zotero's redirect to where it keeps
files without the key (the key goes to Zotero alone), and kept on this computer beside the copy
(`references/cache/zotero/files/`, readable only by its owner) by its version, so it is fetched again
only once it changes. At most 300 MB.

The host gives one to the page (`GET /api/references/file`) as it gives the workspace's own files
(`/api/raw`): its type never sniffed, nothing in it run (`default-src 'none'`), and, where its type is
not one the page shows (a PDF, an image, plain text), only a download, by its name.

## Not decided

- Zotero's annotations on a PDF (its highlights and notes, items of their own): not shown over it. *Done in [1118](1118-ten-more-open-questions-colours-columns-and-marks.md).*
- Snapshots (web pages kept as HTML): saved, not shown, as anything else not a PDF or an image. *Done in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
- A page for a note on its own (not an item's): such notes are read in the sidebar as before. *Done in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
