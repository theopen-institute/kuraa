# 0568 · One line, one menu, one button

Revises [0565](0565-the-workspace-at-the-top.md) and [0514](0514-the-windows-row.md)'s placing of a Mac's window
buttons; changes [0156](0156-the-sidebars-header.md)'s ▾ and [0232](0232-the-views-under-the-files-name.md)'s menu of the views.

> Asked by the owner (2026-12-09), shown the desktop app under 0565 in dark mode: *"1. The window controlls and the text
> look back because they're not aligned. Can this be improved somehow without jarring macos defaults? 2. Move the
> disclosure triangle in the sidebar over to the Files label, away from the Plus Sign. Also, make the Files label
> larger. 3. When a user badge is needed (multiple users), don't show both ... and the user monogram. Rather, keep just
> one. When there's only a single user active, show ...; when multiple are active, show the monogram. Both open the
> same menu."*

**Status: built.** The window buttons' new place is worked out from the owner's screenshot and tao's code, not yet
seen in the built app.

## Where it stood

On a Mac the window's three buttons were placed by `traffic_light_position(16, 15)`, meant to centre them on the 44px
top line. tao makes the title bar's box the buttons' height plus that y and AppKit centres the buttons in it, so their
middle came out about 15px down, while the workspace's name, the pane's ‹ › and the formatting bar have theirs at 22px.
Under the sidebar's top line ＋ had a ▾ beside it, its menu (a file of another kind, a folder, what the views add); the
view's name, 12px and quiet, was a menu of the views only where the workspace had several. Where several people were
signed in, the page's top right had ⋯ and, after it, the monogram of whose window it is, opening Settings › You.

## What is decided

### The window's buttons on the top line's middle

A Mac's buttons are centred on the line the rest of the top is centred on, 22px down: y 29, which makes the title
bar's box the row's 44px. This is how a Mac's own windows with a toolbar place them (Finder, Notes, Mail: the buttons
in the middle of the toolbar's height), so it is the platform's look, not a departure from it. The strip a page with no
row of its own is moved below (bridge.ts) is 44px for the same reason (28px before), so the buttons stay inside it.

Moving the text up to the buttons' old line instead was set aside: it would have left the sidebar's top line, the
pane's band and the formatting bar off the middle of their own height.

### The view's name is the menu; ＋ alone

▾ leaves ＋ and goes after the view's name (**Files ▾**). Its menu is the workspace's views first, where it has several
(the shown one checked), then, apart, what ＋'s menu held: a new file of another kind, a new folder, what the views
add, the top level's Import… and Export…. Where the person may not make a file (0508) it is the views alone, or no menu
where there is one view. ＋ stays at the bar's right, alone; right-clicked it still opens its menu.

The name is 14px and semibold in the text's colour (12px, medium and quiet before): the heading of what is below it,
under the workspace's name at 17px. *Into*'s word, above one of yours, goes to 13px with it.

The core's menu takes the views: `NavigationRegion.newMenu(at, first?)`, `first` items put before its own, apart
from them (`shell.surfaces` 2.3; a core before it shows its own alone). The sidebar requires 2.3.

### One button at the page's top right

With one person signed in, ⋯. With several, their monogram in its place, and it does what ⋯ does: the document's
menu, its tooltip saying whose window it is and what the menu is. Where no document is shown (a folder's view), the
monogram still says whose window it is and opens Settings › You, as before. In the window's row, while it has the tabs
(0564), the same: the monogram in ⋯'s place. The room 0565 made for a second button (`with-person`: ⋯, ×, the grip and
the formatting bar moved left) is gone.

## Consequences

- `desktop.rs`: `traffic_light_position(16, 29)`; `bridge.ts`'s strip 44px.
- `SidebarLayout.vue`: the view's name a menu wherever there are views to choose or something to make
  (`sidebar-views`); no `new-menu-more`. `page-kit`'s `shell.surfaces` 2.3.
- `PaneGroup.vue`, `WindowRow.vue`: ⋯ or the monogram (`window-person`), not both.
- Specs: navigation.spec (the name's menu before the magnifier, ＋ last, the name at least 14px), feature-hooks.spec
  (the views and what they add in one menu), sidebar.ts (a view's name with ＋'s menu and no views).
