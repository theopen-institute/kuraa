---
status: done
area: editor
changes: [0490, 0541, 0596, 0679, 1002]
---
# 1016 · The ways of opening a document as one list, a window of its own among them; one peek on a phone; a set's new document opened as Return is pressed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1026](1026-the-reports-of-25-december.md), [1036](1036-the-iphones-page-kept-as-its-host-starts-again.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md) and [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).
<!-- /made -->

**Status: decided by the owner (2026-12-23), who took [1015](1015-the-iphones-reports-of-23-december.md)'s recommendations. Built.**

## Where it stood

Where a document may open (as a page, a tab, a pane beside, a side peek, a centre peek) was written out in five places:
the file menu, the graph's two menus, a set's *Open in*, and the panes that do it. Each knew for itself what a narrow
window leaves out, so a new way had to be added to each. On a phone the two peeks were two looks of one thing, with a
button to turn one into the other. And a document added in a set opened only once the host had made it: 1.5 s on the
phone, just after a start.

## What is decided

1. **The ways are one list in the core** (waysToOpen.ts), each with its name as a place (*New tab*), its name as something
   to do (*Open in a new tab*), where it fits, and which others it stands for where they do not. The menus and sets offer
   the list as it is, and what is asked for in a way that does not fit opens in the one standing for it: a tab for a pane
   beside where one pane is seen at a time, the peek for either peek on a phone. Components read it by
   `ctx.window.waysToOpen()` (`kuraa.page.window` 1.3), so a way added to the core is in theirs too. It is not a point
   that components add to: nothing has asked for a second way from outside.
2. **In a new window** is the first added: a document alone in a window of its own, navigation put away. In a browser it is
   a window of the browser's; in the desktop app, one of the app's, its opener's person's, closed by ⌘W. It keeps its own
   panes and where it was, in its tab's storage, so the first window's stay as they were. What it shows is told after the
   `#` of its address, which no browser sends to a server. Not where one pane is seen at a time, nor in the iPhone's app,
   which has one window.
3. **One peek on a phone**: a sheet from the foot, below navigation's button, its head drawn down to close it, or ×, or a
   tap above it. Nothing turns it. A set's choice of either peek is kept as it is for wider windows.
4. **A document opens while it is being made**: its title is drawn where it will be, and the document takes its place, the
   cursor in its text (`ctx.files.openWhenMade`, `kuraa.page.files` 1.7). A set does it on Return where *Open what you
   add* is on, and on a second Return pressed before the first is done. Not made, it closes, the set says why, and the
   title typed is in its field again. Text can be written only once the document is there: words typed before would be the
   page's alone, which the host's charge of edits rules out.

## What to know

- A set whose *Open in* is *New window*, in a Kuraa from before this, opens its documents as a page.
- In a new window, a set's new document opens once it is made: an empty window would have nothing to become.
- The desktop app's windows of this kind close as their person signs out or their hub's address changes, and are not
  opened again at the next start. Closing the main window quits the app as before, unless it is kept in the menu bar.

- The cursor put at the start of a document with a title and no text had nowhere to write: typing did nothing. The editor
  now makes the paragraph there, as it did for one opened by a click (0641).

## Later

- Tried in the desktop app: two windows writing in one document, ⌘W. *Done in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md), by the desktop app's tests.*
- Tried in the desktop app by hand: signing out with a window of this kind open. Its tests give the app one person, who
  cannot sign out.
- Such windows opened again at the next start. *Done in [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md).*
