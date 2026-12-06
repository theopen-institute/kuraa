# 0437 · A set's columns as a short list: a grip to drag, a column's settings behind it

> Asked by the owner (2026-12-06), showing Notion's properties panel: *"The document set columns config box is insanely
> messy. How can we clean it up? At minimum, the arrows have to go. We need to use grab-bars on the left side to drag
> them into order. That multitude of config fields also needs to be put into a menu of some sort."*

**Status: decided by the owner's request; built.**

## What was there

**Columns** ([0142](0142-document-sets.md), [0144](0144-a-sets-title-among-its-columns.md)) opened a box the width of the
list with every column's every setting on one wrapping line: its name and kind as fields, its default, its choices,
*Checked means finished*, *Under the title*, then ↑, ↓ and ×; below them the form to add one by name, the fields the
documents have, the history's columns, and *Show each document's text*.

## What it is now

- **A short list** (at most 24 rem wide): a row for each column, the title among them, each with a **grip** on its left,
  its kind's icon (Lucide's: the title's a heading, a checkbox's a ticked square, text's lines, a number's #, a date's
  calendar, a choice's a chevron in a circle, tags' tags, the history's a clock or a person) and its name; *Under the
  title* beside it, muted, where so; a › on hover.
- **Arranged by dragging** a row (by its grip, or anywhere on it) above or below another, with the page's drag
  ([0426](0426-every-component-sealed.md) H4) as the set's own rows are: a line where it would land, the row dragged
  faded meanwhile. **Alt+↑ / Alt+↓** on a focused row moves it, as on the set's rows. The arrows are gone.
- **A row clicked shows that column's settings** in the box, in its place, with **‹ Columns** back to the list: its
  name, kind, default, choices (a choice's), *Checked means finished* (a checkbox's), *Under the title*, and **Take
  away**. A history column's: what it is, and Take away. The title has none: it is arranged, never changed or taken
  away.
- **＋ Add a column** at the list's foot shows the ways to add one in its place: by name and kind, from the fields the
  documents have, from each document's history; with ‹ Columns back. A column added by name shows its settings
  next, for its default. A new set, with no columns yet, opens at adding.
- *Show each document's text* stays at the list's foot: it is the list's, not a column's.

## Not done

- **Columns hidden but kept**, Notion's switches: a set's column is shown or taken away. A column kept for its
  settings (under the title, or marking a document finished) but out of the list would be a new property of the
  set's file; asked separately if wanted.

## How

`SetColumns.vue` alone, given the page's drag (`ctx.drag`) by `SetView`; `lucide` a dependency of the sets package
for its few icons (tree-shaken, as feature-ui's own). The set's file and every contract are unchanged.
