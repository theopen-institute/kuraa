---
status: done
area: interface
changes: [0142, 0175, 0437]
---
# 0535 · A set's toolbar drops down

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1028](1028-a-choice-looks-like-a-choice.md).
<!-- /made -->

> Asked by the owner (2026-12-08), of a set's toolbar (*Filter · Columns · Sort · Modified ▼ · Open in*): *"these
> menus should trigger dropdown menus, not panels (filters, columns, etc)"*.

**Status: built.** It changes how [0142](0142-document-sets.md)'s Filter, [0175](0175-sort-in-a-sets-toolbar.md)'s Sort and
[0437](0437-a-sets-columns-as-a-short-list.md)'s Columns are shown; what each does is as it was.

## Why

Each of the three opened a box in the page, between the toolbar and the list, pushing the list down. It stayed until
it was closed by its button or the × in its upper right. A box like that reads as part of the page. A toolbar's
buttons are expected to drop something down over the page instead, closed by a press anywhere else.

## What changes

- **Filter and Columns drop down from their buttons.** Each is the window's popover (`ctx.window.popover`, 0417 §3),
  under its button and over the list, which stays where it is. The shell closes it on Escape, on a press outside it,
  on its button pressed again, and when another opens. One is open at a time. On a phone it is the window's sheet at
  its foot, as every popover is. Their boxes hold what they held. They have no × now.
- **Sort is a menu** (`ctx.window.menu`): **Folder order**, then the title and each column, the one in use checked;
  then, while sorted, which way, as that kind of value reads (*Oldest first*, *Newest first*; *A → Z*, *Z → A*). A
  choice closes it. On the desktop it is the System's pop-up menu where the device offers one. The help Sort's box gave
  is now each item's tooltip. A column's heading still sorts by it.
- **A set just made** still opens its columns, now dropped down from Columns.
- **Saved as before.** A value typed in a filter is kept a moment after it is typed. A press outside closes the box
  and loses nothing.
