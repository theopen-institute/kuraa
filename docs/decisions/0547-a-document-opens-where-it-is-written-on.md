---
status: done
area: editor
---
# 0547 · A document opens where it is written on

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0641](0641-a-document-opens-at-the-start-of-its-text.md).
<!-- /made -->

> Adds to [0178](0178-panes-and-tabs.md) (a tab goes back to where you were in it) and [0303](0303-a-new-document-starts-in-its-text.md)
> (a new document starts in its text), which both stay as they are.

**Status: superseded by [0641](0641-a-document-opens-at-the-start-of-its-text.md)** (the cursor at the start of the text, never the title; the exceptions below stay). Asked for by the owner (2026-12-08); built. The owner: *"When you open a document, it should
automatically put the cursor either in the title or, if there's already a title, at the end of the text."* Asked
whether a new document (no title yet) should then start in its title, against 0303: keep 0303.

## What was there

A document opened from the file list, a card, a link or Quick Open had no cursor: the focus stayed where the click
was, and what was typed next went nowhere until the page was clicked.

## What is decided

**A document opened has the cursor where it is written on**: in its title where it has none yet, else at the end of
its text (its last place to type, as a click below the text puts it), scrolled there. A document of a kind with no
title (a text file) has it at the end of its text.

Not where something else says where it goes:

- **A tab shown again, or a document opened again under you** (its features changed, its room replaced): where you
  were in it (0178, 0136).
- **Something asked of it as it opens**: a search's match, a range a component opens it at, its first conflict, and
  a new document's start of its text (0303).
- **Not taken from you**: not in a pane other than the one worked in, nor while a dialog is open, nor where you have
  gone on to type somewhere else while it opened (0139); a field you opened it from (a filter, Enter) is not that.
- **Not in a document you may only read**, nor in the Source view (which has its own), nor in an editor a component
  draws inside its own view (`editor.embed`, whose component says where its cursor goes).

## How

The editor decides it as it first opens (`Editor.vue`), after the shell has given it what it held for it: where it
was not asked to show anything (`reveal`) and has no place to go back to, `cursorOnOpening` (`docHeader.ts`) puts
the cursor in the empty title or at the end of the text. Nothing is added to the shell's contract.

**A dialog closed gives the focus back without scrolling** (`focusBack`, `preventScroll`): with the cursor now at the
end of an opened document, a dialog closed (Rename…) gave the focus back to the text and the browser scrolled to the
cursor, out of sight, taking the page from where the person had it, and the place kept for its tab with it.
