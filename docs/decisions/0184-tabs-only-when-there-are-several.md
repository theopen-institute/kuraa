---
status: done
area: interface
changes: [0178]
---
# 0184 · Tabs only when there are several

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0192](0192-one-page-tabs-and-beside.md).
<!-- /made -->

**Status: built** (tabs now opened by ⌘-click, a click opening in place: [0192](0192-one-page-tabs-and-beside.md)). A pane's tabs are drawn only while there is more than one tab to show. One pane
with one tab, as it is most of the time, is all of the main area, the page up to its top. It revises
[0178](0178-panes-and-tabs.md), which drew every pane's tabs along its top.

The owner: *"About tabs: only show them when there are multiple of them. If only one tab is open
(most of the time), use the full screen."*

## What is decided

- **No strip for a tab alone.** While the main area is one pane with one tab (or none: the blank
  page, 0097), its strip is not drawn. A second tab kept (a preview written in, a file opened to the
  side), or a second pane (⌘', Open to the side, a file dragged to a side), and every pane's strip is
  drawn, as 0178 has it; a pane with a single tab among several panes keeps its strip, as the place
  to drag it from and the mark of the active pane. Back to one tab in one pane, the strip goes again.
- **Counted in tabs, not panes**: two panes of one tab each are two tabs, so both strips are drawn.
- **Hidden, not taken down**: the strip stays in the page, unseen (`v-show`), so its drops, its
  place and its tabs' keys are as they were when it comes back.
- **What the strip gave, without it.** A preview is kept by writing in it (its tab is not there to
  double-click); a split by ⌘' and ⇧⌘', or Open to the side on a file's menu. The tab's ×, its
  menu and its drag wait until there is a second tab.

## Why this way

- **Most of the time one document is open**; a strip naming the document already shown, with its
  title under it, is a line of chrome for nothing, and the writing should have the room.
- **The whole main area's count**, not each pane's: as soon as there are panes, each needs its strip
  to show which is active and to be dragged by. A pane without a strip beside one with it would
  read as two different kinds of pane.

## Not yet

- Double-clicking a file in the file tree to keep its tab (as editors do), so a preview can be
  kept without writing in it while the strip is away. *Dropped: no preview tabs since [0192](0192-one-page-tabs-and-beside.md).*
