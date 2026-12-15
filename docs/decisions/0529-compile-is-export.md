---
status: done
area: render
---
# 0529 · Compile is Export

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0796](0796-each-thing-once-in-the-palette.md).
<!-- /made -->

> Asked by the owner (2026-12-08), of the workspace menu (▾ beside ＋): *"Is this really "compile"? Would "Export" be
> a better word?"*. Told that it makes a folder's (or the whole workspace's) documents one book, saved as Word, PDF,
> HTML or EPUB, and that a document's ⋯ menu already says **Export…** for a document: *"Just export is fine. Move it
> below "Import..." in the workspace dropdown menu"*.

**Status: built.** Renames what people see of [0093](0093-order-and-compile-over-folders.md)'s Compile, as
[0114](0114-export-is-the-one-item.md) did for Preview.

## What is decided

- **Export… on a folder's menu, and the top level's** (▾ beside ＋), where Compile… was. Export… is then one word
  everywhere, saying what it does to what it is on: on a document (its ⋯ menu, 0114) that document, on a folder that
  folder made one book, at the top level the whole workspace. "Compile" is a programmer's word and another writing
  app's; it said nothing a writer would not have to learn.
- **The panel says Export**: its heading *Export “Folder”* (or *Export the whole workspace*), its button **Export**
  (*Exporting…*), and its marks in the file tree *Left out of Export*, *No heading in Export*, *Exported as “…”*. The
  history's words for its changes say Export too (*Leave research in novel/ out of Export*). The component is named
  **Export** in Settings › Components.
- **Import… comes before Export…** on the folder's and the top level's menus. These items come in the order of the
  components that add them, so `compile` now follows the import components (`import`, `import-notion`,
  `import-obsidian`) in `@kuraa-writer/features`' lists, its page, host and manifest alike.
- **The code keeps the name.** The component is still `@kuraa-writer/compile` (id `compile`), its file still
  `.kuraa-compile.yml`, its test ids still `compile-…` and `context:compile`: a workspace's files and anything built on
  the contract stay as they are. Only the words change.
