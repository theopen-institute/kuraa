---
status: done
area: interface
changes: [0076, 0089, 0097, 0142]
---
# 0156 · The sidebar's header, search in the sidebar, and a key for a new document

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0176](0176-the-sidebars-strip-of-views.md), [0186](0186-settings-in-the-strip-and-the-sidebars-width.md), [0565](0565-the-workspace-at-the-top.md), [0568](0568-one-line-one-menu-one-button.md) and [0571](0571-import-adds-any-file-and-create-in-plus.md).
<!-- /made -->

**Status: built; revised by [0186](0186-settings-in-the-strip-and-the-sidebars-width.md)** (Settings is no longer in ＋'s menu: ⚙ at the foot of the strip). The sidebar's header has two rows: the workspace's name as the sidebar's heading
with ＋ at its end, then the search field. What the search finds is listed in the file tree's place;
Search is no longer a panel beside the document. A new document has keys of its own. It revises
[0076](0076-a-quieter-sidebar.md) (Settings only in the workspace menu), [0089](0089-preview-search-and-outline-are-components.md)
(Search a panel), [0097](0097-starting-to-write.md) (＋'s menu only on right-click) and
[0142](0142-document-sets.md) (a new set from the top level's menu).

The owner: *"The Workspace title/picker needs to be bigger and more prominent, so it stands out as a
heading in the sidebar. I also don't know that I like having the plus button so small, since it's one
of the most important widgets given that the core goal is to always make it as easy as possible to
start writing on a blank page? (Also, is there a hotkey for a new doc? There should be, and it should
be really simple)"*. Of four designs drawn for them, they chose the one with the name as a heading and
search beside a solid ＋, *"but make the + button also have a disclosure triangle on the right side
… to show other options (like create folder, etc.)"*. Seeing it built: *"Move the button up top, right
aligned after the workspace title. Get rid of the settings icon but put it in the "new" disclosure. In
the new disclosure, get rid of "New document set". That should be triggered from a folder. Make the
search bar the full width of the header, but don't just make it a trigger to open the side panel. Get
rid of the search side panel. Instead, have search results display in the sidebar list below (inplace
of the file tree)."*

## What is decided

**The header** (`@kuraa/sidebar`, `SidebarLayout.vue`):

- **The name's row.** The connection's light, then the workspace's name at 17px (13px before, the size
  of a file's name), still the menu of workspaces with ▾. At the row's right end, **＋**, filled in the
  accent colour, the only filled control in the sidebar: a click is a new document at once, as before
  (0097). **▾**, joined to its right, opens ＋'s menu, which before was only on right-click. A
  right-click on ＋ still opens it too. The workspace's panels that have an icon, if any, are buttons
  before ＋.
- **＋'s menu**: New file…, New folder…, what components add to the top level (Compile…, Import…), and
  **Settings…** at its foot (at the workspace; at You with none open). There is no ⚙ in the header,
  nor, since, on the open workspace's row of the workspace menu: Settings is here alone. **New document set…** is no longer in it (or in the menu of the
  space below the files, the same top-level menu): a set is made from a folder's menu, **Make a
  document set**.
- **The search field**, the header's width, while a workspace is open and a component offers a search.
  It shows its keys (⇧⌘F) while empty, and × to clear it once something is typed.

**Searching in the sidebar.** While something is typed in the field, what the search finds is listed
where the file tree was: what was found and **Match case** above, then the files, best first, each
with its lines. The file tree stays as it was beneath, and comes back as it was when the field is
cleared. ⇧⌘F puts the cursor in the field, with what is there selected. ↓ goes from the field to the
results, and ↑ from the first result back to the field. **Escape** clears the field; with nothing in
it, Escape leaves the field. Opening a result keeps the results, so the next one is a click away. The
search runs once typing pauses (a quarter of a second), the first letter too.

**A search is a component's** (`ClientFeature.search`, a published contract). A component offers the
workspace's search: what its field says while empty, a hint for the field's tooltip, its keys, and
`mount(element, ctx)`, which draws what is found. Its context is the feature's, with the layout's
`field`: `query()`, `onQuery(fn)`, `focus()` and `onDown(fn)`. The first component in use with one is
the workspace's. The core binds its keys as a command (`search`, listed on the shortcuts sheet), and a
layout is given `search()`, `mountSearch(element, field)` and `onSearchAsked(fn)`. `@kuraa/search`
offers it; it has no panel now. A layout that draws no field (the example's) offers no search.

**Keys for a new document.**

- **⌘N (Ctrl+N) in the desktop app**: **New Document**, at the top of its File menu. The shell tells
  the page (`Shell.onNewDocument`), which does what ＋ does, unless a dialog is open.
- **⌥⌘N (Ctrl+Alt+N) everywhere**, the page's own (`APP_KEYS.newDocument`). Browsers keep ⌘N for a
  window of their own, and a page is never told it, so a browser needs another key. The desktop app
  takes ⌥⌘N as well.
- ＋'s tooltip names the key for where the app runs (⌘N in the desktop app, ⌥⌘N in a browser).
  **Markdown and shortcuts** lists both keys in the desktop app, and ⌥⌘N alone in a browser. A layout
  is given `newDocumentKeys()`, the keys to show.

**Next conflict moves to F8.** It was ⌥⌘N, in the editor while a document has conflicts ([0040](0040-writing-in-the-editor.md)).
F8 is what code editors use for the next problem.

## What is not decided here

Where the sidebar's other views (the row of their names under the header) go while searching: they
are hidden with the file tree. Whether the open result is marked among the results.
*Settled by [0276](0276-the-sidebars-views-as-peers.md): Search opens over a view, and there is no row of names.*
