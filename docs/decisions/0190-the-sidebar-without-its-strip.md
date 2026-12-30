---
status: done
area: interface
changes: [0186]
replaces: [0176, 0180, 0187]
---
# 0190 · The sidebar without its strip

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0232](0232-the-views-under-the-files-name.md), [0276](0276-the-sidebars-views-as-peers.md), [0294](0294-the-page-at-a-phones-width.md), [0304](0304-the-sidebars-settings-open-at-you.md), [0429](0429-yours-beside-the-workspaces.md), [0565](0565-the-workspace-at-the-top.md) and [0706](0706-the-sidebars-button-beside-the-windows.md).
<!-- /made -->

*Since [0304](0304-the-sidebars-settings-open-at-you.md):* ⚙ opens Settings at You, whether a workspace is open or not.

*Since [0429](0429-yours-beside-the-workspaces.md):* the Library and Devices are the person's places, in the header's menu below the workspaces and checked there when shown, the header naming them; Settings is at that menu's foot, no longer at the sidebar's.

**Status: built; the other views moved from the workspaces' menu to a menu under the files' name in the bar by [0232](0232-the-views-under-the-files-name.md).** The strip of icons down the sidebar's left is gone. The files fill the sidebar
below its header, with a quiet bar above them: their name, and a magnifier for Search. The other views
(the Library, Devices) are in the workspaces' menu, below the workspaces. The sidebar's foot has the
button that puts it away, at its left, and ⚙, Settings, at its right. Put away, the sidebar is gone
altogether, and a quiet button at the window's lower left brings it back. This revises
[0176](0176-the-sidebars-strip-of-views.md) (the strip), [0180](0180-the-sidebar-put-away-to-its-strip.md)
(the strip left when the sidebar is put away), [0186](0186-settings-in-the-strip-and-the-sidebars-width.md)
(⚙ at the strip's foot) and [0187](0187-the-workspaces-tile.md) (the workspace's tile above the strip).

The owner: *"I changed my mind about the sidebar rail. I don't want it. It takes up too much space,
and it's cluttered. Move the settings icon to the bottom right of the sidebar's main panel, and put an
"open/close sidebar" widget on the bottom left. When the sidebar is closed, this widget stays in the
bottom left to reopen. Same hotkey as before. Move zotero and remarkable to the workspace picker
dropdown, separated from actual [workspaces]. When these are open, it should remain clear which
workspace is currently open too. Search can be opened via a widget in the top right of the
workspace's main file list. We can have some very light navigation there, but keep it subtle."*

## What is decided

**No strip** (`@kuraa/sidebar`). Below the header (0156: the light, the workspace's name with its
menu, the panels' buttons, ＋) is the view shown, the sidebar's full width.

**A quiet bar above the view**, 30px, no border:

- **At the files** (the first view): their name, small and muted, at its left; at its right a magnifier,
  as quiet as the header's icons, which shows Search with the cursor in its field (its tooltip names
  ⇧⌘F). With no search to offer, there is no bar above the files.
- **At Search**: ‹, and the search field beside it (as 0156 has it: the placeholder, ⇧⌘F while
  empty, × once something is typed); what it finds below. **Escape** clears the field, and with
  nothing in it goes back to the files (0176 had it leave the field, as the strip was the way back).
- **At another view** (the Library, Devices): ‹, and the view's name, in the text's colour.
- **‹ goes back to the files.** Its tooltip: *Back to Files*, with their keys (⇧⌘E).

What is typed in Search is kept while another view is shown, the files' folders and scroll while
Search is; which view is shown is kept by workspace in this browser, as before (0176).

**The other views in the workspaces' menu.** The workspace's name opens the core's menu of workspaces
(0087); below the workspaces and *Add a workspace…*, after a line, each view other than the first, by
its name (*Library*, *Devices*, and what other components add). Chosen, it is shown. They are not
checked when shown: the one ✓ in that menu stays the open workspace's, and the workspace's name stays
in the header above the view, so which workspace is open is never in doubt; the bar says which view
is shown. On a host of one folder alone, which has no menu of workspaces, the name opens a menu of
these views alone, where there are any.

**The foot.** At the sidebar's lower left, the button that puts it away (a window with its left
column, the icon the core's button has); its tooltip *Hide the sidebar*, with ⌘\\ (Ctrl+\\). At its
lower right, ⚙, Settings, opened at the workspace (with none open, at yours), as 0186 had it.

**Put away, gone.** The sidebar no longer has a narrow form (`FeatureLayout.narrow` left out): put
away, its column is gone, as 0168 first had it, and the core's quiet button brings it back. That
button now sits at the window's **lower left** (8px in, 6px up), exactly where the sidebar's own
button was, so the same place puts the sidebar away and brings it back. It is faint until pointed at,
as before. ⌘\\, a view's keys (⇧⌘E) and ⇧⌘F bring it back too. The workspace's tile (0187) goes with
the narrow form, and with it the light's place there: the light is in the header, as before.
What the page moved over for the button at the upper left (a document set's way back, the left pane's
tabs) stays where it is now; a folder's view and code's line numbers are still kept clear of the
left edge.

**The layout gives the menu its items** (`LayoutContext.workspaceMenu(at, more?)`, each
`WorkspaceMenuItem` a label, what it does, and optionally whether it is checked and a test id): drawn
below the workspaces, apart. `FEATURE_API_VERSION` stays as it is: the contract only grew.
`FeatureLayout.narrow` stays in the contract for a layout that wants one.

**No buttons on a folder's row.** Then, the owner: *"Get rid of the +folder +file buttons on folders
in the file list view."* A folder's row no longer shows, when pointed at, buttons for a new file and a
new folder in it. Its menu (right-click, or Shift+F10) has both, as *New file in ⟨folder⟩…* (asking
its kind and its title or name) and *New folder in ⟨folder⟩…*; the space below the files has them for
the top level, and ＋ makes a document at once.

## What is not decided here

Whether the magnifier should be above the other views too, searching what they show. Whether the
views in the menu should have their icons. Whether the bar should say where in the files one is (a
folder's way back), which "very light navigation" might come to mean.
*Settled by [0276](0276-the-sidebars-views-as-peers.md).*
