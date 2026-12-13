---
status: withdrawn
area: editor
---
# 0356 · The gap cursor, weighed

> Follows [0355](0355-widths-by-unicodes-table.md): the second review of the core (3 December 2026), §5's row on
> "somewhere to type", made three times (a click below the document's end, the arrow out of a code block that ends
> or starts it, the line under a header with nothing below it), each by putting an empty paragraph into the shared
> document before anything is typed. The review: prosemirror-gapcursor, about 50 lines, *"check y-prosemirror's
> selection restore first"*.

**Status: weighed, not taken.** The owner: *"start working through the rest of this all"*.

## What was checked

- **Where a gap cursor can be.** prosemirror-gapcursor (1.4.1) allows one only beside a node that is closed: a leaf, an
  atom, an isolating node, or one whose spec asks for it (`createGapCursor`). A code block is a textblock, so the
  place after one at the document's end, the commonest case, has none unless the formats' schemas ask for it. That
  part could be done (`createGapCursor` on code blocks, without making them isolating, which would change Backspace
  at their edges).
- **y-prosemirror's restore.** On every change from another device, y-prosemirror (1.3.7) puts the selection back by
  its relative positions, and every selection that is not a node's or the whole document's comes back as a
  `TextSelection.between` its ends. A gap cursor after a code block would come back as a cursor at the end of the code
  block's text, and what is typed next would go into the code. Keeping it would take a further patch of y-prosemirror
  (patched already to keep a node's marks, [0075](0075-review-fixes.md), until its version 2), or glue of our own
  that puts the gap cursor back after each such change.

## Why not

The paragraph made now is empty and, left empty, writes nothing to the file; what it costs is an empty line other
devices see for as long as it is there. The gap cursor would save about 50 lines and that line, for a selection a
writer has not met elsewhere (a blinking bar between blocks), a schema change in every format with code blocks, and
glue against y-prosemirror. Look again with y-prosemirror 2.
