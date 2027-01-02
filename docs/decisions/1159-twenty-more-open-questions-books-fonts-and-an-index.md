---
status: done
area: interface
changes: [0094, 0147, 0268, 0439, 0471, 0499, 0978, 1016]
---
# 1159 · Twenty more open questions: books by a day, in Kuraa's fonts, with an index, and published as one

> Twenty more of the questions the records had left to the owner, from the smaller areas first, each answered as it was
> recommended.

**Status: decided by the owner (2027-01-01): *"yes, do all twenty as you recommend"*: eight to build, eleven closed and
one left open. Built; folders published from a real server, and the fonts on an iPhone, untried.**

## What is decided

1. **The details of several documents are set at once**: their label, status and keywords, from the menu of documents
   chosen together; and **a book's target has a day to reach it by**, which says how many words a day that is
   ([0094](0094-word-counts-and-document-details.md)). *Built.*
2. **Comments follow the text a split takes** to a new document ([0147](0147-documents-in-documents.md)). *Built.*
3. **A document can have an index**: words marked for it, listed where it is written, with their pages in a PDF and
   links elsewhere ([0499](0499-references-contents-and-glossary-where-written.md)). *Built.*
4. **Kuraa's own fonts in PDFs** ([0471](0471-export-styles.md)). *Built.*
5. **A folder is published as one page**, its book ([0268](0268-pages-published-from-a-server.md)). Search engines stay shut out, and a link keeps
   the address Kuraa gives it. *Built.*
6. **A run one device made for another is shown as by who asked** ([0978](0978-whose-device-on-a-shelf.md)). *Built.*
7. **The colour and alignment menus have keys** ([0439](0439-text-colour-and-alignment-by-named-classes.md)). *Built.* No names by purpose, sizes or fonts for a
   passage: export styles say how a kind of passage looks.
8. **Two windows writing in one document are tested in the desktop app** ([1016](1016-the-ways-of-opening-one-list.md)), no longer by hand; signing out with such
   a window open is still to be tried. *Built.*
9. **The top level has no text of its own, and a set's folder text stays in its list** ([0147](0147-documents-in-documents.md)). *Decided
   against; nothing to build.*
10. **The states R's sessions keep are not saved to disk** ([0842](0842-a-sessions-state-named-and-kept.md)): after a restart, code runs again.
    *Decided against; nothing to build.*
11. **Kuraa does not guess which chunks a change leaves unaffected** ([0842](0842-a-sessions-state-named-and-kept.md)). *Decided against; nothing to build.*
12. **The rest of what books were to have** ([0093](0093-order-and-compile-over-folders.md)): a document is in several books by being included in
    each ([1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md)). R Markdown's code is not run as a book is compiled, and a book is not exported as Quarto's.
    *Decided; nothing to build.*
13. **No LaTeX without Podman** ([0107](0107-rendering-without-podman.md)): Typst makes the PDFs. *Decided against; nothing to build.*
14. **typst.ts 0.8.0** ([0113](0113-typst-sealed-in-webassembly.md)) is taken when it is released, as any dependency is. *Nothing to decide.*
15. **R Markdown is not published from a server** ([0268](0268-pages-published-from-a-server.md)), which runs no code. *Decided against; nothing to build.*
16. **No comments by visitors of a published page**, so none to review (16) or to copy into the workspace (17)
    ([0268](0268-pages-published-from-a-server.md)): who should comment is invited. *Decided against; nothing to build.*
18. **No export styles for R Markdown** (18), **nor for PDFs made with LaTeX** (19) ([0471](0471-export-styles.md)). *Decided
    against; nothing to build.*
20. **An owner turning publishing off, or keeping it to admins** ([0268](0268-pages-published-from-a-server.md)): waits for the next change of what
    devices must agree on, with links that end on a date ([1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md)). *Left open.*

## How

- **Several documents' details** are what they have in common. A keyword added is added to each, and one taken out is
  taken out of each; those only some have are left alone.
- **Words a day** is what is left of the target over the days there are, today among them.
- **Comments after a split**: each person's own device moves their own, as only it may write them. It finds the split in
  the history, by what the split's commit says, and keeps which comments it moved, so that text put back has them back.
  A comment whose passage was lost before the split stays where it was.
- **An index's term** is a span, `[harbour]{.index}`, listed by its words, or as `entry="Boats, old"` says. `::: index`
  is the list. In a PDF a page is said once however often the term is on it. Elsewhere each place is a link, numbered
  where there are several. A heading's or a caption's terms count once, not again in the contents or the list of figures.
- **The fonts** are their makers' own TrueType and OpenType files, as Typst reads no WOFF2: all of them one download of 16 MB,
  asked for the first time a PDF names one, as Typst itself is ([0135](0135-a-smaller-desktop-download.md)). A PDF is given only those it names.
  Where a device cannot download them, the PDF is made with another font and says so. Recursive is its makers' fixed
  cuts, upright and monospaced, as Typst sets no axis but weight.
- **A header's `monofont`** is the font for code in a PDF too; it was passed over before.
- **A published folder** is a publication like a document's, its path a folder's, so nothing in what devices agree on
  changed; a server of an earlier version says there is no such page. The server joins the documents as they were in the
  version published, by the folder's own Export settings. Files that only some in the workspace read are not in that
  version, so never in the book. A folder that makes no book is refused as it is published, saying why.
- **Who asked for a run** is the asking device's key, in the run's record, on the word of the device that ran it. Each
  device says whose device that is from its own records, and says the running device's person where it knows no such
  device.

## Later

- An index's subentries, *see* and *see also*, and ranges of pages. *Known limit.*
- Word's own index field, with pages: a Word file has links, as its pages are known only to Word. *Known limit.*
- A cover for a published book, and its parts as pages of their own. *Known limit.*
