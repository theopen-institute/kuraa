---
status: done
area: research
---
# 0214 · Reading PDFs: where you were, and their comments in the panel

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).
<!-- /made -->

**Status: built.** Two things for reading a PDF in the workspace for long. It opens where you left it in its tab, at
its page and zoom, as a document opens where you left it (0192). And the Comments panel, beside a PDF, lists its
comments and highlights, each taking you to its passage with its thread open. Both follow
[0198](0198-pdfs-a-format-shown-as-it-is.md) and [0202](0202-highlights-and-comments-on-pdfs.md).

The owner, of what to do next: *"Yes, start that"*, after these were offered as the PDF's reading comforts.

## What is decided

### Where you were

A tab keeps where its document was left (0192), in this browser. A PDF's tab keeps it too: the page at the top of
the view, how far down it, and the zoom (`{ page, at, zoom }`, `zoom` null for the width). It is put back when the tab
is shown again (going back to it, or showing its tab again), when the page is loaded anew, and when the
PDF is drawn again because its file changed (0204). It is said a quarter of a second after scrolling stops, and as
the zoom changes. Changing the zoom keeps the same place on the same page, where it had jumped to wherever the old
scroll fell.

The contract: `FormatViewContext.place` (where the view said it was, JSON in its own shape) and `keep(place)`, both
optional, so a view that keeps nothing is as it was: added at the format contract's 1.2, not yet released. The core keeps a shown file's place with its tab, beside a document's (`TabPlace.shown`); each
tab of the same PDF has its own.

### The Comments panel beside a PDF

The Comments panel was a document's, closed while a PDF was shown. A panel about the document may now say it is
shown beside a file shown as it is too (`FeaturePanel.shown`, feature contract 2.7, not yet released either): then
it stays, its keys and command work, and its `path()` is the PDF's. The Comments panel says so.

Beside a PDF, it lists the PDF's comments, in the order of their passages, each with its passage, who made it, when,
how many replies it has and what it says; then its highlights. A passage clicked brings it into view and opens its
thread beside its mark, as clicking the mark does. One whose passage is no longer found is listed last, and cannot be
clicked. A PDF has no ⋯ menu, so a quiet button at its foot (💬, with how many comments it has) opens the panel; its
keys open it too.

For that, the view's places (`FilePlaces`) say where a mark is on the screen (`markRect`, optional), and `reveal`
says when it has brought a place into view (it may return a promise), both at 1.2.

## Not decided

- **Where you were in a PDF on another device.** As a document's place, it is kept in this browser only.
  *Decided against in [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md): a document's place is this device's too.*
- **A PDF's comments in Recent comments' order, and replying from the panel.** The panel lists; the thread, opened
  from it, is where to reply.
  *Done in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
