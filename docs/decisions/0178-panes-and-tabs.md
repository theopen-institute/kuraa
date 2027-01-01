---
status: done
area: interface
---
# 0178 · Panes and tabs

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0184](0184-tabs-only-when-there-are-several.md), [0192](0192-one-page-tabs-and-beside.md), [0786](0786-a-folder-view-kept-as-the-workspaces-list-is-read.md), [0993](0993-keys-for-the-tabs-and-the-panes.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).
<!-- /made -->

**Status: built** (its tabs drawn only while there are several: [0184](0184-tabs-only-when-there-are-several.md); revised by [0192](0192-one-page-tabs-and-beside.md): no preview tabs, a click in place of what a tab shows with Back to go back, ⌘-click a tab, ⌥-click beside, two panes side by side in the UI, the tree kept). The main area is **panes**, split as people like, side by side and one over the other, each with
**tabs** along its top. Any pane is the main one while it is the one worked in: the open document is the **active
pane**'s, and menus, panels and keys are about it. A part of the core, not a component.

The owner, of the gap analysis against dedicated writing apps, which put a split editor first among what Kuraa still
lacked: *"Do the split editor next."* A first build gave a second pane beside the main area, a component's (a panel
place, `beside`, and a component, Side by side), its document written in but never the open one. The owner, of that:
*"I wonder if this could be done better, taking a page from something like VS Code, which allows numerous arbitrary
splits, with all of them 'primary' if selected. Is that a better design perhaps?"* And, told it was, and asked about
tabs: *"VS Code style split panes, with tabs as well."* This record replaces the first build's; its place and its
component are gone.

## What is decided

**The layout** (`layout.ts`, plain data and pure functions) is a tree: splits, each a row or a column of what is in
it with each one's share, and at its leaves **groups**, each with its tabs and the one shown. A tab shows a file, a
folder in one of the folder views (0096), files chosen together (0150), or a component's page (0179: an item of a
reference library, whole), named by its `arg`'s `title` where it has one (the Library gives the item's). One group is the active one. Groups are
drawn flat, each placed where the tree puts it, so a pane moving in the tree (a split beside it, one closed) is
never drawn again: its editor stays as it was.

**The active pane is the open document.** A click or the focus in a pane makes it the active one. What was the open
document's is its: the ⋯ menu, the Details and every side panel, the Outline over the page, the word count at its
foot, the history, Settings › Document, composition mode, ⌘F, the title of the window, the connection's line in the
sidebar, and what components are told of the open document. Each pane keeps its own of the rest: its editor (the
core's, in its own room), who may change its file, a past version shown in its place, its Source view.

**Tabs**, as editors have them:

- **A preview.** A click in the file tree, a search's result, Go to file, a link: in the active pane, in place of its
  preview tab, if it has one; its title in italics. Written in, or double-clicked, it is kept, and the next file opened
  takes a tab of its own. The blank page shown where nothing is open (0097) is a preview too, so the first file opened
  takes its place; a new document asked for (＋) is kept.
- **Opened again**, a file whose tab the pane has is shown there.
- **Closed** by its ×, a middle click, Delete on it, or its menu (*Close*, *Close the others*). The tab after it is
  shown. A pane's last tab closed closes the pane, its room going to the pane before it; the last pane stays.
- **Its menu** (a right click, Shift+F10): close, close the others, *Keep open* for a preview, *Split right*, *Split
  down*.
- ← and → go between a pane's tabs.
- A folder's view switched (Corkboard, Outline, Text) changes its tab, not adding another.

**Splitting.** ⌘' (Ctrl+' elsewhere) or the button at the right of a pane's tabs: what the active pane shows, again in
a new pane to its right; ⇧⌘' (or ⌥ and the button) below it. **Open to the side**, first on a document's menu in the
file tree: in the pane after the active one, else a new one to its right. A split beside a pane in a row of panes
takes half of that pane's room; otherwise the pane becomes a split of the two.

