---
status: done
area: editor
---
# 0522 · Lettered lists, as Pandoc reads them

Adds to [0004](0004-oracle-known-differences.md) (what the parser reads that micromark does not) and
[0136](0136-what-a-review-of-the-whole-application-found.md) (escapes at the start of a line).

**Status: found by a review of the editor's libraries (2026-12-08), approved by the owner; built.**

## What was there

Pandoc's Markdown numbers a list by letters or Roman numerals too (its `fancy_lists` and `startnum`): `a)`, `(a)`,
`B.  ` (a capital and a period: two spaces after it), `i.`, `(iv)`, a number in two parentheses `(1)`, and `#.`. The
parser reads Markdown with micromark, which knows CommonMark's `1.` and `1)` only. So a file's

```markdown
a) first option
b) second option
```

was a paragraph in the editor, and a list to Pandoc: in every export, and to anyone reading the file. A paragraph
typed in the editor as `a) first option` was written as it was typed, and was a list in the export. Lists of `a.`
within a numbered list (the corpus's `reading-group-notes.md`) were lines of their item's paragraph. The schema's
ordered list kept its first number and its delimiter (`.` or `)`), no style.

## What is decided

**Both: such lines are read as the lists Pandoc reads, and a paragraph's line starting so is escaped.** The editor
shows what the file means to Pandoc, and writes what it shows.

- **Read as lists, their numbering kept.** The ordered list keeps a `style` (`decimal`, `lower-alpha`,
  `upper-alpha`, `lower-roman`, `upper-roman`, or `default` for `#.`) besides its first number (`order`) and its
  delimiter (`delim`: `.`, `)`, or `()` round the number), and is written back so (`c)`, `(iv)`, `B.  `, `#.`): a
  list read from a file and written afresh means to Pandoc what it did. Shown as HTML numbers it (`<ol type="a">`),
  as `1)` is shown `1.`. A list pasted as HTML keeps its `type`.
- **A marker as Pandoc reads one** (`listMarkers.ts`): one letter is a letter (`v.` the 22nd), but `i` and `I` are
  Roman numerals; more letters a Roman numeral or nothing (`ab)` is text); a single capital and a period wants two
  spaces or a tab after it (`B. Russell` is a sentence), but alone on its line it is an empty item (`A.` as a paragraph of
its own is a list to Pandoc, and now to the editor: two tests' placeholder paragraphs were renamed). An item goes on the list before it where Pandoc's does: the
  same delimiter, and its style the list's (`i` goes on a list of letters, `#` on any); else it starts a list (`i.`
  then `A.  `: two lists).
- **How micromark is made to read them**: each such marker is given to it as a number of the same length (`(a)` as
  `1) `, `iv.` as `22.`), every offset kept, so the list's structure is micromark's own (items, nesting, loose or
  tight, as for `1.`), and the marker's style is read from the text itself. A list's first item is given `1`, which
  may start a list under a line of text, as Pandoc starts one within an item; but not under a paragraph's line outside
  any item (`Foo` then `a) bar` is one paragraph to Pandoc). A list after another at its place that Pandoc would
  start anew is given the other delimiter, which starts a list to micromark. A marker micromark did not take for an
  item (a line of a paragraph, of code) is given back and the text read again, until each left is an item's: the text
  is never read with a marker it did not mean. Lines of one line's text (a definition's term, a span's inside) are not
  looked at. The text is read so only where such a marker starts a line.
- **Escaped where it is text.** A paragraph's line starting with such a marker is written escaped, as `1.` already
  was (`escapeLineStarts`): `a\) first option`, `\(a) …`, `iv\. …`, `\#. …`. So a paragraph typed `a) first option`
  stays a paragraph to Pandoc, and to the editor when it is read again.
- **Typing `a) ` makes no list** (as `1. ` does, 0008): it stays the text typed. A lettered list is made in the file,
  or by changing a numbered list's style, which nothing offers yet.

## Left as it was

- **Example lists** (`(@)`, `(@label)`): numbered across the document, referred to by their labels; still read as
  text. A labelled one was written escaped already (`\@`, a citation's escape), so it is text to Pandoc once edited;
  `(@)` alone is not escaped, and stays a list to Pandoc (0004).
- **A decimal item after a lettered list at its place** (`a) one`, a blank line, `1) two`): two lists to Pandoc, one to
  the editor, whose `1)` cannot be given another delimiter.
- **A first item under a paragraph's line within an item's lazy line** and other corners where Pandoc's rules for
  starting a list and CommonMark's differ, as they already did for `1.`.

The corpus has a file of these (`fixtures/corpus/fancy-lists.md`), read by the six format tests and the oracle
(Pandoc's own reading of the file and of the editor's writing of it), and `fancy-lists.test.ts` checks each marker.
