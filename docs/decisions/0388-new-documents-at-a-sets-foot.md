# 0388 · New documents stay at a set's foot

> Changes [0142](0142-document-sets.md) (a new document added at the foot, then shown in the list's order) and
> [0278](0278-a-sets-new-document-under-its-filters.md) (shown where it was added, by what the filters set): there, *shown*; here,
> also *kept where you typed it*.

**Status: built.** A user's request: *"When you're typing in a new document in a document set at the bottom in the
little text box and you click enter, it kind of disappears if it's sorted, and you have to look for it to find it."*

A document added by its title in a set's list went where the list's order put it: by the sort, anywhere in the list;
with no sort, by the folder's order, which takes new items at the top ([0306](0306-whats-new-in-an-arranged-folder-goes-at-the-top.md)). Nothing showed
which row it was, and the field it was typed in stayed below, so each new document had to be looked for.

## What changed

- **A document added here stays at the foot**, just above the field it was typed in, wherever the list's order would
  put it; a second one below the first, in the order they were added. Filters and *Hide finished* still apply to it
  (the filters set what it is given, 0278, so it is shown).
- **It is marked**: a faint tint and a dashed line above the first such row; its tooltip says it is kept there until
  the list is sorted, filtered or arranged again.
- **The field keeps the focus** after Enter, scrolled into view, for the next title. **↑ in the empty field** goes to
  the row just above it, its title, to fill that row in (Tab on along its fields).
- **They take their places** when the sort or the filters change, when a row is dragged or moved by Alt+↑/↓ (the order
  shown is then the folder's again), and when the set is left. Nothing is written for any of this: it is the list's
  own, for as long as it is open.

## Not done

- Moving the cursor into the new row in its sorted place: it ends typing several in a row, the field left behind.
- Scrolling to the new row and flashing it: in a long list it scrolls away from where you are typing.
