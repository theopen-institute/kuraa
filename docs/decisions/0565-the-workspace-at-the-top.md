---
status: done
area: interface
changes: [0156, 0190, 0514, 0564]
---
# 0565 · The workspace at the top, the sidebar's tools in its bar

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0568](0568-one-line-one-menu-one-button.md), [0706](0706-the-sidebars-button-beside-the-windows.md) and [1121](1121-nothing-moves-as-it-opens.md).
<!-- /made -->

Revises [0564](0564-the-row-only-with-tabs.md) and [0514](0514-the-windows-row.md); changes
[0156](0156-the-sidebars-header.md)'s header and [0190](0190-the-sidebar-without-its-strip.md)'s foot.

> Asked by the owner (2026-12-09), shown the desktop app's sidebar under 0564, with an empty line beside the window's
> buttons: *"move the workspace selector to the top level, but move the status indicator one level down next to
> "Files". Also move the + and disclosure menu buttons down to be in the row with files too. Shift search to the left
> of plus. The close sidebar button should move to the bottom right of the sidebar. The user id, if needed appears in
> the top right of the document view, before or after the ... menu."*

**Status: built.**

## Where it stood

Under 0564, on a Mac, the row's part over the sidebar held the window's buttons, the update's sign and the button that
put the sidebar away, a line of its own. Below it was the sidebar's header: the workspace's light, its name, ＋ and ▾. In
a browser the header held all of those plus the sidebar's button. Whose window it was sat at the sidebar's foot.

## What is decided

### The sidebar runs to the window's top, everywhere

There is no row over the sidebar any more, on a Mac either. Its top line holds the workspace's name and its menu (the
places, the workspaces, yours), and nothing else, 44px tall, on the line of the page's top band. On a Mac, not full
screen, the line leaves room at its left for the window's buttons (76px: desktop.rs puts them 16px in, three of them 54px
wide). The window is dragged by what in that line is not a control. The core tells navigation how much room to leave
(`NavigationRegion.windowButtons()`, `shell.surfaces` 2.2, in place of 0564's `person`, never released).
`navigationButton()` now answers false: the sidebar draws its own button.

### The bar: the light, the view, then search, ＋ and ▾

The bar above the files (0190) holds, at its left, the workspace's light and the view's name (Files, or the menu of the
views, 0232). At its right it holds the workspace's panels' buttons, the magnifier (Search), then ＋ and its ▾, last.
Above one of yours (the Library, Devices), the light stays in *Into*'s place (0429), and ＋ and ▾ are at the right as
above. While searching, the bar holds ‹, the field, then ＋ and ▾.

### The sidebar put away from its foot

The button that puts the sidebar away is at the right of its foot. Put away, the button that brings it back is the
core's, at the window's lower left (0190's place). Their keys (⌘\\) are as before.

### What waits, and whose window

**Update ready** is at the window's lower right, before who else is here (0564), on every platform. The exception is a
window whose whole row is along its top: a Mac's window at a phone's width, or with no navigation.

Whose window this is, where several people are signed in on this computer (0479), is at the page's top right, after the
document's ⋯: their monogram in their colour, the name in its tooltip, pressed, Settings › You. It sits in the pane at
the panes' top right, or in the row after ⋯ while the row is drawn with tabs. It is not drawn where only one person is
signed in.

### The row

The row is drawn only while the only pane has several tabs. It is beside the sidebar, over the page alone, everywhere.
With the sidebar put away on a Mac, it leaves room at its left for the window's buttons. Without tabs and with the
sidebar put away on a Mac, the room for the window's buttons alone is over the page's top left (0564's short row). At a
phone's width with the window's buttons over the page, and on a Mac with no navigation, the row is along the window's
top as before.

## Tested

`navigation.spec.ts`: the bar's light before Files, the magnifier before ＋, ▾ last; the workspace's name on Back's line;
the sidebar's button at its foot's right; put away, the core's at the window's lower left. `sets.spec.ts`: a set's crumbs
after Back and Forward on their line. The Mac's window was looked at in the browser with the frame forced; whose window
too, with several people forced. The desktop app itself was not run.
