---
status: done
area: interface
changes: [0212]
---
# 0555 · The theme editor in three sections

> Revises [0212](0212-theming.md)'s editor: its parts in three headed sections, fonts first and colours last.

**Status: asked for by the owner (2026-12-09); built.** The owner: *"Reorganize the theme editor to break it into
sections. Fonts should be at the top, then sizes and spacings, then colors at the end."*

## What was there

The editor ran, under the theme's name, as one list of groups: Light or Dark, then each group of colours (the page,
text, the accent, warnings, code, text colours), then the fonts and the fonts the theme brings, then a document's sizes
and the interface's, then Markdown's marks, then the legibility check. The colours, the longest part, came first, so
the fonts and sizes were found only after scrolling past forty colours.

## What is decided

**Three sections, each under a heading**, a size above its groups' legends, after the name and description:

1. **Fonts**: *Fonts used* (the app's, a document's text, its title and headings, code), *Fonts it brings*, and
   *Markdown* (its marks shown or not, a matter of how the text is drawn rather than of its size or colour).
2. **Sizes and spacing**: *Document* and *Interface*, as before.
3. **Colours**: Light or Dark (it chooses only the scheme whose colours are edited, so it goes with them), each group of
   colours, and *Readable*, the legibility check, which compares colours alone.

Undo, Redo, Revert and Save as file… stay at the foot. The fonts the theme brings are a group of their own now, not a
row of the fonts' group, so *Fonts used* and *Fonts it brings* each have a legend. Nothing else changes: what each part
does, what is saved, the test ids.
