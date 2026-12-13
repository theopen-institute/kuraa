---
status: done
area: interface
changes: [0087, 0156]
---
# 0176 · The sidebar's strip of views

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0190](0190-the-sidebar-without-its-strip.md). Changed by [0180](0180-the-sidebar-put-away-to-its-strip.md) and [0186](0186-settings-in-the-strip-and-the-sidebars-width.md).
<!-- /made -->

**Status: built; revised by [0180](0180-the-sidebar-put-away-to-its-strip.md)** (the strip stays while the sidebar is put away) **and [0186](0186-settings-in-the-strip-and-the-sidebars-width.md)** (⚙ at its foot, Settings; the strip always drawn); **the strip gone in [0190](0190-the-sidebar-without-its-strip.md)** (the files below the header with a quiet bar, Search its magnifier, the other views in the workspaces' menu; views' keys, Search as a view and what is kept by workspace stay as decided here). Below the sidebar's header, down its far left, there is a strip of icons, one for
each way of seeing the workspace: the file tree, Search, and what other components add. One is shown
at a time, beside the strip. It revises [0156](0156-the-sidebars-header.md) (the search field in the header, what it
finds in the file tree's place) and [0087](0087-navigation-is-made-of-components.md) (a row of the
views' names under the header).

The owner: *"In the sidebar, I'd like to add a vertical strip of panels on the far left (vs-code
style) that can switch between different views. Other components should be able to add to these
options. Start with filetree and search."*

## What is decided

**The strip** (`@kuraa/sidebar`, `SidebarLayout.vue`): 40px wide, at the sidebar's left edge, from
below the header to the foot; the view chosen is beside it. The header keeps the sidebar's full width
above both, the workspace's name its heading. (Built first at the full height, the header beside it,
as code editors have it; the owner, seeing it: *"Make the header span the full sidebar width, with the
activity panels column below it."*) Its icons are drawn as files' are (thin
strokes on a 16 by 16 grid), at 20px, in the muted colour; the one shown is in the text's colour,
with a short bar in the accent colour at its left edge. Each one's tooltip is its name (Search's
with its keys, ⇧⌘F). In order: the first view (the file tree), **Search**, then the other views, in
the order of the features that bring them. With one item alone there is no strip.

- **A list of tabs, to the keyboard**: the strip is reached once with Tab, at the one shown; ↑ and ↓
  go to the next and show it (round at the ends), Home and End to the first and last.
- **The icon of the view shown, clicked, puts the sidebar away** ([0168](0168-the-sidebar-put-away.md)),
  as code editors do; the owner asked for it on seeing the strip. The strip goes with it, so the
  sidebar comes back by ⌘\\, the quiet button where it was, or a view's keys.
- **Each view has keys of its own, where it is given them**: **⇧⌘E** (Ctrl+Shift+E) the files, as code
  editors have it; **⇧⌘F** Search (0156). They show the view, with the focus in it (the file tree's
  row that takes the focus; Search's field, what is in it selected), and the sidebar first if it was
  put away. The icon's tooltip names them, and Markdown and shortcuts lists them (*Show the files*,
  under the file tree's keys).
- **Kept** for you in this browser, by workspace (`kuraa:sidebar-view:<id>`). It is kept by the
  workspace's id, not its name: a workspace's name settles as it opens (a placeholder first), and a
  choice made then was read again under the name it settled on, and lost. A layout is given the id,
  `workspace().id` ('' on a host of one folder alone).

**Search is a view in the strip.** Its view is the search field (as it was in the header: the
magnifier, the placeholder, ⇧⌘F while empty, × once something is typed) and, below it, while
something is typed, what is found. The header is now the workspace's name and its buttons alone.
What is typed is kept while another view is shown, and found again on coming back. The view below
is kept as it was while Search is shown (its folders open, its scroll).

- **⇧⌘F** shows Search, as a click on its icon does (and remembered as one), with the cursor in the
  field and what is there selected; with the sidebar put away ([0168](0168-the-sidebar-put-away.md)),
  it is shown again first.
- **Escape** clears the field; with nothing in it, it leaves the field. It no longer brings the file
  tree back, since Search is a view of its own now: the strip does.

**A component adds to the strip with a navigation view**, the published contract it already was
(`ClientFeature.views`, 0087), which may now carry an **icon** (`NavigationView.icon`, a `FileIcon`)
and **keys** (`NavigationView.keys`, with `help`, what the sheet says: *Show <label>* if not said).
A view without an icon is drawn as its label's first letter. A layout is given each view's icon and
keys with `views()`, and `onViewAsked(fn)`, told a view's key (`feature:view`) when its keys are
pressed.

**A view is a command** ([0091](0091-the-feature-runtime-commands-and-places.md)), `view:<id>`, as a panel is
(`panel:<id>`) and a search (`search`), with keys or without. The core binds a view's keys as it binds
any command's: the first feature to claim keys has them, and keys the app or an editor has are never
taken. So when keys can be chosen in Settings (the owner: *"later to be configurable"*), a view's are
chosen as any command's are, and a view without keys of its own can be given some. The file tree's icon is two pages, one before the other; the example's view (0082) has a
list. Search is still a component's search (`ClientFeature.search`, 0156), not a view: the layout
draws its field and its icon (the magnifier), so another layout may place the field elsewhere.

**The navigation column is 280px** (236px in a window 900px wide or less), from 240px (200px), so
the files keep their width beside the strip.

## What is not decided here

Keys chosen in Settings, for views and every other command. Whether a view's keys pressed while it
is shown, with the focus in it, put the sidebar away. Whether components may put things in the strip
other than views (a panel's button, as the header's are). Whether its order may be changed.
