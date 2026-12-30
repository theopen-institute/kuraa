---
status: done
area: research
changes: [0252]
---
# 0392 · Typing on a notebook's page in the Devices view

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1104](1104-small-open-items-the-host.md).
<!-- /made -->

A text tool beside the pen and the eraser: a reMarkable notebook's typed text typed on where it is on the page, in
the tablet's paragraph styles, written to the tablet as the linked notebook's text is
([0252](0252-a-tablets-pages-written-from-kuraa.md), step 5). Revises 0252's *A notebook's typed text: both ways,
through its link* (the link is no longer the only way to type in a notebook from Kuraa) and its *Where: the device's
own view* (which now edits text too, not ink and highlights alone).

**Status: built; not yet tried on the tablet.** The owner (2026-12-04): *"Add a text tool to the Devices view"*,
after asking whether new text could be made, and text already there edited, on a reMarkable page.

## Why

Until now a notebook's typed text could be changed from Kuraa only by linking the notebook into a workspace and typing
in the linked document. That puts the notebook in a workspace, which may not be wanted, and shows its text as a
document, not as the page. The Devices view already draws the page as the tablet does (0252, step 2) and writes
strokes and highlights to it; the writer of typed text by its characters' ids (step 5) was already there. A text tool
in the view needs no new kind of edit.

## What is decided

- **Where**: in a notebook's pages in the Devices view, where the person lets Kuraa write that device's pages (0252's
  switch). Not on a PDF's or an EPUB's pages: the tablet's typing there was never read, and 0252 left it out.
- **The tool**: *Text*, beside *Read*, *Pen* and *Eraser*. Held, each page's typed text is an editor in the text's
  place (its block's place and width, the tablet's sizes and line pitch, typedLayout.ts); a click on the page below the
  words puts the caret at their end. Its paragraph's style is a dropdown in the bar: plain, heading, bold, bullet, a
  bullet within one, numbered, checkbox, ticked (the styles a notebook holds). Enter makes a paragraph (a list's style
  goes on, a box unticked; a heading's or bold's is plain; Enter in an empty list item ends the list). Nothing else is
  let in: no formats within a paragraph (asked by keys, refused), a paste taken as its words, a line a paragraph. Undo
  is the text's own (⌘Z), not the bar's, which takes back ink.
- **Written as the linked text is**: the difference between the page's text as last read and what is typed, as
  characters inserted after their neighbours and deleted, by id (notebookText's `textEdit`), so every character the
  tablet wrote keeps its id and the handwriting hung from it stays. Written 1.2 s after typing stops (and when the tool
  is put down or the document closed), then the page read again, so the next edit is made by the ids the tablet's
  copy gave the words. Empty paragraphs, which the page shows, are paragraphs as any other here (a linked document
  does not show them, and lets them be).
- **Typed on the tablet meanwhile**: read back (after a write, or when the tablet syncs), where its text is not what
  was last sent from here, it is merged with what is typed here paragraph by paragraph (diff3; where both changed one
  paragraph, the tablet's), the editor shown the merge, the caret kept, and the rest sent. While words typed here wait
  or are on their way, the view does not read the notebook again, and a read begun before a write is not taken.
- **A page with no typed text yet** is given the text block the tablet makes: its id the sequence's start, at the
  tablet's place and width (−468, 234, 936 units: every notebook page read has it there), plain from its start,
  placed after the scene's tree as the tablet places it. The component made none before (0252 step 5 only edited text
  that was there).
- **A page whose text Kuraa cannot edit** (its characters read in an order the library does not agree with, scene.ts)
  says so above it while the tool is held, and is not typed on.

## Found on the way: two faults in the edit of a notebook's text

Both were in 0252 step 5's `textEdit`, and touched a linked notebook too:

- **A paragraph added after one whose end was typed on**: both inserts named the same character to follow, and the
  later goes first, so *Third* typed on to *Third and more* with *Fourth* added after it came out as *Third\nFourth
  and more*. Now what is added after a paragraph follows the last of the words typed at its end.
- **A paragraph taken away** went with the newline after it, which keeps the next paragraph's style, so the next took
  the style of the one taken away (a bullet after a removed plain paragraph became plain). Now it goes with the newline
  before it, which keeps its own style; the first, which has none before it, with the newline after it, its style (the
  text's start's) given to what is first now.

## Not decided

- **Typing on a PDF's pages** (the tablet's text boxes there): not read yet.
- **Where the tablet wraps**: the editor wraps in the font it draws in, as the page view does (0252 step 2): near the
  tablet, not the same. *Known limit.*
- **A character outside the Basic Multilingual Plane** (an emoji) before an edit's place: the tablet counts ids by
  UTF-16 unit, the edit's character diff by code point; as for a linked notebook, untried.
  *Done in [1104](1104-small-open-items-the-host.md).*
