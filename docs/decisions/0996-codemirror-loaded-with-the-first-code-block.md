---
status: done
area: interface
changes: [0910]
---
# 0996 · CodeMirror loaded with the first code block, not before the files show

> Carries on [0910](0910-the-first-screen-loads-less.md), whose Later said that the shared modules were all read before
> the files showed, CodeMirror's among them. The shared modules ([0196](0196-components-from-elsewhere.md), step 6) stay
> as they are: the same names in the import map; what changes is when the page first imports them.

**Status: built (2026-12-21).**

## Where it stood

The text editor imported CodeMirror at its start: its code blocks' editor, the languages' list and highlighter, the
Source view, a past version's source and a source file's highlighting, and format-pandoc's page half its Source view's
look. So the page read CodeMirror's and Lezer's shared modules (313 kB) and what the app carried of it (its commands,
search, the languages' list) before its code ran, whether the document had a code block or not.

## What is decided

1. **CodeMirror is loaded when it is first wanted**: by the first code block shown, a source file highlighted, the
   Source view, or a past version's source (`codemirrorLater.ts` loads `codemirror.ts`, which holds what the editor
   draws with it). A document with none of these is shown without it.
2. **Until it has come, a code block is its plain text**, its lines numbered, in CodeMirror's face, spacing and gutter,
   so the block keeps its height as CodeMirror takes its place: measured, not a pixel moved. A press on it puts the
   caret there once CodeMirror has come; a block just made by typing ``` takes what is typed meanwhile (printable keys,
   Enter, Backspace) into the document. A source file is shown unhighlighted until then, as it was while its language
   loaded (0336); the Source view and a past version's source wait for it and their look, and show as before.
3. **Where a document can be changed, CodeMirror is loaded two seconds after it is shown, as the page is idle**: after
   the files and the text, and in time for a code block typed or the Source view asked for.
4. **A format's Source view look may be a promise of it** (format-kit's `FormatPage.source`, format-pandoc's
   `format-pandoc.page`): format-pandoc's imports its CodeMirror code as it is asked. An `Extension` given as before is
   taken as before.
5. **format-pandoc's and annotations' contracts stay at the start.** format-pandoc's page half gives the Markdown type
   (its parsing, its editor module) as it is defined, and the first screen's document needs it; comments and coding give
   their editor plugins at once from annotations' contract. Loading these later would delay the document's text, and
   would need the kits' points given as promises: not this record's.

## What it gave

Measured on the built page, served by a local host (the 0981 marks, a document reopened over a reload, the cache off;
medians):

| | before | after |
| --- | --- | --- |
| Read before the files show | 148 requests, 4.33 MB | 145 requests, 3.95 MB |
| CodeMirror's shared modules before the files show | 5 | 0 |
| The page's own first script | 1.39 MB | 1.33 MB |
| Slow line (300 ms, 1.6 Mbit/s): files shown | 23.2 s | 21.3 s |
| Slow line: the editor ready | 24.8 s | 22.9 s |

On this computer's own line the steps are as they were (files at about 0.15 s, the editor at 0.19 s): too quick to tell.
A document with a code block asks for CodeMirror as its editor is made, after the files show.
