---
status: done
area: editor
---
# 0316 · The link bubble, the links component's

> Follows [0313](0313-find-and-replace-a-feature.md): the second review of the core (3 December 2026, kept outside the
> repository), its section 2, round 3. Interprets [0250](0250-a-link-shown-beside-the-cursor.md) (the bubble beside
> the link the cursor is in) and [0182](0182-links-between-documents.md) (the links component).

**Status: built.** The owner, on the review's section 2: *"then continue with Section 2"*.

## Why

The bubble beside the link the cursor is in (0250) was the core's: what link the cursor is in (`linkBubble.ts`), the
bubble in `Editor.vue`, its words in the client's strings. Its Edit worked by sending the editor a made-up ⌘K keydown,
in the hope that the format bound ⌘K to editing a link. The links component already says what a document's link opens
(its title, or why it is not found). Links are its business.

## What the contracts gain (unreleased)

- **`FeatureEditor.atCursor(view)`** (feature 4.2): what a feature shows beside the cursor: a few words (`text`, with
  `title` in full), a label for those who cannot see it, and what can be done there (`FeatureMenuItem`s). The core
  draws it as it drew the link bubble: under the line, or over it where the selection's actions are under it; only while
  the editor has the focus and the document may be changed; the first feature's to offer one.
- **`FeatureEditorContext.openLink(href)`** (feature 4.2): follow a link from the document as ⌘-click does: a feature's
  `openLink`, else the core's (a web address, a file). Absent on a past version.
- **`FeatureEditorContext.format`** (feature 4.2): what the document's format offers by name (`FormatCommands`), to be
  done in its editor; none on a past version.
- **`FormatCommands.editLink`** (format 2.3): what the format's ⌘K does: change the address of the link the cursor is
  in, or take the link away. Pandoc Markdown's (and R Markdown's, which is it) gives it.

## The bubble, the links component's

The links component's editor half offers it: where the link goes (its title, the component's own words, else the
address), **Open** (`ctx.openLink`) and, for a format's link, **Edit** (`ctx.format.editLink`, the format's own
command, not a key). A format without `editLink` has no Edit. Its words are the component's.

What the core keeps: ⌘-click on a link, and a click in a document that may not be changed, opening it (the editor's
click handler). They are how any link is followed, and keep a click from leaving the app.

## What it costs

With the links component off, no bubble. Its look and test ids are unchanged; its class is the core's general one
(`at-cursor`).
