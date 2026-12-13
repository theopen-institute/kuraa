---
status: done
area: interface
---
# 0161 · Drag and drop by a library

> Follows [0093](0093-order-and-compile-over-folders.md) (arranging in the file tree),
> [0096](0096-corkboard-and-outline.md) (the corkboard and the outline),
> [0117](0117-motion.md) (rows glide), [0136](0136-what-a-review-of-the-whole-application-found.md)
> (the sidebar's header takes only this page's drags), [0142](0142-document-sets.md) (a set's list)
> and [0146](0146-components-own-extension-points.md) (a drop onto a document).

**Status: built.** Dragging rows and cards is now done with Atlassian's Pragmatic drag and drop
(`@atlaskit/pragmatic-drag-and-drop` 4.0.0, with its hitbox 3.0.0 and auto-scroll 3.2.1), not with
hand-written HTML5 drag events. The owner prefers established libraries to code of our own where a
library does the job. Each view still decides what a drop does and asks the host for it, as before
(`place`, `move`, a component's `drop`); nothing is changed in the page first.

## What changed

- **The file tree.** Where a row would land is the library's tree-item hitbox: the top quarter of a
  row is above it, the bottom quarter below it, the middle into it (a folder) or onto it (a document
  a component takes, 0146); an open folder's lower part is into it. A document no component takes
  is split in halves, above or below, as before. The middle zone is now half the row, not 40% of it.
- **Out of a folder by dragging left.** New, from the same hitbox: over the lower half of the last
  row in a folder, left of where its text starts, a row lands after that folder, in the folder
  above. Further left, after the folder above that, as long as each is the last in its own folder.
  The line shows at that level's indent.
- **The tree scrolls** when a row is dragged near its top or bottom edge (the auto-scroller).
- **The corkboard, the outline and a set's list** take the side a card or row is pointed at from the
  hitbox's closest edge. The card or row last pointed at keeps the drop while the pointer is between
  two (sticky), as long as it is on the board or list; off it, a drop does nothing, as before.
- **What is dragged stays in the page.** The library keeps a drag's data in memory, never in the
  drag's own data. A drag from another window of the app is not one of ours by construction, so the
  sidebar's header no longer watches every drag start to tell (0136). The tree's drags say what they
  are (`{ kind: 'kuraa-path', path }`), and the header takes those alone. A row dropped into the
  editor or another app no longer brings its path as text.

## What did not change

The look: the lines, the faded row, the folder marked as a place to drop. A closed folder held over
opens after 600 ms. Rows glide to their places after a drop (0117), measured as before. Alt+↑/↓
still moves a row or card from the keyboard. ProseMirror's own drags in the editor, files dropped
into it, and files dropped on Import's dialog stay as they were: they are drops from outside the
page, and the browser's events do them well enough.

## Tests

The tree's drags in `compile.spec.ts` point at the lower 85% of a row, not 75%, to be in its
lower quarter. A new test there drags a row out of a folder by its indent; `sets.spec.ts` now drags
a row of a set's list.
