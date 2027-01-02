---
status: done
area: editor
changes: [0194]
---
# 0439 · Text colour, background and alignment: named classes on Pandoc's spans and divs

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1115](1115-ten-more-open-questions-books-fields-and-gestures.md) and [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).
<!-- /made -->

> Asked by the owner (2026-12-06): *"The key to markdown's design is that it is descriptive, not presentational. That
> said, there are sometimes good reasons to add presentational design. Without altering markdown, is there a way to do
> this? Specifically, to get started, I'd like text color, text background color, and text alignment."* Then, offered
> raw CSS (`style="…"`) or named classes: *"Let's use named classes."*

**Status: decided by the owner; built.**

## What was there

Pandoc's Markdown already has attributes on a span, `[words]{.class key=value}`, and on a block, a fenced div
(`::: {.class}` … `:::`). Kuraa read and kept both: columns are divs (0130), Zotero's highlights come in as spans with
their colour in a `style` (0177), Obsidian's `==highlight==` is imported as `[words]{.mark}` (0197). Nothing in the
editor made them for colour or alignment, and a span holding any other formatting (`[**a** b]{.x}`) was read as raw
source, not as a span.

## The convention: named classes, from what exists

There is no Markdown standard for this. Pandoc gives meaning to three span classes in every format (`.smallcaps`,
`.underline`, `.mark`), none of them a colour or an alignment. What was weighed:

| | Alignment | Colour |
|---|---|---|
| AsciiDoc | `text-left`, `text-center`, `text-right`, `text-justify`, built in | `red`, `red-background` (the old HTML colour names), now deprecated in favour of a writer's own meaningful names |
| Bootstrap 5 | `text-start`, `text-center`, `text-end` | by purpose: `text-danger`, `bg-warning` |
| Tailwind | `text-left`, `text-center`, `text-right`, `text-justify` | `text-red-600`, `bg-yellow-100` |
| Notion | (none) | nine colours, each as text or background |
| Quarto | (none) | none: `style="color: …"`, translated into Typst since 1.5 |

Chosen:

- **Alignment: `.text-left`, `.text-center`, `.text-right`, `.text-justify`**, on a fenced div (or a heading's
  attributes, `# Title {.text-center}`): AsciiDoc's, Tailwind's and Bootstrap 4's alike, so the most widely read.
  Left and right, not start and end: what writers think in, and what a bar shows. The editor writes a div with one
  class as a bare word, as Pandoc allows (`::: text-center`).
- **Colour: Notion's nine colours, `gray`, `brown`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`, `red`;
  `.red` for the text's colour and `.red-background` for its background** (AsciiDoc's old form), on a span, or on a
  div for a whole passage. The file reads as what it says (`[words]{.yellow-background}`), and the palette is one
  writers know.
- **What each looks like is the theme's**, light and dark (below), not the file's: AsciiDoc's reason for deprecating
  colour names was that they say how, not what; here "red" stays legible on a dark page because the theme decides the
  red. Names by purpose (`.warning`) could be added the same way later.
- **Raw CSS stays readable but is not what Kuraa writes.** A `style="…"` a file or an import already has is kept as it
  was, as before.

Other Markdown tools (GitHub, Obsidian, most previewers) show the braces and colons as they are: the text stays
readable there, not coloured. Columns and image sizes are so already.

## In the editor

- **Shown as they will look**: a span's and a div's classes are drawn on the page (`data-classes`), coloured and
  aligned by the editor's CSS from the theme's colours. Pandoc's `.mark` is drawn as a yellow highlight too.
- **The formatting bar** (0315, 0396) has two more buttons, after the marks: **Colour** and **Alignment**. Each opens a
  small menu at the selection, as a table's does (0159): Colour has a row of text colours (the text's own first) and a
  row of backgrounds (none first), each a swatch named for screen readers and in its tooltip; Alignment has Left,
  Centre, Right and Justified, the one in effect ticked.
- **A colour is set over the selection** (with nothing selected, on what is typed next, as bold is). It is a class of
  the span the text is in: added to a span's other classes and attributes (a highlight's `data-annotation` stays),
  replacing the colour of its kind that was there, and the span gone where nothing is left in it.
- **An alignment is set on the paragraphs selected**: the aligned div they are all in changes its class; else they are
  put in a new one (`::: text-center`). The text's own alignment (Left in a left-to-right document, Right in a
  right-to-left one) takes the class away, and the div with it where it said nothing else.
