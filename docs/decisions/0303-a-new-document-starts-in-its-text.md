---
status: done
area: editor
changes: [0056, 0097]
---
# 0303 · A new document starts in its text

Revises [0056](0056-new-files-at-once.md) and [0097](0097-starting-to-write.md), which opened a new document
with the cursor in its title.

**Status: built.** The owner (2026-12-03): "When creating a new/draft document, start the cursor in the writing
area, not the title."

## What is decided

**A new document opens with the cursor at the start of its text**, below the title: the blank page where nothing
is open, ＋ and its keys (⌘N, ⌥⌘N), a folder's New file in…, New file… (whose dialog has asked the title already,
0116), a new document inside another, and one begun from a folder's template (the cursor at the start of
the template's text, its header and title above it). What is typed goes into the text; the title is a click (or
↑ from the start of the text, 0055) away, and still empty, its placeholder saying when the document was made
(0273).

As before (0139), the cursor is not moved if the person has gone elsewhere while the document opened.

**A document never given a title** keeps the name New file gave it (`untitled-…`, 0273) and is called by when it
was made, in the page and the sidebar (0270). Starting in the text makes that more common; naming a file from its
first words is not decided here.

## How

The client asks the editor for the start of the text (`focusText`, in place of `focusTitle`) and puts the cursor
at the document's start; a format with a header keeps the cursor out of it (the pandoc format's header guard), so
the start is below the title. Nothing is added to the format contract.
