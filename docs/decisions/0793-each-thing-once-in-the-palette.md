---
status: done
area: interface
changes: [0114, 0529]
---
# 0793 · Each thing once in the palette

**Status: built.** The owner asked why the command palette offered both **Read Aloud** and **Reading aloud**, then
whether other surfaces were offered twice. Three were:

- **Reading aloud** was the read-aloud player's own command, beside **Read Aloud** (⌥⌘R). The player opens and closes
  with the reading, so it is no longer a command: opened by the reader alone.
- **Export…** was a second command for Preview's panel, beside **Export** (⇧⌘R, [0114](0114-export-is-the-one-item.md)).
  It stays on the document's ⋯ menu as it was (it opens the panel at its formats), no longer a command of its own: the
  palette offers the panel once, as **Export**.
- **Export**, Compile's panel ([0529](0529-compile-is-export.md)), was named as the document's is. As a command, and as a
  screen reader says it, it is now **Export a book**. The menus' **Export…** on a folder and at the top level, and the
  panel's heading and button, still say Export, as 0529 has them.

A surface given `opens` is a command named by its label; one opened only by its own feature is given none.
