---
status: done
area: interface
---
# 0595 · A search's match shown marked, in the middle of the page

Adds to how a result opens its file ([0042](0042-search.md), [0154](0154-search-by-words.md)), and to where the line
being written sits ([0558](0558-a-page-for-writing.md)).

**Status: decided; built.**

> The owner (2026-12-10): *"When clicking on lines in the search tool, Kuraa doesn't reliably locate the text being
> found. It should be highlighted and in the center of the screen as much as possible."*

## 1. In the middle of the page

A result clicked opened its file with the match selected and scrolled only as far as it took to be in sight: at the
page's top or foot edge, where it was easily missed, and moved off again by what the page drew as the document opened
(the formatting bar, the place the document was last left at, put back). Now the page is scrolled so that the match's
middle is at the middle of what the page shows, as near as the document's ends allow; a match taller than the page has
its start a little below the top. It is placed again one frame later, unless the person has moved the selection or the
text changed meanwhile, so what the page draws as it opens does not leave it at an edge. And a document opened again
(another file was open in between) no longer puts back the place it was left at *after* the match was shown: that place
was set a second time a moment after opening (for the formatting bar, 0396), which scrolled the match out of sight; it
is not set again where something was asked to be shown as the document opened. Later layout (a picture loaded
above it, the window resized) keeps it where it is on the screen, as it keeps the line being written (0558).

The same goes for every other way the core opens a document at a place: a link to a heading (which goes through the
same path), and a component's `openFile` at a range of the text.

## 2. Marked

The match is marked in the text in the colour of find's current match, flashed brighter as it is come to (not where the
system asks for reduced motion), as well as selected: a selection alone was faint, and gone once the focus went elsewhere.
The mark follows the text through every change, the person's or another's, and goes when the person clicks, types or
touches in the text, or when another match is shown. A match found only in the file's markup (not in the text as shown)
puts the cursor at the start of its block, with no mark, as before.

## Not decided

- A PDF's match ([0213](0213-search-finds-text-in-pdfs.md)) is shown by its viewer as before. *Known limit.*
