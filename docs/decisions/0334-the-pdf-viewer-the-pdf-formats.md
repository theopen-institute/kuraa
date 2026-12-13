---
status: done
area: formats
changes: [0196]
---
# 0334 · The PDF viewer the PDF format's

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md).
<!-- /made -->

> Follows the second review of the core (3 December 2026, kept outside the repository): its section 4's row on the PDF
> viewer in feature-ui, what components draw with. Changes [0196](0196-components-from-elsewhere.md) step 11's
> published feature-ui (it no longer has the PDF view) and step 6's shared modules (the view shared under its new name).

**Status: built.** The owner: *"move the pdf viewer into format-pdf"*.

## Why

feature-ui is what every component draws with: file icons and form fields, a few kilobytes of Vue. It also held the PDF
viewer (`PdfView.vue`), with pdf.js behind it, the PDF's text as places are counted in it (`pdfText.ts`, 0202) and as it
is read aloud (`pdfSpeech.ts`, 0254). None of that is drawing in general: it is how a PDF is shown, which is the PDF
format's (0198). So format-pdf took its text from feature-ui, the published kit carried pdf.js for one view, and
whatever reads a PDF's text in the host (search, 0202) went through the kit components draw with.

## What is built

- **The viewer, its text and its speech in format-pdf**: `src/view/PdfView.vue` and `src/view/pdfSpeech.ts` (the
  browser's), `src/pdfText.ts` (also the host's: its text for search), with their tests. The format's own view and its
  text read them from beside them; format-pdf no longer depends on feature-ui.
- **Shared with components as before, from the format**: `@kuraa/format-pdf/PdfView.vue`, an entry of format-pdf's,
  which the Library (a reference item's file, 0185) and Devices (a device's document, 0181, with its ink over the pages)
  import in place of `@kuraa/feature-ui/PdfView.vue`. The page shares it under that name (apps/web/shared-modules.ts),
  so one copy is loaded, and a component from elsewhere imports it by that name, as it did the old.
- **The app's build takes a shared module imported from within its own package as the shared one** (as the shared
  modules' own build did): the format's view imports `./PdfView.vue`, which else would put a second viewer, and a
  second pdf.js with its worker, into the app's own bundle.
- **feature-ui without it**: no `./PdfView.vue`, no PDF text or speech among its exports, no pdf.js among its
  dependencies (and none left out of its published build).

## What a component from elsewhere sees

A component that drew a PDF with `@kuraa/feature-ui/PdfView.vue` imports `@kuraa/format-pdf/PdfView.vue`; the page
gives it the same view. format-pdf is not published, so it has no types for it from npm: its props are as they were
(`blob`, `title`, `places`, `marks`, `place`, `overlay`, `overlayActive`). feature-ui's next publication is without
the view, which, with no component published that uses it, breaks nothing anyone
has.

## Left

The Library and Devices still import a format's module, by name, where they might ask the core to show a file through
its shown type (a `mountShown` beside `mountTextEditor`): that would take Devices' drawing over a PDF's pages into the
format view contract, a larger change than the move, for no difference a person sees. If a second format's view is
wanted inside a feature, that is the time. *Done in [0417](0417-feature-5-shell-and-surfaces.md).*
