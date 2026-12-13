---
status: done
area: editor
changes: [0097]
---
# 0270 · An untitled document, called by when it was made

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0273](0273-a-draft-said-as-people-say-when.md).
<!-- /made -->

**Status: built; its words and order revised by [0273](0273-a-draft-said-as-people-say-when.md).** Revises [0097](0097-starting-to-write.md)'s new document: what its title says while it is empty,
and how the sidebar shows and orders documents with no title.

The owner: "When creating a new blank/draft document, instead of printing 'Title' at the top, print the date in an
elegant text format (e.g., Saturday, June 23rd, 2026, 4:23pm). This date should stay as the placeholder text until the
file is given an actual title. Show this date in the sidebar, and put untitled docs at the top of alphabetical
sorting."

## What is decided

**The moment is in the new document's name.** New file (＋, ⌥⌘N, a folder's own ＋, the blank page) names a document
`untitled-20261203t1623z-ab12c.md`: the moment it was made, in UTC to the minute (ISO 8601's basic form, lowercased
as filenames are), then the five letters as before. Read back by `createdAt` (`@kuraa/kernel`), it is the same on
every device the file reaches and after a restart, with nothing added to the document's text; and it goes with the
name when the title names the file (0097: when it is left), which is when the date should stop being shown. A
document's header was the other place for it, but writing a field the person never asked for into their text (and
into a compiled book's title page, for Pandoc's `date`) is more than a placeholder is worth; the file's own times
differ from device to device.

**The title's placeholder is that moment, in words**, in local time: *Thursday, December 3rd, 2026, 4:23pm*
(`spokenDate`). The heading is still called *Title* (its accessible name); the date is its `aria-placeholder`. A
document whose name says nothing of when it was made (made before this, imported, written by hand) shows *Title* as
before.

**The sidebar calls an untitled document by the same words**, dimmed and in italics as an untitled document was
(`shownName`), and so do the pane's tab, the window's title, the corkboard and the other views that take the tree's
names. Without a moment in its name, its filename, as before.

**Untitled documents come first.** In a folder with no order of its own (0093), documents without a title come
before the titled ones, the newest made first, those without a moment in their name after them; then everything
else by name as before (`byShownName`). Views that follow the tree's order (a book, a corkboard, the subdocuments)
follow it here too.

## Left as it is

- The moment is when the draft was made, not when something was first written in it: the blank page made when a
  workspace opens carries the time it opened.
- The words are English, as the app's other words are.
- New file… from a menu, given a title at once, never has an empty title, so its name has no moment in it.
