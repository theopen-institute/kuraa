---
status: done
area: interface
changes: [0190, 0565]
---
# 0706 · The sidebar's button beside the window's

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0728](0728-the-sidebars-button-back-at-its-foot.md).
<!-- /made -->

Changes [0565](0565-the-workspace-at-the-top.md)'s sidebar put away from its foot, and [0190](0190-the-sidebar-without-its-strip.md)'s
button that brings it back at the window's lower left.

> Asked by the owner (2026-12-13), shown the desktop app's sidebar on a Mac: *"I'm thinking about moving the sidebar
> open/close widget to the top bar, next to the traffic light window controls. What do you recommend?"* Recommended:
> beside the window's buttons, in one place whether the sidebar is shown or put away, there on every platform. *"yes,
> write the record and build it"*

**Status: built.**

## Where it stood

Under 0565 the button that puts the sidebar away was at the right of its foot, alone there (⚙ having gone to the top
line, 0590), and the button that brings it back was the core's, at the window's lower left. Two corners for one switch,
and a foot kept for one button. 0514 had had it at the top, which the owner liked (*"I like having the sidebar close
widget at the top rather than the bottom"*), but on a row of its own over the sidebar; 0565 gave that line to the
workspace's name, and sent the button to the foot.

## What is decided

### At the top line's left, shown or put away

The button is the first thing on the sidebar's top line, before the workspace's name: on a Mac after the window's three
buttons, elsewhere (a browser, Windows, Linux, a Mac's full screen) at the line's left. It keeps the name's line, so
there is no row again over the sidebar, as 0514 had. Its icon, tooltip and keys are as before (*Hide the sidebar*, ⌘\\).

Put away, the button that brings it back is in the very same place: the window's top left, after the window's buttons
on a Mac. So the same place puts the sidebar away and brings it back, as 0190 meant its lower-left corner to, and on a
Mac the button is where the platform's own windows have it (Finder, Mail, Notes, Xcode: after the three buttons). It is
drawn by the core in the window's row (0564's short row, over the panes' top left, now on every platform, not on a Mac
alone; or, while the only pane has several tabs, the row beside navigation, before Back and Forward). What the page draws
at its top (Back and Forward, the formatting bar's start, a set's crumbs) moves clear of it, as it does for the window's
buttons (`--row-over`).

The exact place: the button's left edge 82px in on a Mac, its icon 88px in, where the workspace's name began (12px clear
of the window's buttons, 0568); elsewhere 6px in, its icon on the header's 12px line. Its middle 22px down, the line's.
The workspace's name moves right by the button and its gap, 34px; a long name is cut off that much sooner.

### No foot

With the button gone from it, the sidebar has no foot: the files run to its bottom.

### At a phone's width

Unchanged: the sidebar is a drawer, opened from the core's round button at the window's lower left (0294). Its own
button, which closes it, is on its top line now, where its foot's was.

## Consequences

- `SidebarLayout.vue`: the button (`sidebar-hide`) in the header before the workspace's switcher; no `sidebar-foot`.
- `windowRow.ts`: the short row wherever navigation is put away and the window has a row, its buttons' room only on a
  Mac; `rowProps.show`. `WindowRow.vue`: the button that shows navigation (`show-navigation`) after the buttons' room.
- `App.vue`: the core's lower-left button (`nav-show`) for the drawer alone.
- Specs: navigation.spec (the button at the top line's left, shown and put away in one place), sets.spec (the crumbs
  clear of it).
