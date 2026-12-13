---
status: done
area: research
changes: [0177, 0239]
---
# 0573 · No Link to a Zotero note… in a document's ⋯ menu

Revises [0177](0177-reference-libraries.md), step 3 (**Link to a Zotero note…** in a Markdown document's ⋯ menu), and
what [0239](0239-an-items-notes-as-rows.md) says is in that menu.

**Status: built.**

> Asked for by the owner (2026-12-09): *"remove link to a zotero note from the ... menu"*.

A document's ⋯ menu no longer has **Link to a Zotero note…**, and the window it opened (an item found by a few words,
then one of its notes or a new note made from the document) is gone with it, as nothing else opened it.

Linking a document and a note stays where the Library shows the note:

- on an item's page, **New note from ‹document›** makes a note from the document last open and links the two;
- on a note's row, **Link** makes a document in the workspace from the note, kept in step with it.

What only the window did, linking a document that exists to a note that exists (the document's text replaced by the
note's), is no longer offered.

The Library no longer contributes to `shell.menus`, and no longer requires it.
