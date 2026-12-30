---
status: done
area: interface
changes: [1007, 0212, 0428, 0557, 0560, 0766]
---
# 1008 · You, Document, Workspace and Host are drawn by the core; components give them choices and fields

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1086](1086-connections-a-line-each.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-22); built.** After [1007](1007-a-components-settings-on-its-page.md), two
places were still blurred: the theme editor opened inside You, and a format drew the form in Document. The owner: *"How
should we deal with these? I'd like this principle to hold consistently."*

## Decided

1. **You, Document, Workspace and Host are drawn only by the core.**
2. **Components may give them choices and data, never an interface**: a theme, a style or a language to choose; a format's
   fields and what they are called.
3. **A component's own settings are on its page** in Components (1007).
4. **A component's tools open in a place of their own**, even where a core panel has the button.

**Which it is:** turn the component off. If the thing being set is still there, it is the core's, and components only
give it choices or data. If not, it is the component's setting.

## Built

- **The theme editor has a window of its own**, over Settings, from the same **Edit…**. Choosing a theme, light or dark,
  one's own themes and adding one from a file stay the core's, in You. Several editors may be on, each with its button
  (*Edit… (name)*), as before. *Built* (ThemeEditorDialog.vue).
- **What cannot be kept is said by that window's Done** (0557), beside Discard changes, not by Settings'. Its other ways
  out (Escape, a click outside, a mouse's back button, a phone's swipe) ask the same, where ‹ You left without a word.
  *Built.*
- **The form for a document's header is the core's for every format**: feature-ui's, as for any file's fields (0766), of
  the type's `header.fields` and `header.required`, in its words, `header.words` (`kuraa.format` 4.14). The words are data
  beside the fields, so R Markdown has Pandoc's with its type. This turns round 0428's answer to its question 5. *Built.*
- **`FormatPage.headerForm` is taken and not drawn**, and `format-pandoc.page`'s draws nothing, both deprecated until the
  next major, so a format written before has the core's form. *Built.*

## Why

0428 left the form to the format because how a structured value is written is the format's to know. But the format says that
already in its type (`header.block` reads and writes the fields), and the only form a format ever drew was the shared one
with other words.

## Not decided

- A header whose text is not YAML: the form's *Edit as YAML*, and a structured value, are YAML's. No format here has
  another. *Known limit.*
