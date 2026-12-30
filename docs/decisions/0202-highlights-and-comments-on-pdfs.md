---
status: done
area: research
---
# 0202 · Highlights and comments on PDFs

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0794](0794-a-shown-files-right-click-menu.md) and [1110](1110-ten-more-open-questions-answered-again.md).
<!-- /made -->

**Status: built.** A passage of a PDF in the workspace is highlighted or commented on as a document's is. Select
text in it and a bar above the selection offers **Highlight** and **Comment**. Each is kept in your own file beside
the PDF (`sources/smith-2020.pdf.annotations/@<identity ID>.jsonld`), as a W3C Web Annotation, and drawn over the
page in its maker's colour, everyone's. A comment's mark opens its thread, as an inline comment's (0133): replies,
and your own edited or removed. A highlight's mark says who made it, and offers **Remove** where it is yours. This
answers *Annotations on a PDF* in [0198](0198-pdfs-a-format-shown-as-it-is.md)'s *Not decided*.

The owner, of the next steps after 0198: *"do 1 and 2 now"*, the second being *comments and highlights on PDFs*.

## What is decided

### The same annotations, the same files

Nothing new is kept, and nowhere new. A PDF's annotations are the annotations feature's (0082), in the same
per-person companion files as a document's, merged by id as they are, carried with the PDF when it is renamed or
moved, and kept in its space. They are its kinds: `highlighting` (as a device's kept marks already are, 0181),
`commenting` and `replying`. Any tool that reads W3C annotations reads them.

**A passage is named as a W3C annotation names one in a PDF**: by its page, its quote and its place.

```json
"target": {
  "source": "../smith-2020.pdf",
  "selector": [
    { "type": "FragmentSelector", "conformsTo": "http://tools.ietf.org/rfc/rfc3778", "value": "page=3" },
    { "type": "TextQuoteSelector", "exact": "tidal flats", "prefix": "…on the ", "suffix": " in winter…" },
    { "type": "TextPositionSelector", "start": 5120, "end": 5131 }
  ]
}
```

The quote and the position are those of the PDF's **text**: its pages' text items, as pdf.js reads them, one after
another, a line ended where pdf.js says one ends, a blank line between pages (`@kuraa/feature-ui`'s `pdfTextOf`).
The quote is the truth, as in a document (0082): a passage is found again by `findPassage`, at its place if the
quote is there, else where its quote and what is around it agree most. The page says where to look in words people
and other tools read (RFC 3778's `page=`).

### Who does what

A PDF has no room, so nothing is live in the way a document's annotations are. What is shown is read from
everyone's files; what you do is written to yours.

- **The PDF's view module names places** (`@kuraa/editor-kit`'s `FilePlaces`, offered by the view through
  `FormatViewContext.offer`): the file's text, a page's fragment for a place, the passage selected (offsets in the
  text, and where it is on the screen), marks drawn over the file by layer, a mark clicked, a place brought into
  view. The shared viewer (`PdfView.vue`, with `places`) draws marks under pdf.js's text layer, so the text is still
  selected over them, each line of a passage a box in its maker's colour (a comment's underlined too). Without
  `places`, as the Library and Devices use it, it does none of this.
- **The core gives features the file** (`ClientFeature.shown`, `FeatureShownContext`: its path, type, places, its
  companions, and a layer over it to draw in). Each feature in use with `shown` is started on it once its view names
  its places, again as the features in use change, and stopped when it is closed; each guarded, as editors' are
  (0189). The feature contract is **2.1** (`FEATURE_API_MINOR`), its additions marked `@since 2.1` (0196).
- **The annotations feature does the rest** (`shown.ts`): the bar, the cards (the inline comments' thread and the
  comment box, as in a document), its marks, and each change, through its host half's new route, `POST shown`, which
  puts or removes one annotation in your own file beside the file and commits it. It refuses a file that is not there,
  a document (whose annotations are kept as it is edited), and anything but a highlight or comment on a passage or a
  reply to an annotation.
- **The core's one change on the host**: a person's own file may be written beside any file that is there, as every
  device's gate already allowed. The feature's write had read the file beside as text to see that it was there, and
  a PDF is not text.

## Why this way

- **The annotations feature's, not the PDF format's.** Comments are people's, kept by the annotations feature for
  every kind of file; a format draws a file. So the format says where things are, and the feature says what is
  there, as a document's type gives features a source map (`DocumentType.sourceMap`) and they do the rest.
- **Offsets in the text, not boxes on a page.** A passage named by its words is found again when a PDF is replaced
  by a corrected one, is read by other tools, and is what a comment is about. A box on a page names nothing in a PDF
  that has no text (a scan): those are left for later.
- **Through a route, one change at a time.** Without a room, there is no shared state to change; the host writes
  your file in turn, as it writes the codebook.

## Not decided

- ~~**Others' annotations as they are made.**~~ They come by git, and are read again when the file list is told
  the workspace's files changed (`onFilesChange`), which the change feed ([0204](0204-a-change-feed-for-every-page.md))
  now does whatever the page shows.
- ~~**A PDF's comments in the Comments panel**~~: listed there beside it, each opened at its passage
  ([0214](0214-reading-pdfs.md)).
- **Comments' Markdown**: shown as typed, as the inline thread shows it. *Done in [1110](1110-ten-more-open-questions-answered-again.md)*: bold, italics, code and links.
- **PDFs with no text** (scans): nothing to select. Boxes on a page (a W3C `SvgSelector` or `FragmentSelector` with
  `viewrect=`) would name places there.
- **Coding a PDF's passages** (`classifying`), which the route refuses for now. *Done in [0511](0511-coding-pdfs.md).*
