---
status: done
area: editor
changes: [0015, 0662, 1009]
---
# 1019 · Documents open as formatted text, or as source

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1105](1105-small-open-items-the-page.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-24); built.**

## Where it stood

*Formatting as you type*, off for a format, took its editor module away and left the rich editor: `# Hello` typed there
was a paragraph saying `# Hello`, written to the file as `\# Hello`, so that turning it on again showed no heading and
an export had none. The owner: *"Isn't this a way to make markdown behave more like plaintext?"* It was meant so and did
the opposite: whoever wants to write the markdown themselves had each mark of it escaped. The Source view
([0015](0015-editable-source.md)) is what they want, and it had to be asked for in each document, each time.

## What is decided

1. **The setting is how documents open**: *Open documents as*, in Settings › Editor, for each format **Formatted text**
   or **Markdown source**. It is set for everywhere, for this device or for a workspace, by the same **For** menu
   ([0662](0662-formatting-as-you-type-set-otherwise-on-its-page.md)). The rich editor without its formatting is gone.
2. **Source in a document's ⋯ menu (⌥⌘S) switches the one that is open**, either way, until its pane shows another.
3. **What was off is source now.** The setting is kept as it was (`editorsOff`, `editingIn`, `kuraa:editing-here`: off,
   or false, is as source), so nothing is carried over, and whoever had turned formatting off gets what they were after.
4. **Set differently in some places, the menu says so** and is neither; either choice sets it the same everywhere.
5. **A document opened as source is worked in as one opened as text is**: the cursor goes in it as it opens, a new
   document's at the start of its text; a tab comes back where it was; a search's result, a range a component shows and
   a conflict are shown in it. The page read from disk while the document connects is not shown first, as it is
   formatted. Switched to source from Settings, a document leaves the focus there.
6. **Not for files of lines** (code, plain text), which have one way to be seen, nor for a document inside a component's
   view or a past version, which stay formatted.

## Later

- The cursor kept at the same words when a document is switched between its text and its source.
  *Done in [1105](1105-small-open-items-the-page.md).*
