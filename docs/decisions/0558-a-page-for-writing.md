---
status: done
area: interface
changes: [0274, 0302]
---
# 0558 · A page for writing: Literata, sizes from the text, the caret's line kept

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0567](0567-kuraa-default-in-recursive-and-literata.md), [0820](0820-kuraa-serif.md), [0902](0902-a-testers-fifth-round-third-quick-batch.md), [0920](0920-a-testers-sixth-round.md) and [1005](1005-the-iphones-reports-of-21-december.md).
<!-- /made -->

> Revises [0274](0274-typography-for-writing.md) (the default face, sizes and headings) and
> [0302](0302-light-or-dark-chosen-fonts-the-themes.md) (the themes Kuraa offers); adds to
> [0212](0212-theming.md) (a theme's sizes and the editor's sliders) and [0120](0120-composition-mode.md) (where the
> line being written sits).

**Status: asked for by the owner (2026-12-09); built.** The owner gave a brief, *Writing typography: default theme and
theme panel*, and asked for as much of it as could be done. Most of it was Kuraa's already (below). Asked four
questions, the owner answered:

1. The default face (Literata in the brief; IBM Plex Mono, 0274): *"Switch to Literata."*
2. The brief's three presets, as themes that come with the app: *"Ship three themes."*
3. Typewriter scrolling outside composition mode: kept to composition mode (0120); in other editing, the line being
   written is kept out of the window's bottom quarter.
4. A 2 px caret of Kuraa's own drawing: no; the browser's own, in the accent colour.

## What Kuraa already had

The column in characters, measured in the face shown (better than the brief's width factor, calibrated once per face:
0274 §2); lines broken one at a time, unjustified, not hyphenated (0420, 0450); no ligatures (0080); true bold and
italic in each face, checked by the faces test (0274 §7); smart punctuation stored as typed, never in code, undone at
once (0274 §4); light, dark or the system's (0302); a theme as plain, versioned data, saved as it changes with Undo
(0405); an unreadable theme refused, never shown (0196).

## What is decided

**Literata, 18 px, 66 characters, 1.6.** A document's text is in Literata, a serif made for long reading on screens,
its fallbacks Charter, Iowan Old Style, Palatino and Georgia; its code stays in IBM Plex Mono. 18 px, larger than a
reader's page, as a writer sits back; line spacing 1.6, room for the caret, a selection and spell checking's lines; the
column 66 characters. Measured on the long test document at 1,400 px: lines of 61 characters at the median, 66 at the
90th percentile, 72 at the most, inside the brief's 60 to 72. The page's first guess at Literata's letter width, until
it measures it, is 0.47 of its size (measured 0.468).

**Paragraph spacing, a theme's size** (`doc-paragraph`, theme 1.10): the space between paragraphs, in em of the text,
0.75 by default, 0.5 to 1; no first line indented. Offered in the theme editor beside line spacing.

**Everything in em of the text**, so one size scales the page:

