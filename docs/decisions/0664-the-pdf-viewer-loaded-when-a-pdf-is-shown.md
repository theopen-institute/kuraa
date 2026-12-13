---
status: done
area: formats
---
# 0664 · The PDF viewer loaded when a PDF is shown

> Interprets [0428](0428-format-4-a-formats-meaning-the-editors-look.md) §5 (a format's look, its `styles`) for the PDF
> format's view, [0198](0198-pdfs-a-format-shown-as-it-is.md), [0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md).

**Status: asked for by the owner (2026-12-12), after a look at the web build's chunk sizes; built.**

## Where it stood

The standard formats' page halves are part of the app's first script (`formats/editor.ts`), and the PDF format's held
its whole view: pdf.js (433 kB), the view's components, and pdf.js's viewer stylesheet (165 kB, kept to
`.format-pdf-view`) as part of its `styles`. So every start of the app read pdf.js (about 15–20 ms on a Mac, more on a
phone), and the viewer's stylesheet was on the page from the first moment, in every style recalculation, though most
sessions show no PDF.

## What is decided

1. **The view is loaded the first time a PDF is shown.** The page half's `view` (`format-pdf/src/view/index.ts`)
   mounts by importing the view itself (`./mount.ts`: pdf.js, its viewer, `PdfFile.vue`) and showing the PDF once it
   has come; taken away before then, nothing is shown. Where it cannot be loaded, the view says so in its place.
2. **pdf.js's viewer stylesheet comes with the view**, not in the format's `styles`. It is put on the page with the
   first PDF shown, just before the format's own `styles` (`style[data-format="pdf"]`), where it stood when it was
   part of them, so the format's rules still win where both say. It is left there afterwards: it styles nothing outside
   a PDF's view, and showing another PDF does not read it again.
3. **The format's `styles` are its own rules** (`styles.css`). The viewer's stylesheet keeps its own check, every
   selector under the view's class (`pdf-viewer-css.test.ts`), as the seal's check asks of `styles`.

## Not done

- **any-ascii** (534 kB, filenames from titles in other scripts, 0158) stays in the first script: it is one function
  over string tables, which engines skim until it is called (about 2–4 ms to load on a Mac), and `slugify` and
  `pathForTitle` are synchronous in feature-kit, so loading it later would name a file differently before it came. *Decided against: loading it later would name a file differently before it came.*
- The EPUB and office views are smaller (about 60 kB and 26 kB) and EPUB's reader is already loaded when shown. *Decided against: they are small, and the EPUB reader already loads when shown.*
