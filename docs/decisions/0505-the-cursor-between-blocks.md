---
status: done
area: editor
---
# 0505 · The cursor between blocks

> Asked by the owner (2026-12-08): *"It's awkward to exit a table at the very end of a document. Most people won't know
> that you need to click cmd-enter. Make clicking below a table in a markdown doc insert a new line"*, then: *"It also
> needs to be possible to put the cursor somewhere if there are two tables/blocks in a row, so new lines between them can
> be inserted."*

**Status: asked for by the owner; built.** It adds to [0159](0159-tables-on-prosemirror-tables.md)'s tables (their
arrows) and to the editor's clicks in its empty space (a document ending with a code block, already, started a new
paragraph there).

## Decided

- **Below a document that ends with a table**, a click starts a new paragraph there, as below one that ends with a code
  block. It no longer puts the cursor in the table's last cell, which only ⌘↩ (**Leave a code block or table**) left.
  The rule is the editor's, for any format: the end of the text is not somewhere to type when it is in code or in an
  isolating node (a table's cell). An empty paragraph made so and left empty writes nothing, as before.
- **The cursor between two blocks it can't be in**, ProseMirror's gap cursor
  ([prosemirror-gapcursor](https://github.com/ProseMirror/prosemirror-gapcursor)): between two tables, two code blocks,
  a table and a code block, a rule and either, two `:::` divs, and before or after one that starts or ends the document.
  A click in the space between them puts it there, a short blinking line; so do the arrows, from a table's last row
  down (first row up, its last or first cell sideways) and from a code block's last line down (first line up). Typing
  there, or Enter, starts a paragraph between them. Where text is next, the arrows go into it as before, and a code
  block that starts or ends the document still makes a paragraph at once when the arrows leave it.
- **Which blocks**: a table and a rule, as the library has them (isolating, a leaf); Pandoc's code blocks, display math,
  raw blocks and R Markdown's chunks, and `:::` divs (columns among them), by the node option `createGapCursor` in their
  schema. Not inside a table: its rows and the table itself say no (`allowGapCursor: false`). Lists and quotations are
  left as they were: Enter on an empty line leaves them.
- **⌘↩ out of a table** into a code block that follows it makes a paragraph between them, as it does before another
  table, instead of going into the code.
