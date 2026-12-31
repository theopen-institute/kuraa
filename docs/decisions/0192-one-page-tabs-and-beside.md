---
status: done
area: interface
changes: [0065, 0094, 0147, 0150, 0178, 0184, 0185]
---
# 0192 · One page, tabs by ⌘, two side by side, and each command where it belongs

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0489](0489-panes-of-any-shape.md), [0955](0955-recent-files-first-in-go-to-file.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1115](1115-ten-more-open-questions-books-fields-and-gestures.md) and [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md).
<!-- /made -->

**Status: built** (its two side by side and ⌘' opening or closing the pane beside revised by
[0489](0489-panes-of-any-shape.md): panes of any shape, ⌘' and ⇧⌘' splits, a grip to move a pane). Revises [0178](0178-panes-and-tabs.md) and [0184](0184-tabs-only-when-there-are-several.md)
(how panes and tabs are opened), [0185](0185-an-items-pdf-in-a-tab-of-its-own.md) (an item's PDF), [0147](0147-documents-in-documents.md)
(where Split, Merge and New document inside are offered), [0150](0150-files-chosen-together.md) (the keys that choose
files together) and the document's ⋯ menu ([0065](0065-no-menu.md), [0094](0094-word-counts-and-document-details.md)); does
two of [0157](0157-quick-open.md)'s *not yet*: commands by name, recent files aside.

The owner: *"The ergonomics of multi-document edit, document split/merge, tabs, and panes is getting very messy. It
needs to be streamlined significantly. By default, the app should always operate in one dominant pane, without tabs.
Clicking on a new title should open in that pane, replacing what was there before. The document ... menu needs to be
streamlined significantly. Remove all the split/merge/new-inside commands and relegate that to context menus."*

Given a proposal (one page with Back and Forward; a second page beside, at most; several documents at once a folder
view, never panes; the ⋯ menu about the document as a whole; structure on the tree's menus; a command palette), the
owner: *"keep tabs. They should be opened by cmd-clicking on a document. When selecting multiple documents in the
sidebar, use shift (for a sequence) or cmd-shift for selecting a particular one. The other suggestions are good."* And:
*"I would like to keep the more complicated pane splitting trees on the backend, but for now the UI just gives access
to the two-column view."*

## What is decided

### Three rules

1. **The page shows one thing.** A click opens in its place; Back goes back.
2. **A tab, or a page beside, only when asked for**: ⌘-click a tab of its own, ⌥-click beside.
3. **Each command lives with what it is done to**: the document as a whole in its ⋯ menu; documents as things in the
   tree on their menus there; a place in the text at its keys (and the Text view's seams); and every command by its
   name, in Go to file after `>`.

### Opening

- **A click** (in the file tree, a card, a search's result, Go to file, a link, the Library, Devices) opens in place
  of what the active pane's tab shows. No preview tabs: the italic tab that the next click took, kept by writing in it
  or a double click, is gone.
- **⌘-click** (Ctrl-click elsewhere; ⌘↵ in Go to file) opens it in a tab of its own, after the one shown. A pane's
  strip is drawn only while that pane has several tabs (revising 0184, which drew every pane's once there were two
  panes). The owner: *"Tabs should only appear if more than one document is open in a pane."*
- **⌥-click** (Alt-click; ⌥↵), **Open beside** on a file's menu, or a tab's: in the pane beside, in place of what it
  shows; with none, a new pane at the right.
- What is open in a tab of the pane already is shown there, not opened twice. A file dropped into a pane takes a tab of
  its own.
- Components ask the same way: an optional `in` (`'here' | 'tab' | 'beside'`, the contract's `OpenIn`) on `open`,
  `openFile`, `showFolder`, `showFiles` and `showPage`, and `openIn(event)` to read it from a click. All additions:
  `FEATURE_API_VERSION` stays 2; a core from before them opens in place. `showPage`'s `keep` (0185) is `in: 'tab'`.

### Back and Forward

- **Each tab keeps the way back**, as a browser's tab does: what it showed before (fifty places), and, once gone back,
  what was ahead (forgotten as something else is opened). A folder shown in another of its views, or another file
  chosen with those chosen together (0150), is the same place, not a step.
- **‹ ›** at the pane's top left, opposite the ⋯, only while there is somewhere to go; a folder's view or a page moved
  over clear of them. **⌃⌘←** and **⌃⌘→** (Alt+← and Alt+→ elsewhere; ⌘[ is the editor's, out of a list), and a
  mouse's back and forward buttons, in the pane under it.
- **Each place as it was left**, by tab and by what it showed (0178 kept it by tab alone): Back to a document is back
  where its cursor and scroll were.
- A file deleted, or a page no longer there, is passed over and forgotten; a tab showing it goes back to what it showed
  before, and closes only where there is nothing. Renames are followed in the history too.

### Beside: two columns

- **The app gives two panes at most, side by side.** ⌥-click and Open beside open in the other pane once there are two;
  dragged, a tab or file makes a new pane at the left or right side of the only one, and with two goes into the pane
  it is dropped on; a tab's menu has **Open beside** (one pane) or **Move to the other side** (two). The button at the
  tabs' right opens one beside while there is one pane.
- **With two panes**, the one worked in is marked by a line along its top, and each has a quiet **×** at its top right
  (seen as it is pointed at) that closes it with its tabs, the other then all of the area.
- **⌘'** opens the pane beside (as it was when last closed, else what this one shows) or closes it (the one not worked
  in); the pane worked in stays the one worked in. ⇧⌘' (split down) is gone.
- **The layout keeps its tree** (`layout.ts`, 0178): rows and columns of any number of panes, any shape, split, moved,
  closed and kept as before. What is limited is what the app offers of it now (`MAX_GROUPS`, `beside`, the drop zones'
  sides), so more may be offered later without changing it. A layout kept from before is read as it was, its preview
  tabs plain ones.

### Choosing several in the file tree

- **⇧-click** a range, as before; **⇧⌘-click** (Shift+Ctrl-click elsewhere) adds a row or takes it away (⌘-click did).
  Shift+↑/↓ as before. ⌘-click now opens a tab.

### The ⋯ menu: the document as a whole

- **How it is seen**: Source, History. **Show**: the panels components give it (the Outline, the comments, Details,
  Linked from, the code session's packages), each ticked while open; a component's `panel:` entry is put there by the
  core (Details and Linked from now are). **What to do with it**: what components add (composition mode, Export…, Link
  to a Zotero note…) with Save version, together; a group that says how something stands (the code session's) its own.
  Then Document settings…, Permissions…, the shortcuts sheet; its words and whether it is saved at its foot.
- **Out of it**: Find and replace (⌘F), Insert table (⌥⌘T), Next conflict (a bar over the document while it keeps
  conflicts, *2 conflicts kept in the text* with **Next**, F8), Inline comment (at the selection, its keys), and Split,
  Merge and New document inside (below). All in Go to file's commands too.

### Documents as things: the tree's menus

- A document's menu in the file tree, in groups: **Open beside**; what components do with it as a thing in the tree
  (**New document inside**, **Merge with next document**); Rename…, Delete…; Document settings…, Permissions….
- **Merge with next document** from the tree merges in the document's own live editor, opening it if it is not open
  (`@kuraa/subdocuments` keeps each live document's editor by its path).
- **Split at cursor** stays at the cursor: ⌥⇧⌘K, and in Go to file's commands.

### Seams in the Text view

- Between one document and the next in the Text view (0148), what components offer to do at that seam is shown on its
  rule as it is pointed at: a new extension point, One text's (`onetext.seams`, `@kuraa/onetext/contract`, as 0146
  has components own them). Documents in documents offers **Join**: the one below merged into the one above (asked
  first, as Merge is), where they are next to each other in their folder.

### Commands by name

- In Go to file, **`>`** lists what can be done now by name, with its keys and whose it is; **⇧⌘P** opens it with `>`
  typed. The core's own (a new document, Back, Forward, a pane beside, closing the tab, the sidebar; with a document,
  Source, History, Find and replace, Insert table, Next conflict, Save version, Document settings; Settings, the
  shortcuts) then every component's command and panel that may be used where the person is. The core gives the list
  (`FeatureClientContext.commandList`, an addition) so a component's list is never a copy.

## Why this way

- **Back instead of preview tabs**: what tabs mostly did was let a writer get back to where they were. A way back does
  that with no chrome, and a click never leaves a tab behind; a tab is there only when asked for.
- **Two columns**: writing beside a source or a second draft is what panes are for in writing; more, in the UI, was
  where it grew hard to follow. The tree stays, so the engine never needs rewriting to offer more.
- **Commands with what they are done to**: a split is at a place in the text, a merge between two documents, a new
  document inside is in the tree's structure. The ⋯ menu about the document as a whole is short enough to read at a
  glance, and Go to file's commands keep everything reachable by name.

## Not yet

- Merging several documents chosen together at once (Merge N documents), and New document after on a document's menu.
  *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md) and
  [1115](1115-ten-more-open-questions-books-fields-and-gestures.md).*
- Split at the cursor offered at a place in the Text view (its keys work there), and on a right-click in the text: a
  menu of our own there would hide the system's spelling suggestions (native spell check). *Done in [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md), the menu
  since [0791](0791-the-texts-right-click-menu.md) having them.*
- Recent files first in Go to file before anything is typed. *Done in [0955](0955-recent-files-first-in-go-to-file.md).*
- More than two panes, or one over another, in the UI. *Done in [0489](0489-panes-of-any-shape.md).*
