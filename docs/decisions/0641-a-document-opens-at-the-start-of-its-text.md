---
status: done
area: editor
replaces: [0547]
---
# 0641 · A document opens at the start of its text

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0905](0905-the-cursor-at-the-end-and-folders-shut-after-a-drag.md).
<!-- /made -->

> Replaces [0547](0547-a-document-opens-where-it-is-written-on.md)'s place for the cursor; its exceptions stay. Agrees
> with [0303](0303-a-new-document-starts-in-its-text.md) (a new document starts in its text).

**Status: asked for by the owner (2026-12-11); built.** The owner: *"When a document is created or opened, the cursor
should always go to the start of the body text, whether there's content or not. This is more orienting to users. It
shouldn't go automatically to the title because the default date title is always already there."*

## What was there

0547 put the cursor of a document opened in its title where it had none, else at the end of its text, scrolled there.
At the end of a long document that showed its last lines, away from its title and opening; and the title, which a
document made in Kuraa is given as it is made (when it was made, 0273), was seldom the place to type.

## What is decided

**A document opened has the cursor at the start of its text**, below its title and header, as a new document has it
(0303): the page shown from its top, the title above the cursor. Whether the document has a title, text, or nothing
but its header (where the paragraph its placeholder offers is made, as a click there makes it). A document of a kind
with no header (a text file): at its start.

0547's exceptions are kept as they were: a tab shown again or a document opened again under you goes back to where you
were (0178, 0136); a search's match, a range a component asks, a first conflict are shown as asked; the cursor is not
taken into another pane, past a dialog, from a field you have gone on to type in (0139), into a document you may only
read, the Source view, or an editor a component draws in its own view.

## How

`cursorOnOpening` (`docHeader.ts`), called where 0547 called it (`Editor.vue`): the selection at the first place after
the header (as Enter in the title moves it), or the paragraph below the header made where there is no text. The dialogs'
focus given back without scrolling (0547's `focusBack`) stays.
