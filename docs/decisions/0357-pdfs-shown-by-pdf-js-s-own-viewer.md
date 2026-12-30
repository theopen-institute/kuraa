---
status: done
area: formats
changes: [0198, 0330, 0334]
---
# 0357 · PDFs shown by pdf.js's own viewer

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1112](1112-ten-more-open-questions-headings-books-and-merging.md).
<!-- /made -->

> Follows the second review of the core (3 December 2026, kept outside the repository): its row on the PDF viewer,
> which asked whether Kuraa's own page layout over pdf.js should give way to pdf.js's viewer (`pdfjs-dist/web`).
> Changes how [0198](0198-pdfs-a-format-shown-as-it-is.md)'s viewer, moved into format-pdf by
> [0334](0334-the-pdf-viewer-the-pdf-formats.md), lays out and draws its pages, and replaces
> [0330](0330-a-pdfs-pictures-let-go-out-of-view.md)'s letting go of pictures with the viewer's own.

**Status: built.** The owner: *"keep moving forward, including the shift to pdf.js viewer"*.

## Why

`PdfView.vue` laid out its pages itself: a box per page, a canvas drawn as the page came near, pdf.js's text layer over
it, then the marks and the caller's overlay; it let go of far pictures by distance (0330), and zoomed by laying every
page out again. pdf.js's own viewer (`PDFViewer`, what Firefox shows PDFs with) does all of that, and more that ours
did not: a PDF's links (to its own pages, and outside), a picture drawn at the screen's pixels and then sharpened as
it is zoomed, pages kept by how recently they were seen, and the find controller and the outline to build on. Kept
by pdf.js's own people and tried on every PDF Firefox opens, it is what the "established libraries" rule asks for;
ours was a few hundred lines of the same thing, less well.

## What is built

- **The pages are pdf.js's viewer's** (`pdfjs-dist/web/pdf_viewer.mjs` and its CSS), in a box of the view's own
  under the bar, as before. `src/view/pdfjs.ts` loads pdf.js and sets it where the viewer looks for it, once, before
  the viewer is loaded. Each page's box is still `pdf-page:<n>` to the tests and to what draws over it.
- **The view's props, events and what it exposes are as they were** (`blob`, `title`, `places`, `marks`, `place`,
  `overlay`, `overlayActive`; `reveal`, `clearSelection`, `markRect`, `pageLabel`, `speech`): the format, the
  Library and Devices use it unchanged.
- **Places are counted as before** (0202): in the page's text as `getTextContent` gives it, with its ligatures and
  the like normalized. The viewer's text layer keeps them unnormalized (so selecting copies what the PDF says), so
  a place is mapped through each piece of text, its characters normalized one by one. Marks kept before are where
  they were.
- **The marks and the caller's overlay are layers of each page**, under its text, put back each time the viewer
  draws the page's text again (it clears a page it lets go of, layers and all). A device's ink, drawn over a page
  that is let go, is let go with it and drawn again as the page comes back.
- **A PDF's links work.** One to a page of it brings the page into view; one outside it is opened as every link
  outside the app is (the system's browser, in the desktop app), never inside the app's window. Forms are not
  filled in: a PDF is shown, not edited (0198).
- **Zoom** sets the viewer's scale, the page at the top staying at the top; a pinch zooms as before.

## What changes for a person

- **Far pages are let go by the viewer's count, not by distance**: it keeps the pictures of the last ten or so pages
  drawn, and their text with them. A page come back to is drawn again, text and marks too, as it comes into view.
  What 0330 kept (text, marks and overlay of every page) the viewer does not; reading aloud, finding a place
  (`reveal`) and quoting wait for a page's text to be drawn, as they did for a page not yet seen.
- **Links in a PDF can be followed.** Before, they were text.
- **A tagged PDF's text keeps its tags**: the viewer groups its text as the PDF marks it (`span.markedContent`, laid
  out as nothing of its own), and hides what the PDF calls an artifact (a running head, a page number) from a screen
  reader. A place is counted in the text alone, as before.

## Left

- **Find in a PDF** (pdf.js's `PDFFindController`, with a bar of the view's): built next, [0359](0359-found-in-a-pdf.md). *Done in [0359](0359-found-in-a-pdf.md).*
- **The outline** (a PDF's bookmarks) and **thumbnails**: pdf.js has both; not asked for.
  *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md): the outline, as its contents. Decided against: thumbnails.*
