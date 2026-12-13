---
status: done
area: editor
---
# 0355 · Widths by Unicode's table

> Follows [0354](0354-one-copy-instead-of-several.md): the second review of the core (3 December 2026), §5's row on
> the kernel's East Asian width table (width.ts), which grid tables are drawn by (how many columns a character takes,
> as Pandoc counts them). The review: take get-east-asian-width, *"check against how pandoc counts grid-table
> columns first"*.

**Status: built.** The owner: *"start working through the rest of this all"*.

## Checked against Pandoc

Over every assigned character, the hand-made table and get-east-asian-width (1.7.0, Unicode's EastAsianWidth table)
disagreed on 8,711:

- **8,454 the table called one column and Unicode two**: Tangut, Nüshu, Khitan, the kana supplements, the Yijing
  hexagrams and trigrams, Tai Xuan Jing, coloured circles and squares (🟠), and others.
- **257 the table called two and Unicode one**: pictographs shown as text unless asked otherwise (🌡, 🖥, 👁), some
  circled numbers (㉈) and others.

Pandoc 3.14 was asked about both ends of each of the 48 ranges they fall in (86 characters), by reading a two-column grid table drawn
with the character as one column wide and as two: it agreed with get-east-asian-width on all 86, and so against the
hand-made table on every one. It counts a character of ambiguous width as one, as the library does by default, and a
combining mark or a zero-width space as none, as the kernel does.

## What changes

`charWidth` asks get-east-asian-width (Sindre Sorhus's, MIT, no dependencies of its own, kept to Unicode's releases),
which the kernel now names; the marks and spaces of no width stay the kernel's, as Pandoc counts them. A grid table
with any of those 8,711 characters is drawn as Pandoc reads it, where it was drawn one or more columns off.