- **A span may hold formatting**: `[**bold** and *italic*]{.red}` is read as a span over emphasis (its inside parsed
  as one paragraph's text), where before it was raw source. A span inside a span is still raw source: one span mark
  holds all of a stretch's classes.

## The document's classes and the seal (0426)

The named classes are the document's own, written by its author in the file (`.red`, `.text-center`), not class names
format-pandoc draws: they are never put on the page as classes, only in a span's, a div's or a heading's
`data-classes` attribute, and format-pandoc's styles select them by that attribute under one of its own classes
(`.format-pandoc-div[data-classes~="text-center"]`). So they need no `format-pandoc-` prefix, and component-test's class
check (0426 §3: every selector names one of the component's own classes) needs no list of a format's document classes
allowed bare: nothing on the page is styled by a bare `.red`, and an author's class can never collide with the app's.

As first built, a heading's alignment was selected as `.ProseMirror h1[data-classes~="text-center"]` (and so on to
`h6`), which names none of format-pandoc's classes, and the seal's check refused it (component-test's sealed test, on
main after 7545644d). Candidate 0.24.1 (f8bf76ba) gave a heading with attributes format-pandoc's own class,
`format-pandoc-heading`, and selected it as the div is selected; that is the rule above, kept, rather than an allowed
list, which would have let a format style the page's bare classes.

## Themes: 1.8

`kuraa.theme` 1.8 adds 18 colours, `text-<colour>` and `bg-<colour>` for each of the nine, light and dark, in the theme
editor's new group **Text colours**. Kuraa's own: text colours dark enough on the page (at least 4.5 : 1 on `bg`),
backgrounds pale (light) or deep (dark) enough for the text on them. The legibility check (0044) asks that each text
colour stands out from the page (3 : 1, as the accent) and the text from each background (4.5 : 1). A host that knows
1.7 refuses a 1.8 theme, as ever.

## Exports

The renderer (`packages/render-pandoc/src/looks.ts`) changes pandoc's tree before it writes the format, as 0130 did for
images and columns. Exports are not themed: they take Kuraa's light colours, as paper is light.

| Format | Colours | Alignment |
|---|---|---|
| HTML, EPUB | an inline `style` on the span or div (`color`, `background-color`), its classes kept | `text-align` on the div |
| PDF (Typst) | `#text(fill: …)[…]` and `#highlight(fill: …)[…]` around a span's text; on a div, `#set text(fill: …)` and a `#block(fill: …)` | `#align(…)[…]`; justified, `#set par(justify: true)` |
| Word | a character style for each span's colours (**Red Text**, **Yellow Background**, **Red Text, Yellow Background**), given its colour and shading in `styles.xml` after pandoc makes it; a div's colours on each of its paragraphs' text | a paragraph style for each (**Text Left**, **Text Centre**, **Text Right**, **Text Justified**) on each paragraph of the div; a heading's alignment, its own or its div's, on the heading's paragraph itself (`w:jc`), its Heading style kept; lists and tables in it keep their own |

A heading's alignment in Word was at first left out (found by the review after 0.24.0): pandoc gives a heading its
**Heading N** style whatever it asks for (a `custom-style` on a heading is not read) and whatever div it is in, so
neither `# Title {.text-center}` nor a heading the Alignment menu put in `::: text-center` was aligned, though HTML and
PDF had both. Now the renderer marks an aligned heading for Word (a comment in its text, `<!--kuraa-align:center-->`),
and after pandoc writes the file it puts the alignment on that heading's own paragraph (`w:jc`, after its style) and
takes the mark out (`lookWordHeadings`). The heading keeps its style, so Word's outline, its contents and pandoc's
numbering stay as they were; the alignment is the paragraph's own, as Word does when a heading is centred by hand.

## Imports

Notion's text colours and backgrounds (`highlight-red`, `highlight-red_background`; its `teal` is green) become
these classes, where before only backgrounds were kept, as highlights (0194). Obsidian's `==highlight==` stays
`[…]{.mark}`.

## Not now

- Any colour (a picker). *Decided against: a fixed colour does not follow the theme, so it is unreadable in light or in
  dark ([1115](1115-ten-more-open-questions-books-fields-and-gestures.md)).*
- Names by purpose, sizes or fonts for a passage, Notion's block colours, a key for either menu. *Done in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md): a key for each menu (block colours in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md)); decided against: names, sizes and fonts.*
