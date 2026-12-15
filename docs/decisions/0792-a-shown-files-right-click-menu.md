---
status: done
area: research
changes: [0202, 0215, 0511, 0693, 0791]
---
# 0792 · A shown file's right-click menu, and no bar over its selection

Does for a PDF, a book and an Office document what [0791](0791-the-texts-right-click-menu.md) did for a document's
text, settling what 0791 left for another record. Changes where [0202](0202-highlights-and-comments-on-pdfs.md)'s
Highlight and Comment, [0215](0215-quoting-a-pdf.md)'s Quote, [0511](0511-coding-pdfs.md)'s Code and
[0693](0693-books-and-office-documents-read-aloud.md)'s Read Aloud are offered.

> Asked by the owner (2026-12-15), after 0791: *"do the same for PDFs, books and Office documents"*.

**Status: built.**

## Where it stood

Text selected in a file shown as it is had a bar floating over it (`shown-selection-bar`) with what components offer
(Highlight, Comment, Quote, Code, Read Aloud), and a right-click gave the browser's or WebView's own menu (Copy, Look
Up), so the two came up together, as a document's had before 0791. An Office document, drawn by LibreOffice as tiles,
sent the right-click on to LibreOffice, which did nothing with it.

## What is decided

1. **No bar over a shown file's selection.** On a computer what components offer with it is in the file's right-click
   menu; on a touch screen in a bar at the file's foot (`shown-selection-foot`), as a document's are in the bar at its
   foot (0343, 0791), since a long press there is the system's and its own bar is over the passage.
2. **The file's right-click menu**, on a computer: the view's own items first, then what components offer for the
   passage selected, with their keys:
   - a PDF and a book: **Copy** (the system's own, `edit: 'copy'`, as 0791's), not there to choose with nothing
     selected;
   - an Office document: **Cut, Copy, Paste**, as its text is edited in place (Cut and Paste not where it is read only).
     Cut and Copy are the page's, as its keys are, since only LibreOffice knows the text selected; Paste is the
     system's own item, into the document's own input, which takes it as it takes ⌘V (the page's own menu reads the
     clipboard where the browser lets it).

   The view says when it is right-clicked (`FilePlaces.onMenu`), with its selection as the right-click leaves it, and
   what its own items are (`FilePlaces.menuItems`, `FileMenuItem`, kuraa.format 4.11). An Office document's selection is
   LibreOffice's and is known a moment later: its menu waits for the selection to settle and its place to be known
   before it opens, and the right-click is no longer sent to LibreOffice. Drawn as every menu of the page's
   (`ctx.window.menu`): the system's pop-up menu where the device offers it, the page's own elsewhere. ⇧ held gives the
   browser's own menu.
3. **A ＋ beside the page to comment** (Comments'): the speech bubble with ＋ in 0791's margin, here just outside the
   page's right edge, at the line where the passage begins (inside the edge where the pane has no room), while text is
   selected and comments can be kept on the file (not on an Office document being edited, whose comments are not
   opened). A click opens the comment's box, as Comment does. Taken away as the file scrolls, or the selection goes.
   The view names the page the passage is on (`FileSelection.page`, kuraa.format 4.11) so it is placed there.

4. **What an item opens stays open.** A menu closed by choosing gives the focus back where it was without scrolling to
   it, as a scroll closes what the item chosen opens (Code's box, over a PDF whose pages had the focus). And an Office
   document whose text LibreOffice did not give in time when it was opened (busy with the person's own view) asks for it
   again when a selection is placed in it, so its menu has what is done with the selection.

## Given up

- **Look Up, Translate and Services** on a PDF's or a book's text, which the WebView's menu had: as in 0791, ⇧-right-
  click still gives it.
- **Spelling** in an Office document's right-click menu: its text is LibreOffice's, whose spell checker the page does not
  ask.

## Tested

`pdf-annotations.spec.ts`: Highlight from the menu, its Copy there; Comment by the ＋ beside the page.
`pdf-reading.spec.ts`, `pdf.spec.ts`, `pdf-quote.spec.ts`, `pdf-coding.spec.ts`: Comment, Highlight, Quote and Code from
the menu. `epub-annotations.spec.ts`: a book's Highlight from the menu in its chapter. `read-aloud.spec.ts`: Read Aloud
from the menu of a PDF, a book and a Word document (its selection settled before the menu opens).