**Dragging** (Pragmatic drag and drop, 0161): a tab within its strip, to another pane's strip, onto another pane
(into it), or near a side of any pane (a new pane there, with it). A file from the file tree likewise. Where it would
land is shown as it is dragged: the pane, or the half a new pane would take. The file tree's drag (`{ kind:
FILE_DRAG, path }`) is now the contract's (`@kuraa/feature-kit/client`), as the core takes it.

**Dividers** between panes are dragged to share their room (each pane a tenth at least), moved by the arrow keys
while they have the focus, and given equal shares by a double click.

**Kept.** The panes, their tabs and their shares are kept for you in this browser, for each workspace (`kuraa:layout:
<workspace>`, 0173): a reload, or the app opened again, shows them as they were left. A new document with no file
yet is not kept (0097). Tabs of files gone since close when the file list says so. Before panes, a browser tab kept
its open file: that file is the first tab, once.

**Each tab where it was left.** The owner: *"remember scroll position for all tabs."* A document's tab keeps the
person's place in it (the selection, and how far it is scrolled: the editor's own place, as it keeps it for a document
opened again under them, 0136), told as it is scrolled and as its editor goes; a folder view's tab, how far it is
scrolled. Shown again, in its pane or after a reload, it is put back: a folder's view once what it shows is tall
enough. The focus goes back only in the active pane; a tab clicked there gives its document the focus, where it was,
as other editors with tabs do (the click took the focus to the tab, and a selection without the focus is not drawn, so
it looked lost), while tabs gone through by the keyboard keep it. A document's place is told with the tab it was shown
in: as its editor goes, its pane already shows the next tab. Kept beside the panes (`kuraa:tab-places:<workspace>`), only for
tabs there are.

**Files moved, renamed, deleted.** A file's tabs follow it, in every pane. A tab shown follows its editor, which is
told and carries what was typed on its way to the host (0136); the others follow at once where the move was made here
(navigation, components, the file menu), or close where the file went elsewhere.

**A document in two panes** is in its room twice, as in two browser tabs. Each editor's presence is this person's,
so neither draws the other's cursor as someone else's, and the sidebar counts you once.

**Room.** A narrow pane has smaller margins and title (a container query). Below 900px wide the active pane alone is
shown, all of the main area, its tabs still there. The page alone (0120) is the active pane's, without tabs.

## Why this way

- **Every pane the main one while worked in**, rather than a main area and a pane beside it: what follows the open
  document (the ⋯ menu, the Details, the word count, composition mode, a click in the file tree) works in whichever
  pane the writer is in, and nothing is a lesser place to write. The contract needed nothing new for it: components
  that follow "the open document" now follow the active pane's.
- **In the core**, not a component: the core arranges the page and owns the editor and what is open (0087). What is
  shown in a pane is a file, a folder view or a page (0179), all already open to components, so a component's own
  kind of tab needed no addition of this record's.
- **Preview tabs**: writers move through a manuscript's documents one click at a time; without them every click
  would leave a tab.
- **Groups drawn flat, placed by the tree**: a split, a close or a move changes where a pane is drawn, not what is
  in it, so editors are not taken down and connected again, and their scrolling and selection stay.
- **Kept in the browser, per workspace**: the panes are a way of working, this person's on this computer, not the
  workspace's; nothing of them goes into git.

## Not yet

- Keys to close a tab and to move between panes and tabs: a browser keeps ⌘W, ⌘1… and ⌃Tab for its own tabs. The
  desktop app could take them. *Done in [0444](0444-cmd-w-closes-the-tab.md) (⌘W) and [0993](0993-keys-for-the-tabs-and-the-panes.md).*
- A tab kept open when the file is opened in another pane too (as editors pin tabs); tabs moved by the keyboard.
  *Done in [0192](0192-one-page-tabs-and-beside.md) and [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).*
- Floating windows; a pane locked so the file tree's clicks never go to it. *Decided against: peeks and a document in a
  window of its own do most of it ([1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md)).*
  *Done in [1016](1016-the-ways-of-opening-one-list.md): a window of its own. Decided against in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md): a pane locked.*
- Research files of the workspace's own (PDFs, web pages, images) as tabs: a component's page (0179) can be one now.
  *Done in [0198](0198-pdfs-a-format-shown-as-it-is.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
- The Source view's place, and where a document was in a past version shown in its tab.