| Element | As set |
|---|---|
| Heading 1 | 1.5 em, bold, line spacing 1.25, 2 em above, 0.5 em below |
| Heading 2 | 1.25 em, bold, line spacing 1.3, 1.75 em above, 0.4 em below |
| Heading 3 | 1 em, bold, 1.5 em above, 0.25 em below |
| Headings 4 to 6 | 1 em, italic, as heading 3 |
| A heading after a heading | 0.5 em above |
| Lists | indented 1.5 em, markers in the muted colour, 0.25 em between items |
| Quotations | indented 1.5 em by a 2 px rule in the muted colour; upright, in the text's colour |
| Inline code | 0.9 em on the code tint |
| Code blocks | 0.85 em, line spacing 1.5 (a block of the page's code component); Markdown's `pre` 1 em padding |
| A rule | short (4 em), centred, muted, 2 em above and below |
| Tables | 0.9 em, rules between rows only, cells set to their tops, headers in the text's face |
| Links | the text's colour, a thin underline in the accent; never bold |

Each heading's excess over the text is still scaled by the theme's `doc-headings` (0196, step 13); its space is in em
of the text whatever its own size. The document's title stays as 0274 has it.

**The caret in the accent colour**, and a selection tinted with it (22%). Its width and blinking are the browser's:
drawing a caret of Kuraa's own would put at risk input methods, right-to-left text and others' carets (0436).

**The page**: about an eighth of the window above the text (12% of its height, 48 to 140 px), half of it below, so the
last line can be brought up to the window's middle; at least 24 px beside it where the pane is narrower than the
column. The Source view has the same room below and beside.

**The line being written** (`caretPlace.ts`, a plugin of the editor's):

- While one types, it is never let into the window's bottom quarter: the page scrolls it up to there. A click never
  scrolls. Composition mode's typewriter scrolling (0120) still holds it at 45%.
- Nothing but one's own typing moves it. Laid out anew, by a theme's size, spacing, line length or face, a window or
  pane resized, a picture loaded or someone else's change above it, the line keeps its height on the screen, its place
  followed through each change; out of sight, the line at the top of the window keeps its place instead. Tried in
  the app: across line spacing 1.8 and 1.4, sizes 22 and 15 px, a 52-character column and 1 em between paragraphs, the
  line stayed at the same pixel.
- The browser's own scroll anchoring is off on the editor's scroller (`overflow-anchor: none`): it kept an element of
  its own choosing in place, so the line being written moved by the change of spacing between them (23 px for line
  spacing 1.6 to 1.8). WebKit, the desktop app on macOS, has no scroll anchoring; the plugin works the same there.

**Contrast**: a theme's text on the page (`bg`, `panel`, `surface`) at least 7:1; on a tint (`selected`, `code-bg`),
muted text and warnings at least 4.5:1; the accent, a control, 3:1, as before.

**Three themes, chosen in Settings › You › Theme** as any theme is, no section added: *Kuraa's own* (Literata, 18 px,
66 characters), *Kuraa Sans* (Inter, 17 px, 66, 1.6) and *Kuraa Draft* (IBM Plex Mono, 17 px, 64, 1.65: the page as it
was before this record, a typewriter's, which reads as a draft). Each a document's face and sizes over the app's
colours; each with a line saying what it is. Kept as `{ from: 'kuraa', id }` with the theme (your settings take
`kuraa` beside `host` and `own`), and always shown as Kuraa has them now. *Edit a copy…* makes one of your own from one.

**The theme editor's sliders** offer a document's text from 15 to 24 px and its line spacing from 1.4 to 1.8, where a
page of writing reads well (`offered`, `offeredRange`); a theme from a file may still give any value the theme
contract takes (13 to 28 px, 1.2 to 2.2), so no theme taken before is refused now. Each slider says its value in
plain units (*0.75 em*), and a double click puts it back to Kuraa's own, as its button does.

## Left as it was

- **Synthesized bold and italic are not turned off.** The brief would turn them off so a missing file shows; but the
  scripts Kuraa's faces lack (Chinese, Japanese, Arabic, the Indic scripts) are drawn in the system's fonts, many with
  no italic, which would then have none (0274's graceful tiers). The faces test asks the built app for each face in
  each style instead.
- **A panel of its own.** The theme editor (0555's three sections) is it: changes shown on the open document at once,
  saved as they change (0405), Undo, Redo and Revert. Its colours, fonts by name and fonts brought stay, as it makes
  themes for others too (0196).
- **Hyphenation, alignment, letter spacing** stay fixed (0420, 0450).
- **Typewriter scrolling** stays composition mode's (0120), on there by default.

## Checks

`typography.spec.ts`: the column holds 58 to 70 characters at its 90th percentile in each face at 13 and 28 px; a
second-level heading 1.25 times the text, a third its size; the title and Source view in Literata. `themes.spec.ts`:
Literata the default, and the theme editor starting from it. `theme.test.ts`: 7:1 for text on the page, 4.5:1 on code.
`faces.test.ts`: the default faces' lists are the page's.
