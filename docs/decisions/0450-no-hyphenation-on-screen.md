---
status: done
area: editor
changes: [0274, 0420]
---
# 0450 · No hyphenation on screen

> Changes [0274](0274-typography-for-writing.md) (typography for writing), step 3, and [0420](0420-lines-broken-simply.md)
> (lines broken simply), which kept hyphenation and left turning it off while writing to the owner. The owner
> (2026-12-06): *"turn off hyphenation while typing too"*.

**Status: decided by the owner; built.**

## Why

0420 broke lines one at a time, so a line once broken stays as it is while one types after it. Hyphenation
(`hyphens: auto`) was the one thing left that moved text back up: a long word that went down to the next line was, once
it had six letters, broken by the language's rules and its first part put back on the line before. While the word is
being typed, that part jumps up and down.

## What changed

**Words are not hyphenated on screen** (`hyphens: manual`), in the editor and the read-only views alike, so a document
still breaks the same way wherever it is shown at the same width. A word that does not fit on a line goes whole to the
next one.

- A soft hyphen typed in a word (U+00AD) is still a place it may break, as `manual` has it.
- Justified text (the `text-justify` class, [0439](0439-text-colour-and-alignment-by-named-classes.md)) still hyphenates, a word only
  well inside it (six letters at least, three each side): justified lines without it open wide gaps, and justifying is
  the writer's own choice for that text.
- The document's language still sets spell checking, line breaking (Japanese by phrase) and spacing between scripts,
  as 0274 has it.
- Compiled output is not changed: Pandoc's formats hyphenate by the header's `lang`, as before.
