---
status: done
area: interface
---
# 0157 · Quick open: a file by a few letters of its title

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0955](0955-recent-files-first-in-go-to-file.md) and [1112](1112-ten-more-open-questions-headings-books-and-merging.md).
<!-- /made -->

**Status: built.** **⌘P** (Ctrl+P elsewhere) opens **Go to file**, a dialog over the page. A few
letters of a document's title, a file's name or its folders list the files they match, the best
first; Enter or a click opens one. It is a component of its own, **Quick open**
(`@kuraa/quickopen`, on by default), apart from Search ([0154](0154-search-by-words.md)): Search
finds words in files, this finds a file to open.

The owner asked for it, from 0154's list of what was not yet done: *"Jumping to a document by its
title."*

## What is decided

**Matching** is fuzzysort's (MIT; developed since 2017, about 20 million downloads a week): the
matching editors use to go to a file. Following the owner's preference for established libraries
(0154), it is used as it is:

- **Letters in order, not together.** *qo* finds *QuickOpen*, *sgcens* finds *Seagrass census*.
- **Words in any order.** *comes tide* finds *The tide comes in*.
- **Accents not minded.** *cafe* finds *Café notes*.
- **Title, name or path.** A document is matched by its title, every file by its name and its path,
  so *chapters one* finds `chapters/one/index.md`.

The best matches are first (fuzzysort's score over the three), at most fifty. Before anything is
typed, every file is listed by what it is shown as, in alphabetical order.

**What is listed** is the file tree's own list: the same files, documents by their titles, each
with its type's icon and its path; the letters matched are in bold. ↑ and ↓ choose one (the first
is chosen), Enter or a click opens it. The dialog is the core's (a panel placed as a dialog, 0092):
Escape or a click outside closes it, and ⌘P while it is open closes it too. It keeps one height
while letters are typed, as the core centres its dialogs and a box that grew and shrank would move
the field.

**One addition to the client contract**, general: `FeatureClientContext.files()` (the workspace's
files as the file tree has them, documents with their titles) and `onFilesChange(fn)`. Until now
only navigation views were given them. Both are optional, so `FEATURE_API_VERSION` stays 2.

## Not yet

- **Recent files first** before anything is typed (as editors list them). *Done in [0955](0955-recent-files-first-in-go-to-file.md).*
- **Commands** in the same dialog (a command palette: `>` then a command's name). *Done in [0192](0192-one-page-tabs-and-beside.md).*
- **Going to a heading** inside a document (`#` then the heading). *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md).*
