---
status: done
area: interface
---
# 0560 · The theme editor in cards; Remove this theme asks

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1008](1008-the-main-panels-drawn-by-the-core.md).
<!-- /made -->

> Adds to [0555](0555-the-theme-editor-in-three-sections.md) and [0426](0426-every-component-sealed.md) (H1, the page's
> common classes): the theme editor's parts each a card, as Settings' own parts are, Markdown a part of its own, last;
> and Remove this theme… asks first.

**Status: asked for by the owner (2026-12-09); built.** The owner: *"In the theme settings, move 'Show Markdown marks'
into its own section, at the bottom below colors. Also, break the sections into complete 'units', with separating
boxes, like other sections in settings."* And: *"When pushing 'remove this theme', ask for a confirmation and then go
back to 'You' settings."*

## What was there

Settings drew the theme editor inside one card of its own, its three sections (0555) under headings in it, so the
sections ran into each other where Settings' other parts are each a card. *Show Markdown's marks* sat in Fonts, though
it is neither a font nor a size. **Remove this theme** removed the theme at once, with no way back.

## What it is now

- **A card for each part.** The theme's name and description, Fonts, Sizes and spacing, Colours, and Markdown, each a
  card as Settings › You's parts are; Undo, Redo, Revert and Save to a file… under them, as they act on the whole
  theme, and Remove this theme… under those. Settings no longer puts the editor in a card of its own.
- **`pref-card`, a common class** (feature-ui 0.6): a settings part as a card, as Settings draws its own, its first
  group, or the one under its heading, without the group's line above. A component drawing parts in Settings uses it
  rather than drawing its own boxes, so its cards follow Settings' and the theme's look.
- **Markdown last**, a section of its own after Colours: *Show Markdown's marks* and what it does.
- **Remove this theme… asks first**: *Remove the theme "…"? This can't be undone, though a copy saved as a file can be
  opened again with New theme….*, with **Remove theme** and Cancel. Removed, the editor is left and You is shown, the
  theme chooser on Kuraa's own where the theme was in use. Cancelled, the editor stays as it was.
