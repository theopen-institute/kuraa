---
status: done
area: interface
---
# 0648 · The room around the text, a theme's

> Adds to [0558](0558-a-page-for-writing.md)'s page (the room above and below a document's text) and to
> [0212](0212-theming.md)'s sizes a theme gives (theme contract 1.12).

**Status: accepted; built.** Asked for by the owner (2026-12-11): *"I like the large amount of whitespace we currently
create as part of the typography improvements, as it allows the focused text to be closer to the center. But, this
padding should be configurable in the theme."*

## What it was

0558 set the room around a document's text in the page's CSS, the same for every theme: about an eighth of the window
above it (12% of its height, kept between 48 and 140 px), so its first lines sit lower, nearer the window's middle; and
half the window below it, so its last line can be brought up to the middle.

## What is decided

**Two sizes of a theme's, a document's** (`doc-above`, `doc-below`; theme 1.12), each in hundredths of the window's
height, offered in the theme editor's Document sizes after paragraph spacing, as **Space above** and **Space below**:

| Size | Kuraa's own | A theme may give | Shown |
|---|---|---|---|
| `doc-above` | 12 | 0 to 40, in steps of 1 | *12% of the window*; *none* at 0 |
| `doc-below` | 50 | 25 to 90, in steps of 5 | *50% of the window* |

- **Above, in proportion.** Kuraa's own eighth stays as 0558 has it, kept between 48 and 140 px; another value scales
  that whole room by itself over 12 (24 is twice it, kept between 96 and 280 px), so a small window and a large one
  keep the same proportion as before. Whatever the value, the text's top still clears what floats over the document's
  top (Back and Forward, the ⋯: `--page-top-clear`), so 0 is as close as the page lets it come, not under them.
  Where the formatting bar is over the page, the room under it scales the same way.
- **Below, at least a quarter.** While one types, the line being written is kept out of the window's bottom quarter
  (0558, `caretPlace.ts`); with less than a quarter below the text, the last lines could not be. The Source view has
  the same room below as the rich view.
- **The same in light and dark**, as a theme's other sizes. *Kuraa Sans* and *Kuraa Draft* keep Kuraa's own.
- The editor's column of values is 17 characters wide (13 before), so *24% of the window* fits and every size's
  slider stays as wide as the others.
- Not the room beside the text: that is what is left of the pane around the column (`doc-measure`), at least 24 px.

## Checks

`theme.test.ts` already holds the page's own sizes to style.css's, the two new ones among them; the theme editor shows
each of the theme's sizes, so these two with no change of its own. The JSON Schema for a theme's authors
(`theme.schema.json`) and the kits' declarations (`compat/`) are made anew.
