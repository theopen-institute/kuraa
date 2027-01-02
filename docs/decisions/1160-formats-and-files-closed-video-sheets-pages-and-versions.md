---
status: done
area: formats
changes: [0109, 0116, 0194, 0197, 0213, 0219, 0543]
---
# 1160 · Formats and files closed: video and sound in the text, sheets and slides, a PDF's page linked, and every file's versions

> The eighteen questions the records had left about formats and files, each answered as it was recommended.

**Status: decided by the owner (2027-01-01): *"yes, do them all as you recommend"*: nine to build, six to close and two
left open. Built, but for reading PDFs on a thread of its own, which measuring showed was not needed. Notion's comments
are left open, as its exports can hold them after all.**

## What is decided

1. **Video and sound play in the text, and a PDF shows as a box that opens it** ([0109](0109-a-documents-own-files.md)). Data files are not
   shown as tables. *Built.*
2. **A Scrivener project's own fields and targets come with it** ([0116](0116-importing.md)): its custom metadata as the
   workspace's fields, its word targets and deadline as its documents'. Its collections do not. *Built.*
3. **A Notion relation is links** to the documents imported ([0194](0194-importing-from-notion.md)). People stay names. *Built.*
4. **An Obsidian link to a block goes to the heading it is under** ([0197](0197-importing-from-obsidian.md)). *Built.*
5. **PDFs are read for search where they were** ([0213](0213-search-finds-text-in-pdfs.md)), not on a thread of their own, giving way to everything
   else between pages. *Built.*
6. **A page of a PDF can be linked to** ([0213](0213-search-finds-text-in-pdfs.md)). A PDF's words are not counted. *Built.*
7. **A spreadsheet's sheets are added, named, moved and deleted, and a presentation's slides moved** ([0219](0219-office-documents.md)). No
   slideshow, and no `.doc`, `.xls`, `.ppt` or `.rtf`, which saving back to would lose too much. *Built.*
8. **A file shown as it is has its versions in History** ([0219](0219-office-documents.md)): an Office file's, and as well a PDF's and a
   picture's. One is shown in the file's place, and can be restored. *Built.*
9. **Edit › Copy on a picture is tested in the desktop app** ([0543](0543-an-image-copied.md)), in CI alone, as it replaces what is on the
   computer's clipboard. *Built; its first run is CI's.*
10. **Notion's database views are not imported** ([0194](0194-importing-from-notion.md)): an export has the rows of one view and says nothing of
    the others. *Decided against; nothing to build.* Comments: an export can include them, which was not known when
    closing them was recommended. *Left open.*
11. **Ulysses' and Bear's own marks are not read** ([0197](0197-importing-from-obsidian.md)). *Decided against; nothing to build.*
12. **No Kuraa comments on Office files** ([0219](0219-office-documents.md)), which have comments of their own. *Decided against; nothing to build.*
13. **LibreOffice runs in the host alone** ([0219](0219-office-documents.md)), not in the page, with nothing to choose. *Decided against; nothing to
    build.*
14. **A Word table with joined cells** is not kept as a table ([0683](0683-word-files-in-fixed-colours-and-drawn-as-typed.md)). *Known limit.*
15. **Fonts embedded in a Word file** are LibreOffice's to read ([0765](0765-office-documents-drawn-as-printed-in-their-own-fonts.md)). *Settled.*
16. **Word's tracked changes as suggestions** ([0199](0199-word-comments-imported.md)) wait for Kuraa to have suggestions. *Left open.*
17. **The text of scanned PDFs** ([0213](0213-search-finds-text-in-pdfs.md)) is a feature of its own. *Left open.*

## How

- **Video and sound** are written as an image is, `![The tide](tide.mp4)`, which pandoc reads as what it is. In the
  text each is a box with its name; nothing is fetched until it is pressed, as a video can be large. Dropped or pasted,
  one is kept with the document as any file is ([1111](1111-ten-more-open-questions-answered-again.md)) and put in so; a PDF dropped is a link, as before. A web page and
  an e-book play them; a PDF and a Word file have their words in their place.
- **PDFs read for search**: a manual of 3,948 pages held the host for 72 ms at the longest, ordinary papers for 9 to
  17 ms. Only a PDF with nothing in it compressed, made for the measuring, held it for a second, as reading it never
  once waited. Now it waits between pages, as an e-book's reading does.
- **A link to a page** is *Copy link to this page*, in the menu of a right-click on it. It is pasted as
  `[smith.pdf, page 12](sources/smith.pdf#page=12)`, written from where the document is, the page by its place in the
  file, its name as the PDF numbers it. In another workspace it is its words alone.
- **A past version** is asked of the host as the bytes it was, and shown by what shows the file now. LibreOffice opens
  it from a copy, only to read, with nothing saved. Restoring writes those bytes and commits them over the version
  there, which stays in the history; an Office file being edited is saved and closed first.

## Later

- A video is fetched whole before it plays. *Known limit.*
- A PDF's text has no link to a passage in it, only to its page; a quotation taken from it has one. *Known limit.*
