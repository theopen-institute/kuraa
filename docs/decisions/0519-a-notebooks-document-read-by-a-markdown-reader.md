---
status: done
area: formats
changes: [0252]
---
# 0519 · A linked notebook's document read by a Markdown reader

> Found by a read-only review of the libraries Kuraa uses (2026-12-08), fix approved by the owner. Changes how
> [0252](0252-a-tablets-pages-written-from-kuraa.md) step 5 reads a linked notebook's document back, and what Devices
> says a notebook cannot hold; what is written to the notebook, and how, is as it was.

**Status: built.**

## What was

A notebook's document, changed in Kuraa, is read back as the notebook's pages of paragraphs (`readBody`,
`packages/devices/src/notebookText.ts`), when its typed text is sent to the tablet (0252 step 5) and when a folder
link makes a notebook of a document (0465). It was read line by line with regular expressions: a line's first
characters gave its style, and a list of expressions (`cannot`) looked in each line for what a notebook cannot hold
(emphasis, links, math, citations, HTML…). Each case found was one more expression; a line wrapped, an indented line,
a rule under a paragraph or a list within a list was read as no Markdown reader reads it, so as the editor did not.

## What changes

The body is read by **`mdast-util-from-markdown`** 2.x (unified's), with GFM's tables, struck words (`~~`; one `~`
is Pandoc's lowered, so not that), task lists and footnotes: the reader the editor's Pandoc Markdown builds on
(format-pandoc's `parse.ts`), as a dependency of Devices' own, so that Devices does not depend on format-pandoc and its
host half carries its own copy. Its tree gives the notebook's paragraphs:

- **Pages** are split at a rule `---` at the top level between blank lines, as bringing a notebook in writes them;
  any other rule (`***`, one in a list, one without a blank line after it) is *a page added or a rule*.
- **Styles** from the nodes: a first-level heading; a paragraph that is all one bold run; a list's items (a task's
  checked or not, an ordered list's numbered), those within an item bullets within; else plain. Escapes and line
  breaks are the reader's; a paragraph's wrapped lines are one paragraph.
- **What a notebook cannot hold** from the nodes: emphasis, bold or code within a line, struck words, links (by
  reference too), footnotes and their definitions, HTML, tables, quotations, code, headings below the first level,
  images not in the document's own folder. What Pandoc reads as marks and CommonMark as words (math by Pandoc's own
  rule, citations, `~lowered~` and `^raised^`, `[words]{.class}`, a note `^[…]`, a reference to a link not defined,
  a character by its name) is looked for in the words as written, their escapes left out, as before.
- The **reasons said** are the same words as before.

Two things bringing a notebook in writes, which a Markdown reader reads otherwise, are read as it means them, so that
0252 step 5 still reads back what it wrote: a bullet within on its own (`    - words` after a paragraph or first on a
page, which is indented code to the reader), read as bullets within; and a bold paragraph whose words begin or end
with a space (`** words**`, no bold to the reader), read as bold.

## Why not the document type's own `parse`

Walking the type's ProseMirror document (as Sets' `reading.ts` does for a document's start) reads it exactly as the
editor does, whatever the format. But a notebook's paragraphs need what the type's `semantics` (0428 §3) does not say:
a list's kind and depth, a task and whether it is checked, a rule, a paragraph bold as a whole. Reading them from the
schema's node and mark names would tie Devices to Pandoc Markdown's schema; adding them to `semantics` would be a new
minor of `kuraa.format` and a change to every format, for one reader. The document a notebook is linked to is
Markdown as bringing a notebook in writes it; a Markdown reader reads it as Markdown, with no format in between.

## What reads differently

Each of these is how the editor reads the document too:

- `Words` with `---` on the next line is a heading below the first level (a setext heading), not a rule.
- Text indented four spaces after a blank line is code, not words; a list item's wrapped line is the item's, not a
  paragraph of its own; a line under a bold one, without a blank line between, makes words bold within a line.
- `***` and `___` on their own are rules; a table without a pipe at its lines' start is a table; a `---` inside fenced
  code is code, not a page's end.
- Every escape CommonMark has is undone (before, those bringing a notebook in writes); spaces at a list item's or a
  heading's start are the reader's, as a plain paragraph's were.
