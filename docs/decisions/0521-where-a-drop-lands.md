---
status: done
area: interface
---
# 0521 · Where a drop lands, marked

Adds to [0447](0447-images-dropped-beside-the-text.md) (a caret for files dragged beside or below the text) and
[0130](0130-images-sized-and-placed-and-columns.md)'s columns (a line beside a block where a drop makes columns).

**Status: found by a review of the editor's libraries (2026-12-08), approved by the owner; built.**

## What was there

Over the text, nothing of the app said where a drag would land. Within a line the engine's own caret did, for some
drags; between two blocks (a table and an image, two code blocks, a block or an image dragged) nothing did, and the
drop went to whichever side ProseMirror's `dropPoint` chose. Beside or below the text, `blankDrops.ts` drew a caret
(0447); beside a block, Pandoc's columns drew their line.

## What it is now

- **A marker where a drag over the text would land**: [prosemirror-dropcursor](https://github.com/ProseMirror/prosemirror-dropcursor)
  (Marijn Haverbeke's, MIT), the editor's (`dropMarker.ts`), beside the gap cursor among its generic plugins. Between
  two blocks a line across the column, halfway between them; within a line a caret. It follows `dropPoint`, so it shows
  where a dragged block will really go, not only where the pointer is.
- **In the theme's accent**, as 0447's caret (`.editor-drop-cursor`, its `color: false`; 2 px). Its placement and size
  are the library's.
- **One marker at a time.** It is the text's: shown while the pointer is over the text, gone as the drag leaves it,
  where 0447's caret takes over beside and below the text. A plugin that shows a place of its own for a drop takes the
  drag there (its `handleDOMEvents.dragover` returns true, after `preventDefault`), and the marker is not shown: Pandoc's
  columns do so where a drop makes columns. Told by the marker's plugin coming after every other.
- **Not in the lines layout** (source files, `type.lines`), which has no gap cursor either: a drop there lands in a
  line, which the engine's caret shows.

## Kept apart

The library is the text editor's own, bundled into it: only ProseMirror's model, state, transform and view are shared
between components (prosemirror-dropcursor names no `Selection` of its own, so no `jsonID` can clash, as
prosemirror-gapcursor's once did). It reaches into its view by two names its own listener calls (`dragover`,
`setCursor`) to leave a drag another plugin took; a new major of it is read again for those.
