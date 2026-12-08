# 0509 · Coding PDFs

> Asked by the owner (2026-12-08): *"what would it take to let the coding component do full-featured coding on pdfs
> as well?"*, then, of what that would take: *"yes, draft this up"*.

**Status: drafted; step 1 built (the host's half), step 2 not yet.** It adds to [0202](0202-highlights-and-comments-on-pdfs.md) (highlights and comments on
PDFs) a third type, coding, on the annotations base of [0299](0299-comments-and-coding-on-one-base.md). It answers
0202's *a box on a page … left for later* in its step 3, for every type at once.

## Where it stands

A PDF's passages are highlighted and commented on (0202), and those annotations are the base's: each person's file
beside the PDF (`paper.pdf.annotations/@<identity ID>.jsonld`), a passage named by its page, its quote and its place
in the PDF's text, written through the base's `shown` route. Coding is a type on the same base (0299), but it only
contributes to a document's editor (`KindEditor`); it has no `shown`, and its host half claims nothing on a file shown
as it is. So a PDF cannot be coded, though everything the codings would be kept in is already there.

Some of coding already reaches a PDF, because it reads every companion file whatever it is beside: the counts in
the Codes panel, and `code:` in a search (0218). Retrieve lists a PDF's codings too, but cannot say where each is: it
looks for the quote in the PDF's bytes read as text (as Recent comments does), where it is never found.

## What is decided

### The same codings, in the same files

A coding on a PDF is the annotation a coding on a document is (`motivation: classifying`, its code in the body), in
the same person's file, merged by id as every annotation is. Its target is 0202's: the PDF named, a FragmentSelector
(`page=3`), the quote and its place in the PDF's text; or the PDF named alone, for the PDF coded as a whole, as a
document is. Nothing new is kept, and nowhere new: a tool that reads W3C annotations reads them, and a coding made on
a PDF before the PDF was corrected is found again by its quote, as a comment is.

### On the page: coding's own `shown`

Coding contributes `shown` to `annotations.kinds`, as comments does (`coding/src/client/shown.ts`), drawing over the
PDF through its view's places (`FilePlaces`), and writing through the base's `shown` route.

- **Coding a passage.** **Code** in the bar above a selection in the PDF, beside Highlight and Comment, and ⌥⌘U with
  the focus in the PDF, open the code box (`codebox.ts`, the same one, placed by the selection's rectangle): a code
  found by name, or a new one made of what is typed, as in a document. `#` is not offered: nothing is typed in a PDF.
- **Codings shown.** Each coded passage marked over the page in its code's colour, as a coding is shown in a
  document while it is pointed at; where codes overlap, each is drawn, the later over the earlier. A coded passage
  clicked opens the menu a coding's tag in the margin opens in a document, one line for each code there: its code
  and who coded it, **Remove** where it is yours, **Everything coded “…”** (Retrieve). The marks are their own layer
  (`coding`), so turning coding off takes them away and leaves the comments' layer as it is.
- **Whose are shown** is the base's choice (everyone's, or yours), as in a document.
- **The PDF coded as a whole.** A document's codes as a whole are chips in the band under its title; a PDF has no
  band. Its view's bar takes a contribution's chips (a line of them, with **Code the PDF…** at its end), so that the
  codes on the PDF are seen as it opens. *To settle when built:* whether the format contract gains a place in the
  bar for any feature (`FilePlaces.bar`, a format contract minor), or coding draws them in the layer over the file.
- **Its panels beside a PDF.** The Codes panel and Retrieve say they are shown beside a file shown as it is
  (`FeaturePanel.shown`, 0214), so they stay open as a PDF is shown, and Codes' counts take the PDF's codings in as
  they already do.

The format contract's `PassageMark.kind` gains `'coding'` (a mark of its code's colour, no underline, something to
open), a minor version of the format contract; a view that does not know it draws it as a highlight.

### On the host: codings taken, and found

- **The `shown` route takes codings.** Coding's host half contributes `takes` to `annotations.kinds`, as comments
  does: a `classifying` annotation on a passage of the file or on the file as a whole, its body naming a code; refused,
  in words, without a code. The route names the target as the file it is beside, which it does now only for an object:
  a target that is the file's name alone (the PDF coded as a whole) is named again as a name, not spread as an object.
- **Retrieve finds a PDF's passages.** Where the passage is in a file shown as it is, it is found in that file's text as
  search reads it (`ctx.shownText`, 0213), not in its bytes; so its row opens the PDF at the passage, as a match found by
  search opens there. The base gives its types one way to read a file's text for finding passages (`textForFinding`
  beside `annotationsOf`), used by Retrieve and by Recent comments alike, which has the same fault.

### What it does not change

The codebook, its file, its merge, and the Codes panel's editing (add, rename, define, colour, nest, merge, delete) are
coding's, unchanged. A code merged into another or deleted is shown on a PDF as it is in a document. Comments and
highlights on PDFs are as 0202 left them.

## Why this way

- **Coding's, not the PDF format's**, as 0202 said of comments: the format says where things are in the file, and a type
  of annotation says what is there. Coding draws through the places every shown file's view may name, so a later shown
  format that names places (an image's, an EPUB's) is coded with no change to coding.
- **One file of annotations beside each file**, whatever coded it: Retrieve, counts and search read one kind of file,
  and a PDF's codings and comments travel with it when it is moved or renamed.
- **Passages by their words first.** A coding names what was said, which is what a code is about; found by its quote, it
  survives a PDF corrected and replaced. Areas (below) are for what has no words.

## Build order

1. **Text passages, on the host**: coding's `takes`; the `shown` route naming a target that is a name; the base's
   `textForFinding`, Retrieve and Recent comments using it. *Built:* a test through a real host
   (`packages/host/test/annotations.test.ts`, *codes a PDF*): a passage of a two-page PDF and the PDF as a whole coded
   through the `shown` route, a coding of no code and one of an annotation refused, both counted, the passage retrieved
   at its quote in the PDF's text (its stale place passed over), and a comment on the PDF found there by Recent
   comments.
2. **Text passages, on the page**: `coding/src/client/shown.ts` (Code in the bar, ⌥⌘U, the code box, the marks and
   their menu, the PDF coded as a whole), `PassageMark.kind: 'coding'`, the panels beside a PDF. A browser spec: code a
   passage of a PDF, see it marked, find it in Retrieve, open it from there, remove it. The wiki’s Using Kuraa, where it says what is done in
   a PDF, says it is coded as a document is.
3. **Areas of a page, for every type** (later, its own record when started): an area drawn on a page (a figure, a table,
   a photograph, a page of a scan with no text) highlighted, commented on or coded. Named as W3C names one: the page and
   a rectangle on it (a FragmentSelector `page=3`, refined by a FragmentSelector of `xywh=` in the page's units). The
   view names areas as it names passages (`FilePlaces` gains an area selected by a rectangle drawn with ⌥ held, its marks
   drawn in the page's layer, 0426 H9); each type's `shown` offers its actions for an area as for a passage; Retrieve's row
   shows the area cut from the page in place of a quote. An area is found again only on the same page of the same
   file: a PDF replaced by a corrected one may leave it out of place, and it says so as a passage no longer found does.

## Not decided

- **Scans read as text** (OCR), so that their passages are selected and coded as words: an engine of its own, offered in the
  languages it reads; areas (step 3) code a scan meanwhile.
- **Exchange with other coding programs** (REFI-QDA's project format), for documents and PDFs alike: not asked for.
- **Coding in a PDF on a phone**: the bar above a selection is there on a phone; whether the code box fits beside it
  there is seen when built, as for comments.
