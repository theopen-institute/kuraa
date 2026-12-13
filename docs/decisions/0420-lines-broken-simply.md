---
status: done
area: editor
changes: [0274]
---
# 0420 · Lines broken simply

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0450](0450-no-hyphenation-on-screen.md).
<!-- /made -->

> Changes [0274](0274-typography-for-writing.md) (typography for writing), step 3's *Lines evened*.

**Status: built.** The owner: *"As I type, a line will break, but as words fill up the next line some of those words
will hop back up to join the previous line. … Linebreaking should be simple, not clever."*

## Why the words moved

0274 gave paragraphs and list items `text-wrap: pretty` and headings `text-wrap: balance`. Both look at more than one
line before breaking any: `pretty` avoids a short last line by taking a word down from the line above it, and gives it
back once the last line has grown long enough; `balance` makes a heading's lines about the same length, so every word
typed in a heading could move all its breaks. WebKit, which the desktop app on macOS runs on, evens the whole
paragraph, not only its last lines as Chromium does, so a line anywhere in the paragraph one is typing could change.
Finished text reads a little better for it; text being written jumps.

## What changed

**Lines are broken one at a time** (`text-wrap: wrap`, the browser's ordinary way): each line takes as many words as
fit, and the next word starts the next line. A line once broken stays as it is while one types after it; only the
word being typed moves, down to the next line, when it no longer fits. Headings too. In the editor and in the
read-only views alike, so a document breaks the same way wherever it is shown at the same width.

Hyphenation (`hyphens: auto`) is kept, as 0274 has it. It can still move part of the word being typed: a long word
that went down to the next line may, once it has six letters, be broken and its first part go back up to the line
before. Only that word, and only once; turning hyphenation off while writing is a choice left to the owner. They made it: [0450](0450-no-hyphenation-on-screen.md), no hyphenation on screen.

The rest of 0274's step 3 stands.
