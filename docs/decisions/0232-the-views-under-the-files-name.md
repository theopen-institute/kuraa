---
status: done
area: interface
changes: [0190]
---
# 0232 · The sidebar's views under the files' name

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0276](0276-the-sidebars-views-as-peers.md), [0429](0429-yours-beside-the-workspaces.md), [0568](0568-one-line-one-menu-one-button.md) and [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

*Since [0429](0429-yours-beside-the-workspaces.md):* the bar's menu lists the workspace's views alone; the Library and Devices, the person's, are in the header's menu beside the workspaces.

**Status: built; ‹ gone from the other views, peers of the files, by [0276](0276-the-sidebars-views-as-peers.md).** The word *Files* in the quiet bar above the files is a menu: every view of the
sidebar, the files first, then the Library, Devices and what other components add, the one shown
checked. The views are no longer in the workspaces' menu, which has the workspaces alone. This revises
*The other views in the workspaces' menu* in [0190](0190-the-sidebar-without-its-strip.md).

The owner: *"Minor sidebar reorganization: Instead of putting devices and libraries in the workspace
picker, make the word "Files" a dropdown that includes devices and libraries. Components should be
able to register items to this list."*

## What is decided

**The view's name is a menu** (`@kuraa/sidebar`). In the bar, where the sidebar has a view besides
the files, the name of the view shown is a button: its name as before (small and muted at the files,
in the text's colour at another view), a small ▾ after it, as quiet as the bar's other buttons. It
opens a menu below it of every view, by its name, in the order the components give them (the files
first); the one shown has the ✓. Chosen, a view is shown, as 0190 has it. Its tooltip: *Show another
view*.

- **At the files**: *Files ▾* at the bar's left, the magnifier at its right. The bar is drawn when
  there is a search to offer or another view (0190 drew it only for the search).
- **At another view**: ‹ back to the files, then *Library ▾* (or the view's name). ‹ stays: it is
  the one click back, and its tooltip says the files' keys (⇧⌘E).
- **At Search**: unchanged, ‹ and the field. Search is not a view and not in the menu.
- **With only the files**, the name is words alone, as before.

**The workspaces' menu is the workspaces'.** The sidebar gives it no items of its own any more. On a
host of one folder alone, the workspace's name is a heading with no menu (0190 gave it a menu of the
views there); the views are in the bar's menu.

**Components add to the list by adding a view.** The list is the navigation views that are on
(`ClientFeature.views`, `LayoutContext.views()`), as the Library and Devices already are; a component
that adds a view (`NavigationView`) is listed, with no other registration.

**The layout asks the core for the menu** (`LayoutContext.menu(at, items)`, feature contract 2.15):
the layout's own items (`WorkspaceMenuItem`, a label, what it does, whether checked, a test id),
drawn under an element as the core's menus are, so the menu looks, moves to the keyboard and closes
as every other one does. `workspaceMenu(at, more?)` keeps its `more` for a layout that wants it.

## What is not decided here

Whether the menu should show each view's icon and keys. (Whether ‹ should go: it went, 0276.) *Decided against in
[1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).*
