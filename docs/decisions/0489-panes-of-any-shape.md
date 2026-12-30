---
status: done
area: interface
changes: [0192]
---
# 0489 · Panes of any shape, with little to see

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1106](1106-small-open-items-the-easy-ones.md) and [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).
<!-- /made -->

**Status: built.** Revises [0192](0192-one-page-tabs-and-beside.md)'s *two side by side*, and with it its ⌘' that opened
or closed the pane beside; does its *not yet*, "more than two panes, or one over another, in the UI". Keeps
[0443](0443-one-pane-where-one-is-seen.md)'s one pane where one is seen, putting back the whole shape when there is
room again.

The owner: *"I'd like to add back more complexity to panes. Right now, as I understand it, the engine can complex pane
layouts, but the interface only allows columns. Without adding significant visual complexity, how can we bring back in
more complicated pane systems. It should be possible to [split] the main window horizontally or vertically, to split an
existing pane horizontally or vertically, and to arrange panes using grab toggles (next to the x) into snap zones."*
Given a proposal (nothing more drawn at rest; the rest by keys, menus, the command list and drags; a grip beside the
pane's ×), with ⌘' a split, a pane dropped on another's middle swapping with it, and a lone tab's strip hidden: *"do all
that. Keep interface clutter minimal. Menus and palette commands are valid."*

## What is decided

**Nothing new is drawn at rest.** One pane shows what it showed (no strip for one tab, no ×); several show their ×
as they are pointed at, as before, and now a **grip** (⠿) beside it. A pane with one tab has no strip among several
too, as 0192 already had it: the grip moves a pane, and the line along its top marks the one worked in.

**Splitting a pane.**

- **⌘'** (Ctrl+') splits the pane worked in to the right, showing what it shows again; **⇧⌘'** below it (as 0178 had
  it). The pane worked in stays the one worked in. With one pane, ⌘' opens the pane last closed (by its × or its
  menu) again, as it was, where its tabs are still there, as 0192's did; closing is the ×'s, the grip's menu's, a last
  tab's, and *Close this pane* by name.
- **Split right** and **Split down** on a tab's menu (what it shows, again, beside its pane) and on a pane's menu.
- The button at the right of the tabs, while there is one pane: split right, ⌥ for down.
- A tab or a file dragged near any of a pane's four sides: a new pane there, with it (0192 had left and right, with
  one pane only).

**Splitting the window.** A tab or file dragged within 28 pixels of an edge of the whole main area, while there are
several panes: a new pane along all of that edge. With one pane its sides are the area's edges. By name: **Split the
window right** and **Split the window down**, in Go to file's commands and the desktop app's View menu, while there are
several panes. A new pane along an edge where the top of the tree runs that way is one more in it, as much as each of
the others; else it takes half, the whole of the rest the other half.

**The grip.** Dragged, it moves the pane whole, its tabs, their ways back and its editor as they were (a pane is
drawn where the tree places it, so it is never drawn again; 0178): to a side of another pane, to an edge of the whole
area, or onto another's middle, where the two **swap places**. Pressed (or Enter, Space), its menu: Split right, Split
down; Move to the left, right, top or bottom of the window; Close this pane.

**Where something would land is shown once**: the room it would take there, as one tinted box over the main area (0178
showed the half of the pane a new one would take).

**No count of panes, but room.** 0192's `MAX_GROUPS` is gone. A split, a move or a drop zone is offered only where every
pane it changes keeps at least 300 by 180 pixels, or, for one already smaller (a divider dragged), no less than it had
(`MIN_PANE`, `fits`); a new pane is given the least at least. A command that would not fit does nothing; the menus and
the drop zones offer only what fits.

**Moving tabs.** A tab's menu's *Move to the other side* is **Move to the next pane**, in reading order, while there are
several. ⌥-click and Open beside open in the pane after the one worked in (else the one before), as 0192's did with two.

**Where one pane is seen at a time** (900 pixels or less, 0443) there is still one, and nothing is offered beside. With
room again, the panes come back in the shape they had, not as a pane beside: `join` keeps the tree, and `unjoin` makes
it again from the tabs still there (several joins, a pane made while narrow, undone the latest first).

**The tree** (`layout.ts`): `splitEdge`, `moveGroup`, `moveToEdge`, `swap` and `fits` are new; taking a pane out (and
every change made through it) now merges a split into one running the same way, so there are no more dividers than the
shape needs.

## Why this way

- **Keys, menus and the command list cost nothing to look at.** The owner asked for little to see: every way to make a
  shape is a key, a menu item or a command by name, or a drag that shows its zones only while dragging.
- **A grip beside the ×**, drawn only as the pane is pointed at and only where there are several: the one new thing
  to see, where the pane's own controls already are, and only once there is anything to arrange. Pressed, its menu
  is the way without a drag (a keyboard, a screen reader).
- **Swap on the middle**: dragging a pane is arranging; putting its tabs into the other (as VS Code does) would undo a
  pane by a drop that looks like a move.
- **Room, not a count**: what makes many panes useless is a pane too small to write in. A large screen takes more, a
  small one fewer, and the limit is the same rule everywhere.
- **⌘' a split, not a toggle**: with any number of panes, "the pane beside" no longer names one pane to close.

## Not yet

- Keys to move between panes (to the one left, right, above, below), and to move a pane by the keyboard alone, other
  than its menu's edges.
  *Done in [0993](0993-keys-for-the-tabs-and-the-panes.md) and [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).*
- A pane dragged onto a pane's tab strip (its tabs into that pane).
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*
