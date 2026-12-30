---
status: done
area: formats
---
# 0215 · Quoting a PDF

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0794](0794-a-shown-files-right-click-menu.md) and [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).
<!-- /made -->

**Status: built.** Select a passage in a PDF of the workspace, and the bar above it has **Quote**, beside Highlight
and Comment. The words go into the document you last wrote in, at its cursor, with their citation and page: a short
passage in quotation marks, `“tidal flats in winter” [@smith2020, p. 12]`, a long one a block quote of its own with
its citation at its end. Where that document has since closed (the PDF opened in its place), it opens beside the PDF,
the quotation where its cursor was.

The owner, given the design with two choices open (where a PDF's link to its reference is kept; inline or block):
*"go with your picks"*.

## What is decided

### Which reference a PDF is

In this order:

1. **As linked**: `.kuraa/sources.json`, the workspace's (read by anyone, synced, merged as any text), by path:
   `{ "sources/scan-0042.pdf": {"key":"okafor2021"} }`, or an item of a library by its address (`{"id": …}`), cited
   into the bibliography as it is quoted. One to a line, in order, so a diff reads as links added and removed. The
   Library's host half keeps it, and follows a PDF, or a folder with PDFs in it, as it is renamed or moved.
2. **As its name says**: a PDF named for a key the workspace's bibliography (`.kuraa/references.json`, 0195) has,
   `smith2020.pdf` for `smith2020`. Nothing to set up for a workspace that names its sources so.
3. **Asked, once**: the first Quote of any other PDF asks which reference it is: the bibliography's entries, narrowed
   as one types, and, from three letters, items of one's libraries. The answer is linked (1), for everyone, from then.

Not a field in the bibliography's entry: updating entries from Zotero (0177, step 2) writes them as Zotero has them,
and would take it away. Not beside the PDF, as comments are (0082): a link is the workspace's, not a person's.

### What is written

The words as the PDF's text has them (0202): its line ends, where its lines were laid out, made spaces; its paragraphs
kept. A passage of one paragraph and at most 40 words goes in the text where the cursor is, in quotation marks, its
citation after it, a space put either side where it touches words. Anything longer is a block quote, after the
paragraph the cursor is in (in its place where that paragraph is empty), its citation at the end of its last paragraph.
The citation is Pandoc's, its locator the page: the PDF's own page label where it has them (`p. xii`), else its page.

### Who does what

- **The Library feature** offers Quote, knows which reference a PDF is (its host half's routes `source`, `link`,
  `entries`), asks where it must, and hands the quotation to the core.
- **The core** puts it in the document last written in (`ReferenceService.quoteInDocument`, feature contract 2.7), as
  `citeInDocument` puts a citation there; where that document's editor has closed, it opens the document beside and
  waits for its editor (as the Library's Cite waits for one).
- **The document's format writes it** (`EditorReferences.onInsert`'s `quote`, format contract 1.2; the Pandoc and R
  Markdown editors' `quoteFromSource`), citing an item of a library into the bibliography first, as `insert` does.
- **The bar above a selection is the core's** now, every feature's actions in it (`ClientFeature.shown` may return a
  `FeatureShown` with `selectionActions`, 2.7, as an editor's `selectionActions` are a document's), rather than each
  feature drawing a bar of its own over another's. Annotations' Highlight and Comment moved into it.
- **The PDF's view says its page labels** (`FilePlaces.pageLabel`, format contract 1.2).

With no document to quote in (none written in since the page loaded), the quotation is copied as Markdown to paste,
where its key is known; else Quote says to open one.

## Not decided

- **Quoting from a PDF of the Library** (a Zotero item's, 0185), whose item is known: its page draws the PDF itself,
  not as a file shown as it is, so it has no bar yet. *Done in [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).*
- **Words broken across lines** (`salt-` `marsh`): joined with a space, as written, since a hyphen at a line's end may
  be the word's own. *Answered in the item itself, and built so (quote.ts).*
- **Choosing inline or block** each time: decided by length alone.
  *Answered in the item itself, and built so (quote.ts).*
