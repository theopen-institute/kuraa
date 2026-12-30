---
status: done
area: research
changes: [0216]
---
# 0999 · A book's comments in Word

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1118](1118-ten-more-open-questions-colours-columns-and-marks.md).
<!-- /made -->

> Builds what [0216](0216-comments-exported-to-word.md) left for later: a compiled book's documents' comments, each on its
> document's words. A book is a folder compiled into one ([0093](0093-order-and-compile-over-folders.md), Export a book).

**Status: built (2026-12-21).**

## What is decided

**Asked for in Export.** A book's Word render is the documents alone, as before, unless **With comments** is ticked in
Export (shown for Word only). It is asked each time, not kept for the folder like the book's other settings: a book
sent to a publisher should not carry its comments because they were wanted once for an editor.

**Whose.** Everyone's comments on the book's documents that this device holds, as the panel's *Everyone's* shows them
(0216 sends what the panel shows; a book has no panel). Each by whose own file it is in, by the name the workspace knows
them by, else the name written in it ([0136](0136-what-a-review-of-the-whole-application-found.md)). Highlights with nothing written are
left out, as for a document.

**Where each goes.** Each document's comments are found only in that document's part of the book: from where it begins
(the identifier compile gives it for links, [0182](0182-links-between-documents.md)) to where the next document begins.
So words that are in two documents carry each one's comments in its own. Replies are comments of their own on the same
words, as for a document. Ids run on through the book, so none is used twice.

**What is left out.** A comment whose words are not in its document's part is left out, and the render says how many:
its document was left out of the book, its words were cut by the compile (a title that is no heading), or they have
changed since. A single document's export puts such a comment at the start, saying its words were not found; in a book
that note would stand at a chapter's head for words the reader never sees. A comment on a whole document goes at the
start of that document's part, *On the document:*.

**What the render says.** *With 3 comments (1 on a whole document, at its start). 1 comment left out: its words are not in
the book.* Asked for, with none: *No comments to put in.*

**How.**

- **Compile** reads `comments` in its request and says so in what it gives the core (`CompiledFolder.comments`,
  `kuraa.compile-folder` 1.1), for a Word book only.
- **The core** asks the features in use for the documents' comments (`kuraa.document-comments` 1.0, a new core point,
  given the people's names), and gives each its document's identifier (`SentComment.within`) and the renderer the book's
  identifiers in order (`RenderRequest.parts`), `kuraa.run.renderers` 1.2. The core still knows no format's comments
  (0311).
- **Comments** gives them: its host half reads everyone's annotation files beside the documents asked for.
- **The renderers** (render-pandoc in pandoc's tree, engine-r in the Markdown) find each comment in its part, and say how
  many they left out (`RenderResult.comments.leftOut`).

## Later

- A book's comments by one person only (*Only yours*). Dates and resolved comments are still 0216's to do, for a book
  as for a document. *Done in [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) for yours, and [1112](1112-ten-more-open-questions-headings-books-and-merging.md) for dates and those resolved.*
