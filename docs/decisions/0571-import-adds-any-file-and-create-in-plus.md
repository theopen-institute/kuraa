---
status: done
area: formats
changes: [0116, 0156, 0297]
---
# 0571 · Import adds any file; Create document set… and Create Kuraa Khaani… on ＋'s menu

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0608](0608-a-folder-of-a-kind-offered-its-way-back.md) and [0920](0920-a-testers-sixth-round.md).
<!-- /made -->

Revises [0297](0297-any-file-dropped-on-the-file-list.md)'s **Add files…** on a folder's menu (and the top level's),
and [0116](0116-importing.md)'s Import… (one thing to make documents of, nothing else). Revises
[0156](0156-the-sidebars-header.md)'s "no new set from the top level's menu: a set is made from a folder". Adds to
[0570](0570-kuraa-khaani.md).

**Status: built.**

> Asked for by the owner (2026-12-09), after asking whether Add files… did anything Import… did not (it did: any file,
> several at once, as it is): *"Merge the add files functionality into "Import""*; and *"Also, add two additional
> lines to that menu, under a divider: "Create Document Set" and "Create Kuraa Khaani", before import/export"*.

## 1. Import… takes any file

Two items made the same choice, what to bring in from the device, and differed in what came of it: Add files… kept
files as they were (any kind, several at once), Import… made one Word document, Scrivener project or other component's
kind into a new folder of documents and refused anything else. Now **Import…** is the one:

- Its dialog takes **files** (several at once, of any kind: `pick.files({ multiple: true })`, no `accept`) or a
  **folder**, chosen or dropped.
- **One thing it can make documents of** (a Word document or the like, a Scrivener project, what a component brings
  through `import.sources`) is offered both ways: **Make documents of it, in a new folder** (the default, as before)
  or **Add it as it is**. One a source cannot take as it is (its problem said) can be added as it is instead.
- **Anything else, or several things at once**, is added to the folder as it is, at once, as a drop on the file list
  adds it (0297, 0301: images asked about as pasted ones are, large or many files asked about first, the first
  opened): the dialog closes and the core does the rest. A folder dropped keeps its folders, empty ones too
  (`droppedTree`); one chosen leaves out its hidden files, as a drop does.
- Its list of kinds ends with **Any other file**: added as it is.

The core reaches it through the kit: **`ctx.files.add(folder, files, paths?, emptyFolders?)`** (`kuraa.page.files`
1.2, `@may workspace.create`), the shell's `addFiles` that a navigation view already had (`TabNavigation`).

**The core's Add files… gives way to it, by what the item says, not by its name.** A component's menu item may say it
adds files from the device (`FeatureMenuItem.addsFiles`, `shell.menus` 2.1); where one in a folder's menu (or the top
level's) says so, the core leaves its own **Add files…** out of that menu. Import… says so. With Import turned off, Add
files… is back: on a phone, where nothing is dropped, it is the only way to bring a file in, and the core names no
component.

## 2. Create document set… and Create Kuraa Khaani… on ＋'s menu

The top level's menu (＋ right-clicked, ▾ at the view's name, the files' empty space right-clicked) gains, under a
divider, before Import… and Export…:

- **Create document set…** (Sets): asks a name (a path from the top, as New folder… takes), and makes a new folder
  that is a set, shown as its list. Its host half already took a new set by name, never a folder that is there
  (`SAVE_SET`'s `new`, from 0141, left unused when 0156 took the item away).
- **Create Kuraa Khaani…** (Kuraa Khaani, where it is on): the same for a project (`MAKE_PROJECT` gains `new`, refused
  where a file or folder of that name is), with its code where Coding is in use, shown as its dashboard.

Each new folder gets a `.gitkeep` beside the set's or project's file, in the same commit, as New folder… makes one: the
file list leaves out the app's own `.kuraa-*` files, so a folder holding one alone had no row.

A folder's own menu keeps **Make a document set** and **Make a Khaani project**, which make that folder one.

**How they are grouped.** A component's item may say it makes something (`FeatureMenuItem.makes`, `shell.menus` 2.1):
in a folder's menu and the top level's, those items come first among the components', under a divider of their own,
and the rest (Import…, Export…, …) after them, under another. Templates' New from template… is left as it was, beside
its Template for new documents…, which makes nothing.

**The words.** The owner's names, in the menu's sentence case and with "…" as items that ask something have it:
*Create document set…*, *Create Kuraa Khaani…*.
