---
status: done
area: interface
changes: [0096, 0142, 0150, 0154, 0178, 0215, 0220, 0489, 0495, 0501, 1116]
---
# 1117 · Ten more open questions, on choosing, searching and moving by the keyboard

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-30): *"Yes"*, to building the ten as recommended. Built.**

## What is decided

1. **A formula within a line is changed in its place** ([0495](0495-math-typeset-in-the-editor.md)), not in a dialog: a
   click on it, or Enter where it is chosen, shows its TeX to be typed over, the formula drawn beneath as it is typed.
   Enter, or going on, keeps it; Escape leaves it as it was; emptied, it goes. *Built.*
2. **Files chosen together are shown as cards and rows too** ([0150](0150-files-chosen-together.md)): the corkboard and the
   outline are offered for them beside their text, in the file list's order, with nothing to arrange there, as no one
   folder is shown. *Built.*
3. **Several cards, or rows of the outline, are chosen and moved at once** ([0096](0096-corkboard-and-outline.md)), with
   the file list's keys: ⇧⌘-click (Shift+Ctrl elsewhere) one more or one less, Shift-click a range, Escape none. Dragged,
   or by Alt+↑ and ↓, they move together, as one change to undo; the menu moves and deletes them all. *Built.*
4. **A document set shown as a calendar** ([0142](0142-document-sets.md)) by one of its dates, chosen under **View** beside
   the list and the board, and kept with the set for everyone. A month of days, each with its documents by title, the time
   first where the date has one. A document dragged to another day is given that date, or by the keys, Alt+Shift+← and →
   a day, ↑ and ↓ a week; **＋** on a day adds one with its date. Those without a date are listed below the month. On a
   phone a day shows how many it has, and the day chosen lists them. *Built.*
5. **Saved searches of your own** ([0220](0220-saved-searches.md)): **Only for me**, as a search is saved, keeps it in
   your settings, on every device of yours, for that workspace; listed after the workspace's, marked *yours*. Someone who
   only reads the workspace saves theirs so. *Built.*
6. **Values are changed in a saved search's list** ([0220](0220-saved-searches.md)): a value pressed is a box of its kind,
   as in a document set. The list stays as it is while it is worked in, a row that no longer fits too, and is searched
   again once it is left. A condition the other way round, or on whether a field has a value (`-status:done`,
   `-has:due`), has its column too, to be filled in. *Built.*
7. **Panes and tabs by direction** ([0178](0178-panes-and-tabs.md), [0489](0489-panes-of-any-shape.md)), in the Kuraa app,
   as [0993](0993-keys-for-the-tabs-and-the-panes.md)'s keys: ⌥⌘ and an arrow (Ctrl+Alt elsewhere) goes to the pane on
   that side, with ⇧ moves the pane that way; ⌃⇧Page Up and ⌃⇧Page Down move the tab along its row, and past its end into the
   pane there. By name in Go to file's `>` everywhere. *Built.*
8. **A heading marked as not numbered is not counted in references** ([0501](0501-numbered-figures-tables-and-equations.md),
   [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md)): after a *Preface {-}*, the first chapter is
   *Section 1*. A reference to the preface says its title. *Built.*
9. **A passage of a PDF in your library is quoted** ([0215](0215-quoting-a-pdf.md)), as from a PDF of the workspace, its
   reference known: **Quote** in its right-click menu. *Built.*
10. **No search by meaning** ([0154](0154-search-by-words.md)): it needs a language model on each device, and search by
    words finds any form of a word. *Decided against; nothing to build.*

## Why these

- **⌥⌘ and an arrow** is what terminals with panes have. ⌃⌘← is Back here, ⌃⌥ with an arrow is a Mac's screen reader's,
  and ⌃⇧Page Up and Down are browsers' own for moving a tab.
- **A search of yours is for its workspace**: a condition names that workspace's fields and folders. Each is kept under a
  key of its own, so that two saved on two devices at once are both kept.
- **The list waits to be left** before it is searched again, as a row that went the moment it was changed would take with
  it the chance to put a slip right.

## What to know

- `shell.search` 1.2 (`SearchField.workspaceId`), `shown.view` 1.4 (`selectionActions`), `shell.tabs` 2.5 and `shell.views` 1.5
  (a menu for several files): each only adds.
- A tag is not changed in the list for a document with both keywords and tags, as which is meant cannot be told; nor what
  Search counts, reads from the history or has from another component; nor a file that is no document.
- *Created* and *Modified* are not dates a calendar is by, as nobody sets them. Within a day, documents are in the Sort's
  order, or with none by their times; they are not arranged by hand. One is dragged to a day that is seen: to go to
  another month, ✎ or the keys.
- An older app shows a set seen as a calendar as its list.
- On a touch screen several cards are not chosen, as in the file list.

## Faults found

- **Open together**, above a search's results, left out a document found that is a folder's own text.
- A set's date with a time of day lost its time when its day was changed in the list, in its fields or under a document's
  title. It is kept now.
