---
status: done
area: interface
---
# 0514 · The window's row

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0564](0564-the-row-only-with-tabs.md), [0565](0565-the-workspace-at-the-top.md), [0568](0568-one-line-one-menu-one-button.md), [0949](0949-a-recovery-key-not-saved-waits-for-you.md), [1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md) and [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

> Asked by the owner (2026-12-08), of the desktop app on a Mac: *"the top bar is currently unattractive. Most apps are
> using that space for content, with just the three buttons in the corner."* Shown mockups of a row in place of the
> title bar, they chose one row shared by the whole window, then: *"don't put the search there. It's too cluttered"*,
> the workspace's name and the green ＋ back down in the sidebar (*"the New document button is too big and glaring, and
> the green status icon clashes with the three window controls"*), and *"I like having the sidebar close widget at the
> top rather than the bottom"*. Then: *"That looks good. Build that."*

**Status: built.** Revised by [0564](0564-the-row-only-with-tabs.md): the row's part over the page only while there are tabs, the people at the window's lower right and the sidebar's foot.

## Where it stood

On a Mac the window had its title bar, 28px saying the open document, the workspace and, where several people are
signed in, whose window it is (0479): each said again just below it, by the page. Below that the page began with the
sidebar's header (the workspace's name, its light and a green ＋) and, over the document, the pane's Back and Forward
floating at its top left and its tabs in a strip of their own (0178, 0192). The sidebar was put away from a button at
its foot, and brought back from the same corner (0168, 0190); whose window it was, a band of their colour (0479).

## What is decided

### One row along the window's top

The page draws a row along the window's top, 44px (a finger's 52px on a touch screen), above navigation and the panes
(`WindowRow.vue`). Its part over navigation's column has the column's colour and width; the rest, the page's.

- **Over navigation:** room for the window's buttons, where the window's title bar is over the page (below); then what
  waits for you, quiet, and only while something does; then, at the column's right, the button that puts navigation
  away (⌘\\). Put away, the same button brings it back, at the row's left, after the window's buttons.
- **Over the panes, while there is one:** its Back and Forward (always, greyed where there is nowhere to go, below) and
  its tabs (while there are several), as rounded tabs with no strip under them. With several panes, each keeps its own tabs and Back
  and Forward, as before: the row is the window's, not any pane's.
- **At the right:** who else has the open document open, by their monograms in their colours, overlapping a little;
  and, where several people are signed in on this computer (0479), whose window it is, their monogram and name, which
  opens Settings › You. That is in place of the band of their colour.

No search in the row: the sidebar has it, and the row would be crowded. Nor the workspace's name: it stays the
sidebar's heading, a level below the window.

### Back and Forward always there

Then, of Back and Forward coming and going with where there was to go: *"I don't like how the < > buttons appear or
disappear based on what's in the window. They should be constant, or else the tabs constantly shift around."* So in the
row they are always drawn, each greyed while there is nowhere to go that way, and both while a past version is shown,
and the tabs after them keep their place. A pane's own, with several panes, still float over its document only while
there is somewhere to go (0192): they have no tabs beside them to move.

### No split button after the tabs

And of the button after the last tab that split the pane right (0489): *"It seems to split the screen but adds a
currently unopened file? I don't think I want that."* With one pane it brought back the tabs of the pane last closed,
which looked like a file opened from nowhere. It is gone, from the row and from a pane's own strip: the pane is split
from a tab's menu (**Split right**, **Split down**), by ⌘' and ⇧⌘', by Open beside or ⌥-click, and by dragging a tab to
a side, as before.

### What waits for you

The space between the window's buttons and navigation's button is left empty, to drag the window by, but for one quiet
sign while something waits for you. For now, an update: **Update ready** once one is downloaded (0051), **Update
waiting** while one is held for your servers (0293). Its notice is shown as before; pressed, the sign shows it again,
with Restart now or Update anyway. Other things that wait (being offline, a change to confirm with your passkey) may
take the same place later.

### The sidebar quieter

The sidebar's ＋ is drawn as its other buttons are, grey until pointed at, in place of the green one; its ▾ beside it as
before. Where the row has navigation's button, the sidebar draws none at its foot: the core says so in its frame,
`NavigationRegion.navigationButton()` (`shell.surfaces` 2.1, optional: a core without it, or a surface that does not
ask, keeps the button at the foot).

### On a Mac, the row is the title bar

The desktop app's windows on a Mac have their title bar drawn over the page (Tauri's `TitleBarStyle::Overlay`, the
title kept for the Window menu and Mission Control but not drawn), the window's three buttons moved into the row,
16px in and centred in its height (`traffic_light_position`). The app tells the page so (`window.__kuraaFrame`, the
bridge's `frame: 'overlay'`, the shell's `frame`), and the page leaves room for the buttons, except in full screen,
where they are not drawn. What in the row is not a control drags the window, and a double click zooms it, as the title
bar did (Tauri's `data-tauri-drag-region`; the pages are given `start_dragging` and `internal_toggle_maximize`).

A page that draws no row (the app's own pages, a joined host's page of an older Kuraa, the client with its page alone,
0120) would be under the buttons with nothing to drag the window by. The bridge, the app's script in every page, gives
any such page a 28px strip at its top, the window dragged by it, the page moved below it; a page that draws its row
says so (`data-window-row` on its root element) and has none.

### Elsewhere

In a browser and in the desktop app on Windows and Linux the window's own title bar stays, the row below it: drawing the
window's buttons in the page would lose what the systems do with theirs (Windows 11's snap layouts, a Linux desktop's own
buttons and theme). Where the window is a phone's width (0294), the row is drawn only
where the window's buttons are over the page, with them and the people alone: navigation is a drawer there, with its
own button, and each pane keeps its tabs.

### Without the window's buttons, the row beside navigation

Then, seen in a browser: *"Above the workspace menu why is there a gap with blank space just for the open/close sidebar
button?"* Where the window's buttons are not in the row (a browser, Windows and Linux, a Mac's full screen), its part
over navigation held navigation's button alone (and, rarely, the update's sign), and pushed the workspace's name 44px
down for nothing. So there, navigation's column runs to the window's top, and the row is drawn at the top of the centre
column, over the panes alone (`WindowRow.vue`'s `beside`): navigation's button first, before Back and Forward; what waits
for you at the right, before the people. The side panel and the inspector run to the top too. Navigation put away, the
row is as wide as the window, its button still first. On a Mac's window, not full screen, the row stays whole, for the
window's buttons and to drag it by.

## Left for later

- The other things that wait for you, in the sign's place. *Settled by [1113](1113-notifications-kept-by-the-core-said-by-a-component.md): the notifications’ list.*
- The window's buttons drawn by the page on Windows and Linux, if they are wanted there too. *Decided against in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*
- The document's ⋯ menu stays the pane's, at its top right; it could be the row's while there is one pane.
  *Done in [0564](0564-the-row-only-with-tabs.md).*
