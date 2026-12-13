---
status: done
area: formats
changes: [0198]
---
# 0330 · A PDF's pictures let go out of view

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md).
<!-- /made -->

> Found by the second review of the core (3 December 2026, kept outside the repository), in its section 4's row on
> feature-ui's PDF viewer. Changes how [0198](0198-pdfs-a-format-shown-as-it-is.md)'s viewer (`PdfView.vue`, shared by the
> PDF format, the Library and the Devices feature) keeps its pages.

> Changed by [0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md): pdf.js's own viewer lays out the pages and lets go of
> far ones by its count (the last ten or so drawn), their text with them.

**Status: built.** The owner: *"merge and move to section 4"*.

## Why

The viewer draws each page as it comes near the view: a canvas the size of the page at the screen's pixels, its text
over it, then the marks and the caller's layer. It never let go of one. Read to the end, a PDF of 300 pages held 300
canvases; at a Retina screen's pixels, a page as wide as the view is over 10 MB of picture, so a long PDF grew past
what WebKit lets a page keep (it stops drawing canvases, or the tab is closed: worst in the desktop app and on iOS).

## What is built

- A page's **picture is let go** once the page is more than a few screens (3000 px) above or below the view: its
  canvas emptied (width and height 0, which is what frees it, on WebKit too), a picture still being drawn cancelled.
- It is **drawn again** as the page comes near (600 px), as it was first drawn, at the zoom and pixels of now.
- Its **text, marks and overlay stay**: what is selected there, found there (`reveal`), read aloud or drawn over it
  (a device's ink) does not depend on whether its picture is drawn. They are small beside the picture.
- Zoomed, the pages are laid out again as before, every picture and draw being cancelled.

The review's other half of the row, the viewer moving into format-pdf behind a `mountShown` for the features that
show PDFs, is a move of its own, left for later.
