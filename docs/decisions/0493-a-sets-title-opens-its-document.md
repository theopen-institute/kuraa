---
status: done
area: interface
changes: [0142, 0372]
---
# 0493 · A set's title opens its document

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1108](1108-ten-open-questions-answered.md).
<!-- /made -->

> Revises [0372](0372-in-and-out-of-a-set-by-dragging.md) (a click on a set's title typed in it) and
> [0142](0142-document-sets.md) (↗ the way to open a row). Uses [0490](0490-peeks-over-the-page.md)'s *Open in*.

**Status: asked for by the owner (2026-12-08); built.** The owner: *"In document sets, make it so that clicking on the
title opens the document. Give document sets the ability to specify a default for where documents open (main window,
peek, etc.)"*

## What is decided

- **A click on a row's title opens its document**, where the set's *Open in* says (0490: as a page in place of the set,
  a side peek or a centre peek); ⌘-click a tab of its own and ⌥-click the pane beside, as everywhere (0192). The title
  is underlined while the pointer is over it, and its tooltip says *Open …*. ↗ at the row's end and the text under the
  title open it as before.
- **The title is still the row's grip** (0372): dragged, the row moves, in the list or out of the set. A drag fires no
  click, so nothing is opened by one.
- **The title is typed in from ✎**, shown at the title's right while the pointer is over it (always, where nothing
  hovers: a touch screen), its text selected to type over. Tab still reaches it from the keyboard, and ↑ from the new
  document's box still goes into the row above (0388). Enter keeps what is typed, Esc puts back what was there, as
  before. While it is typed in, a click in it is the field's.
- **The set's default for where documents open is 0490's *Open in***, already kept in its file as the list's `open`. It
  was at the tools row's far right, past the edge of a wide list and easily missed; it now sits after **Sort**, with the
  other tools.

## Why this way

- **Opening is what a title is clicked for**, as in a file tree, Notion's lists and most databases; renaming is rarer, so
  it takes the extra step. 0372's "nothing new drawn" holds where the pointer is not: ✎ is there only under it, as the
  × that clears a field is.
- **✎ rather than a double-click**: a first click would already have opened the document, replacing the set.

## Not yet

- ↗ is now a second way to do what the title does; it is kept for now, as the one mark on the row saying it opens.
  *Settled by the owner (2026-12-30): removed, in [1108](1108-ten-open-questions-answered.md).*
