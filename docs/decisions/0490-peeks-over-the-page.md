---
status: done
area: editor
---
# 0490 · Peeks over the page: a side peek and a centre peek

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0596](0596-a-links-one-peek.md), [1006](1006-the-iphones-reports-of-21-december.md), [1015](1015-the-iphones-reports-of-23-december.md), [1016](1016-the-ways-of-opening-one-list.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1115](1115-ten-more-open-questions-books-fields-and-gestures.md) and [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-08); built.** It adds two ways of opening to
[0192](0192-one-page-tabs-and-beside.md)'s three (in place, a tab of its own, a pane beside). What 0192 says of those
stands: a click opens in place, ⌘-click a tab, ⌥-click the pane beside.

The owner: *"Right now, links and docsets open connected files in the same window they currently occupy. Holding down
cmd opens them in a new tab. This is good behavior. I'd like to add two more methods for opening new windows, both drawn
from notion: Side panel and modal overlay. Each opens a new document without leaving the current location."* Asked
whether a side peek should replace the pane beside or stand apart from it, the owner chose apart: a sheet over the page
that closes, the pane beside staying as it is. Asked how a peek is opened, they chose a set's own choice, as Notion's
databases have, and the menus; ⌘ and ⌥ keep their meaning.

## What is decided

### A peek

- **A side peek** is a sheet at the page's right, half of the main area (at least 560px; all of it where it is
  narrower). **A centre peek** is a card in the middle, at most 900px wide, over the page dimmed. Neither moves the
  page under it: its panes, tabs and where you were in them stay as they were.
- **What it shows is a pane's.** A peek is a pane of the layout outside its tree (`Layout.peek`: its group, how it is
  shown, the pane it was opened from), so what a pane does, it does: its document is the open one while it is open (the
  ⋯ menu, the panels, the word count, composition mode follow it), links followed in it open in it, ‹ › go back and
  forward in it. One at a time: opening another in a peek shows it in the same peek, in place of what it showed, as a
  click does in a pane.
- **Its bar**, at its top: **×** closes it; **Open as a page** opens what it shows in place of what the page showed (‹
  goes back to that), the peek closed; **Open in a pane beside**, where there is room for one (0443); and the other way
  of showing it (side or centre).
- **It closes** with its ×, with **Esc** (where nothing else took the key: a menu, a search, a dialog, a field outside
  it), with a press on the page under it (as activating a pane there), with a click in the sidebar (a click, not a
  press, so that a file dragged from the tree into the peek's document does not close it), with the browser's Back to
  a place in the page, and with ⌘' or ⇧⌘' ([0489](0489-panes-of-any-shape.md)'s splits, which split the page's pane
  under it). The pane it was opened from is the one worked in again.
- **From a peek, a tab or a pane beside is the page's**: ⌘-click or ⌥-click in it closes it and opens there.
- **Not kept**: the layout saved in the browser (0178) is the page without its peek, so a reload shows the page.
- Page alone (0120) with a peek open shows the peek's document alone.

### Opening in one

- **A document's menu in the file tree**: *Open in a side peek* and *Open in a centre peek*, after *Open beside*.
- **A link to a document** (0182: `doc:` links): the bubble beside the link the cursor is in (0250) has *Side peek* and
  *Centre peek* after *Open* (since [0596](0596-a-links-one-peek.md), one *Peek*, shown as the last peek was). Links to the web, or to a heading of the same document, have neither.
- **A set** (0142) says where its documents open when clicked: *Open in* **Page** (in place of the set, as before),
  **Side peek** or **Centre peek**, in its tools row, kept in its file as the list's `open` (`side-peek`,
  `center-peek`; unsaid: a page). ⌘-click and ⌥-click on its rows keep 0192's meaning.
- **Components ask the same way**: the contract's `OpenIn` (page-kit) has two more values, `side-peek` and
  `center-peek`, for `open`, `openFile`, `showFolder`, `showFiles` and `showPage`. A core from before this opens them in
  place, as 0192 said of `in`; page-kit is not yet published, so no point's version goes up (0434 §4). `openIn(event)`
  still gives only what a click gives (here, a tab, beside).

## Why this way

- **A pane outside the tree** rather than a component of its own: everything a document needs in a pane (its editor,
  its menus, its panels, Back) is there without a second way to show a document, and the layout's functions that walk
  the tree (placing the panes, joining them where one is seen, 0443) pass over it of themselves.
- **Closing on a click in the sidebar** keeps what the sidebar opens the page's, as in Notion: a peek is a look aside,
  and what is opened from the sidebar is where you go.
- **A set's choice, not a key**: ⌘ and ⌥ already mean a tab and a pane beside everywhere; a third modifier would be
  one more thing to learn, where the set, like a Notion database, can say once how its documents are read.

## Not yet

- A peek's width dragged, as Notion's side peek can be. *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md).*
- Peeks offered from other views (the corkboard, the outline, search) and by keys.
  *Partly built in [0572](0572-the-graph.md) and [1016](1016-the-ways-of-opening-one-list.md), and in
  [1115](1115-ten-more-open-questions-books-fields-and-gestures.md).*
  *Done in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md): Space.*
