---
status: done
area: interface
changes: [0142]
---
# 0144 · A set's title among its columns, in one grid

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0437](0437-a-sets-columns-as-a-short-list.md), [0546](0546-a-set-that-does-not-fit-is-a-list.md) and [1106](1106-small-open-items-the-easy-ones.md).
<!-- /made -->

> Revises [0142](0142-document-sets.md) (document sets): the list's title was always first.

**Status: built.** The owner: *"It should also be possible to move columns (like checkboxes)
*before* the title. Also, they should layout in a grid format, with each column vertically
aligned."*

## What changed

**The title is arranged as a column is.** **Columns** lists the title among the set's columns, in
the list's order, with ↑ and ↓ as every column has (it has no name, kind or default to change, and
no ×: it is each document's own and always shown). A checkbox moved above it comes before the title
in every row; the heading, and a document's text below the title, follow. The title is still not a
property (0142): where it goes is the list's, said in its view by how many columns come before it:

```yaml
views:
  - type: list
    titleAt: 1    # after the first column (0, or unsaid: first, as before)
```

A number more than the set's columns puts the title last; one that is not a whole number above 0
is taken as 0. Taking away a column before the title keeps the title after the ones that stay
before it; a column added goes at the end, after the title, as before.

**One grid.** The list is one grid whose rows share its columns (CSS subgrid), not a grid for each
row: a column as wide as it needs to be is as wide in every row and in the headings, so each column
lines up from its heading down. (Each row its own grid, a checkbox column sized to its contents was
as wide as **Done** in the headings and as wide as a box in the rows, and every column after it
moved.) A heading's words start where its values' do. A document's text runs from the title's column
to the end of the row; a new document's title is typed in the title's column.

## Not yet

Columns arranged by dragging their headings in the list. *Done in [1106](1106-small-open-items-the-easy-ones.md).*
