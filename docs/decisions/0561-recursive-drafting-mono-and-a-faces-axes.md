---
status: done
area: interface
---
# 0561 · Recursive and Drafting Mono, and a face's axes set by a theme

> Adds to [0274](0274-typography-for-writing.md) (the faces Kuraa bundles, step 8) and [0212](0212-theming.md) (what a
> theme gives, and the theme editor); theme contract 1.11.

**Status: asked for by the owner (2026-12-09); built.** The owner: *"Can you include the font "Recursive", along with
settings for its variable axes?"* And, while it was being built: *"Also add "Drafting Mono" as an option."* Once it
was merged: *"How about DM mono. Can we add that font choice too?"* (below).

## What was there

Kuraa bundled eleven faces (0274, 0558), five of them variable, chosen by name for each of a theme's fonts. A theme
could name a face but not set anything about it: a variable face was drawn at its defaults, its weight the page's.

## What it is now

- **Two more faces.** **Recursive** (Arrow Type), a variable sans serif with five axes: weight (300 to 1000), slant,
  casual (linear to casual letters), cursive (whether its letters take their cursive forms) and monospace. Offered
  twice, as its makers name it: **Recursive** among the sans serifs and **Recursive Mono** among the monospaced faces,
  one family whose monospace axis is 0 or 1. From Fontsource (`@fontsource-variable/recursive`, `full.css`: every axis,
  one file for each writing system). **Drafting Mono** (Indestructible Type), a monospaced face after the lettering of
  technical drawings, variable in weight (100 to 700), upright and italic. No package carries it, so
  `scripts/fonts.mjs` takes its makers' own WOFF2 files from their repository at a commit, each checked against its
  checksum, a fourth kind of source. Both under the SIL Open Font License, neither reserving its name; both thanked in
  Settings' acknowledgments.
- **A theme sets a face's axes** (`axes`, theme 1.11), for each of its fonts:
  `{ "serif": { "CASL": 1, "wght": 380 }, "mono": { "MONO": 1 } }`.
  - *A face's own axes*, whose tags are four capitals (`CASL`, `CRSV`, `MONO`), are set as the page draws that font
    (`font-variation-settings`), and ignored by a font without them. Each between −1000 and 1000, at most eight a font.
  - *Its weight* (`wght`) is set as the text's weight, not as an axis, so that bold stays bolder: a document's text's
    (`serif`), its headings' (`title`, bold where not set) and its code blocks' (`mono`; code in a line keeps the
    weight of the text around it). Not the interface's, whose weights are its own.
  - *Not slant or italic*, which are a document's italics (Recursive's slant is how its italics are drawn, with its
    cursive forms where cursive is left at its own), *nor width or optical size*, which the page sets as it draws. The
    check refuses them.
  - A title drawn in the text's face is drawn with the text's axes; in a face of its own, with its own or none.
- **The theme editor** shows, under each font, a slider for each axis of the face of Kuraa's chosen for it, as a size's
  slider is: its value, double-click or **Kuraa's** to put it back to the face's own. The weight is offered from 300 to
  700 (headings from 400), where text still reads well and bold is still bolder; a theme may give any weight from 1 to
  1000. Choosing Recursive Mono sets monospace to 1, Recursive to 0; another face drops the axes. The other variable
  faces (Literata, Source Serif 4, Newsreader, Inter) offer their weight too, as it comes with the same rule.
- **Wherever the page draws a font, it draws it with that font's axes.** A rule's `font:` shorthand resets
  `font-variation-settings` to `normal` (as browsers do), so every rule that draws in `var(--serif)`, `var(--mono)` or
  `var(--font)` says the font's axes after it (`--serif-axes`, `--mono-axes`, `--font-axes`). The measure of a
  document's line (`--doc-char`, 0274) is taken with the text's axes and weight, as monospace and weight change how
  wide its letters are.

## DM Mono, added after

**DM Mono** (Colophon Foundry, for DeepMind), a monospaced face among the others, from Fontsource
(`@fontsource/dm-mono`; OFL, no name reserved). Not variable, so no sliders. It has no bold: its medium (500) is its
heaviest, so its rule takes in `500 700` and bold text is drawn in the medium its makers drew, never thickened by the
browser (`bold` in `scripts/fonts.mjs`). Its light (300) is left out, as no font of a theme asks for it.

## Left as it is

- **A font a theme brings as a file** has no sliders: its axes are not read from the file. A theme may still set axes
  for it by hand, as for any font.
- **Code blocks** (CodeMirror) are drawn in the system's monospaced font, as before; a document's code in a line,
  code outputs and the interface's code are in the theme's.
