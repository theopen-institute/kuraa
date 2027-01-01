---
status: done
area: interface
---
# 0481 · A list's number takes its item's look

**Status: asked for by the owner (2026-12-07); built.**

The owner, of a numbered list whose second item is all bold: *"“Bold” or “Italics” should effect the number in a
numbered list."* The editor drew every number plain, as a browser does: the "2." of `2. **And this**` beside a bold
line looked like a mistake. Word, Google Docs and Pages draw it bold.

## Decided

- **The whole of the item's first line, not a part.** Where every word of a list item's first paragraph is bold,
  its number (or bullet) is drawn bold; italic, italic; both, both. A word or two of it bold leaves the number as
  it is, as in a word processor: bolding one word should not change the number. Spaces between marked words count
  for nothing (`**And** **this**` is all bold); a nested item takes its own words' look, not its parent's
  (`editor/markers.ts`, a decoration on the item, as ProseMirror keeps an item's element while its words change).
- **Only drawn.** Markdown has no bold number: the file keeps `2. **And this**` as written, and reads the same in
  any other editor.

## Not decided

- **Exports.** Pandoc's HTML, PDF and Word draw the number plain still. Matching would take a filter marking such
  items (and, for Word, the numbering's own run properties); left until it is asked for. *Decided against in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*
