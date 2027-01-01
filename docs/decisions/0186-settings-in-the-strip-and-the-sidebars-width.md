---
status: done
area: interface
changes: [0156, 0176]
---
# 0186 · Settings in the strip, and the sidebar's width

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0190](0190-the-sidebar-without-its-strip.md), [0304](0304-the-sidebars-settings-open-at-you.md), [0429](0429-yours-beside-the-workspaces.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md) and [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md).
<!-- /made -->

*Since [0429](0429-yours-beside-the-workspaces.md):* Settings is the last item of the sidebar's header menu, no longer at its foot.

**Status: built; ⚙ moved by [0190](0190-the-sidebar-without-its-strip.md)** to the sidebar's foot, at its right (the strip gone); the width as decided here. Settings moves from ＋'s menu to an icon of its own at the foot of the sidebar's
strip, and the sidebar is made wider or narrower by dragging its edge. It revises
[0156](0156-the-sidebars-header.md) (Settings at the foot of ＋'s menu, the header having no ⚙ of
its own) and [0176](0176-the-sidebars-strip-of-views.md) (the strip drawn only with more than one
view).

The owner: *"Add a "Settings" icon to the bottom of the sidebar icon rail. Then, remove it from the
"add" dialog. Make the sidebar's size adjustable."*

## What is decided

**⚙ at the foot of the strip** (`@kuraa/sidebar`): a gear, apart from the views at the strip's top,
at its bottom edge; clicked, Settings opens at the workspace (with none open, at yours), as
Settings in the workspaces' menu does. It is a button, not one of the strip's tabs: ↑ and ↓ go
between the views alone. As the strip now always has something in it, it is always drawn, with one
view alone too, and with no workspace open (⚙ alone). Put away (0180), ⚙ is there with the rest,
faint with them, and opens Settings without bringing the sidebar back.

**＋'s menu is for making** (0156): a new file of another kind, a folder, and what the views add.
Settings is no longer at its foot, and ▾'s tooltip no longer names it. Settings is still in the
workspaces' menu, by ⌘, (Ctrl+,), and, with no layout giving navigation, in the core's own menu.

**The layout asks the core for Settings**: `LayoutContext.settings()`, as it asks for the
workspaces' menu. `FEATURE_API_VERSION` stays as it is: the contract only grew.

**The sidebar's edge dragged** makes its column wider or narrower, between 180px and 640px (and
never so wide that less than 360px is left for the rest of the window). The column is the core's
(0168), so the edge is too (`NavDivider.vue`), for whatever layout is drawn in it: a 9px strip over
the column's border, its line lit in the accent while pointed at, dragged or in focus, as the
panes' dividers are (0178). It is a window splitter as ARIA has one: ← and → move it 16px, Home
and End to its least and most; a double click gives the column its first width again (280px;
236px in a narrow window). The width chosen is kept for you in this browser
(`kuraa:navigation-width`), for every workspace; none chosen, the first width as before. While the
sidebar is put away, and with the page alone (0120), there is no edge to drag.

## What is not decided here

Whether the width should be kept per workspace, or with your settings so it follows you to other
devices. *Settled by [1112](1112-ten-more-open-questions-headings-books-and-merging.md): on each device, for every workspace.*

Whether the strip should take other things that are the window's rather than a view's
(the panels' buttons in the header, say). *Decided against in [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md): few there keeps Settings easy to find.*
