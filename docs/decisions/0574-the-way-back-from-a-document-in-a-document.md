---
status: done
area: interface
---
# 0574 · The way back from a document in a document

Adds to [0167](0167-the-way-back-from-a-document-in-a-set.md) (the way back from a document in a set) and
[0147](0147-documents-in-documents.md) (documents in documents).

**Status: built.**

> Asked for by the owner (2026-12-09): *"what about breadcrumbs? For nested documents, does it make sense to show a
> hierarchy that can be clicked on to go back to different levels? if so, implement it."*

## Why

A document inside another one (0147) is part of it, as a scene is of a chapter, and the way up to the chapter is the
way you go next more often than anything else in the file tree. 0167 drew the way back only for a document in a set,
and left every other one to the file tree; but where the tree is folded, hidden (the page alone) or a drawer (a
phone's width), a nested document had no way up at all. The crumbs a set's documents have are the way, and they cost
nothing where there is no nesting.

## What changed

**A document in a document shows the way back**, where a document in a set does (0167): at its top left, opposite
its ⋯, from the workspace down, the workspace itself left out.

- **The documents it is in by title, the folders by name.** A folder with text of its own (the core's `folderText`,
  0147: `@kuraa/subdocuments`' `index.md`) is named by its text's title and **opens that text** when clicked; a folder
  without is shown in its view, as 0167's crumbs are. `Drafts/book/part/scene.md`, with `book` and `part` documents,
  shows `Drafts › The Book › Part One`.
- **A document's own folder is no crumb of its own.** A folder's text is the document that folder is: its way back
  starts above it. *Part One* (`Drafts/book/part/index.md`) shows `Drafts › The Book`.
- **Only in a document or a set.** The crumbs are drawn where a folder above the document has text of its own, or (as
  before) where the document's folder is a set. A document in plain folders, and the outermost document, have none:
  the file tree is the way to them, as 0167 said.
- **A long title is cut short** (24 characters' width), whole in its tooltip. The crumbs' label for a screen reader
  is *Where it is*, as they now name documents as well as folders.

With `@kuraa/subdocuments` off (0371), no folder has text of its own, and the crumbs are 0167's alone.

## How

`crumbsOf` (the client's `folderViews.ts`) asks the core which file is each folder's text, as the file tree does
(`buildTree`: the names directly in it, files and folders), through the feature host's `folderText`, now given to the
app as well as to components. A crumb says what it opens (`Crumb.opens`); clicking one opens that document as the file
tree does, or shows its folder.

## Not done

- The documents' icons (0413) beside their titles in the crumbs. *Done in [1105](1105-small-open-items-the-page.md).*
- The document's own title as the crumbs' last step: the title is right below them. *Decided against: the title is right below them.*
