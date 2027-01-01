---
status: done
area: interface
changes: [0527]
---
# 0764 · A shown file's bar where the formatting bar is

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0766](0766-fields-and-settings-for-every-file.md), [1106](1106-small-open-items-the-easy-ones.md), [1147](1147-ten-more-open-questions-tiff-components-and-looking.md) and [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

> Asked by the owner (2026-12-14), of a PDF open in its pane: *"PDF top bars are interfering with the standard display,
> and we lose the ... menu. Is this necessary? Is there a way to keep pdf-specific viewer functionality while
> harmonizing better with the markdown editor?"*; then *"Can we make it appear/behave more like the formatting bar? Same
> for the office topbar"*.

**Status: built.**

## What was wrong

A document is drawn under the pane's top band (0396's `.format-bar-place`), which begins clear of Back and Forward
(0564) and ends clear of the ⋯ menu; the editor puts its formatting bar there. A file shown as it is (0198: a PDF, an
image, a book, an office document) was drawn with no band: its view's own bar ran the pane's whole width, under Back,
Forward and the ⋯ or the window's monogram (0568), which covered its name and its last button. And it had no ⋯ menu:
the menu needed a document's type, so the monogram that stands in ⋯'s place opened nothing on a PDF.

## The decision

A shown file in its own tab has the frame a document has.

1. **Its bar in the pane's band.** The shell makes the band in the shown file's own element and gives it to the view:
   `FormatViewContext.top()` (**`shown.view` 1.3**). A view puts its bar there, as the editor puts its formatting bar,
   on the line of Back, Forward and ⋯, between them (`--format-bar-start`, `--format-bar-end`). The band is a row high
   even before a view fills it, or where one puts nothing there, so those buttons are never over the file. It fades
   with the rest while the page is alone (0120). A file shown inside a component's page (a library item's PDF) gets no
   band, and its view draws its bar over its own top as before, with its name.
2. **Drawn as the formatting bar is.** Each of Kuraa's four views (PDF, image, EPUB, office documents) draws its bar the
   way the formatting bar is drawn: Lucide's icons (as the formats' buttons are since prosemirror-kit 1.1), quiet until
   pointed at, the one that is on shaded (fitted to the width, Find open, bold where the cursor is), dividers between
   their groups, each named in its tooltip, centred on the surface, wrapping where the pane is narrow. What a bar says
   rather than does (a PDF's pages, an image's size, an office document's *Saved*) is a quiet note among the buttons.
   The file's name is not in it: its tab says it. A book's contents are a list drawn as the text's styles are.
3. **A ⋯ menu.** A shown file has the document's ⋯ menu (and the monogram opens it), with what applies to a file:
   **Open in…** (0527), the shortcuts, **Delete**. Not a document's Source, formatting bar or settings; the features'
   entries ask for a document and are not offered yet (below).
4. **Open in… moves there.** 0527 put it at the end of a shown file's bar; it is now in the ⋯ menu, as a document's
   is. The core no longer gives the view `openIn()`; the member stays in the kit for a view written against 1.2.

## Not decided

- Whether a shown file's bar fades while typing in it (an office document), as the formatting bar does where the person
  keeps it so (0525): that setting is the editor's own, which the shell does not read. *Decided against in [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md): its buttons are needed while typing.*
- The features' entries in a shown file's ⋯ menu (Read aloud's panel beside a PDF, 0254): `shell.menus` gives an entry
  a document's context; a file's would be an addition to that point.
  *Done in [1147](1147-ten-more-open-questions-tiff-components-and-looking.md), as an addition to `shown.places`.*
- The way back to a set or a folder (0167, 0574) over a shown file, as a document has it.
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*
