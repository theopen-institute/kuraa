---
status: done
area: interface
changes: [0558]
---
# 0567 · Kuraa Default in Recursive and Literata

> Revises [0558](0558-a-page-for-writing.md)'s default faces and adds to [0274](0274-typography-for-writing.md) step 8 and
> [0561](0561-recursive-drafting-mono-and-a-faces-axes.md): Kuraa Default's faces are those of the owner's theme "Demo".
> The interface is in Inter, a document's text in Recursive with settings of its own, and its title and headings in
> Literata. A theme naming a face for its text and none for its title still has its title in the text's.

**Status: asked for by the owner (2026-12-09); built.** The owner: *"Can you see the settings I have for the theme
called 'Demo'? Let's make those the Kuraa default."*

## What was there

Kuraa Default drew a document's text, title and headings in Literata (0558), its code in Plex Mono, and the interface in
the system's face. Its title followed the text: the page's `--title` was `var(--serif)`, so a theme naming a text face
and no title face had its title in that face too.

The owner's Demo (kept with their settings, `themes/own-8hlxv32s/theme.json`) gives fonts and nothing else:

```json
{
  "label": "Demo",
  "fonts": {
    "font": "'Kuraa Face Inter', system-ui, -apple-system, 'Segoe UI', sans-serif",
    "serif": "'Kuraa Face Recursive', ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
    "title": "'Kuraa Face Literata', Charter, 'Iowan Old Style', 'Palatino Linotype', Georgia, serif"
  },
  "axes": { "serif": { "MONO": 0.25, "wght": 360, "CASL": 0, "CRSV": 0.5 } }
}
```

## What it is now

- **Kuraa Default is Demo's faces** (style.css, theme-kit's `DEFAULT_FONTS` and `DEFAULT_AXES`):
  - the interface in Inter;
  - a document's text in Recursive, a quarter monospaced, not casual, cursive in italics alone, at weight 360;
  - its title and headings in Literata, bold as before;
  - its code in Plex Mono.

  Its colours and sizes are as they were, since Demo gives none.
- **A theme's title still follows its text.** A theme that names a face for a document's text and none for its title has
  its title in the text's face and settings (theme-kit's `themeTokens` writes `--title: var(--serif)` and
  `--title-axes: var(--serif-axes)`; `themeFonts` does the same for the editor's preview). Without this, every such
  theme, Kuraa Sans and Kuraa Draft among them, would have had its titles turn to Literata. A theme naming neither has
  Kuraa Default's: Literata.
- **Recursive's settings stay with Recursive.** A theme that names another face for the text and no settings for it
  draws that face as it is, at weight 400 (`--serif-axes: normal`, `--serif-weight: 400`), not at Kuraa Default's 360.
- **The editor follows.** The app's own words left unset now show as Inter. **The system's** writes the system's face
  out, as an unset value no longer means it. A title left unset shows as Literata, or as **As a document's text** where
  the theme names a text face. That choice, made on a theme naming none, writes Recursive and its settings out. A font
  left as Kuraa Default's shows Kuraa Default's settings on its sliders and in its sample.
- **Its description** in the theme list: *"A document in Recursive, a little monospaced, its titles in Literata; the app
  in Inter."*

## Why

- The owner chose these faces by setting them up as a theme and looking at them. Making them the default carries that
  over without a theme of one's own. Demo stays in the owner's themes, and is now Kuraa Default with nothing changed.
- A theme's file means what it meant before. "No title font" was "the title in the text's face" (0274 step 8), and
  themes were made with it. Changing the default must not change how they look, so the core writes the text's face out
  for them.
