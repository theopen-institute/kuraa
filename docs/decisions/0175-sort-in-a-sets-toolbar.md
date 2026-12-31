---
status: done
area: interface
---
# 0175 · Sort in a set's toolbar

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0535](0535-a-sets-toolbar-drops-down.md) and [1122](1122-a-sets-second-sort-and-its-one-row-from-the-first.md).
<!-- /made -->

> Interprets [0142](0142-document-sets.md) (document sets), whose sort was chosen only by a
> column's heading: it is now chosen in the toolbar too, beside Filter and Columns. The sort itself,
> and how the set's file keeps it, are as they were.

**Status: built.** The owner: *"In addition to filter and columns, I'd like the ability to sort
document sets by a field."*

## What is decided

**Sort, beside Filter and Columns.** A set's toolbar has a third button, **Sort**, that opens a
panel: *By* the folder's order, the title or any of the set's columns, and which way. The button
says the sort while there is one (*Sort · Due ▲*), as Filter says how many conditions it has. The
small *Sort: Due · Ascending ×* chip it replaces is gone; *Folder order* in the panel undoes a sort
as its × did.

**Which way, as the value reads.** The order is said for the kind of value sorted by: a date's
*Oldest first* / *Newest first*, a number's *Lowest first* / *Highest first*, a checkbox's
*Unchecked first* / *Checked first*, anything else (the title, text, a choice, tags) *A → Z* /
*Z → A*. In the file it is `ascending` or `descending`, as before. Another field chosen keeps the
way it went.

**The heading still sorts.** Clicking a column's heading sorts by it, then the other way, then the
folder's order again (0142); the panel and the headings show the same sort.

**A field, meaning a column.** What a set sorts by is one of its columns or the title, as with its
filters: a column gives the field its kind, and so its order. A sort on a field without a column
(a file written by hand) is kept and shown by its key. Sorting by a header field without showing it
would need a column that is hidden, which no set has yet. Documents without a value still come last
either way, and rows are dragged only while no sort is chosen (0161).

## Where it is

`packages/sets/src/SetSort.vue` (the panel), the toolbar in `SetView.vue`, the words in
`strings.ts`; `tests/e2e/sets.spec.ts` sorts from the panel.
