---
status: done
area: editor
changes: [0147]
---
# 0371 · Documents in documents off by default

**Status: built.** Revises [0147](0147-documents-in-documents.md), which put `@kuraa/subdocuments` on
by default.

The owner: *"Make the files "inside" other files thing (treating them as folders, with index.md
inside) an option that can be turned on (default to off)"*.

## What is decided

**`@kuraa/subdocuments` is off unless a workspace turns it on**, in Settings › Components, as any
component is switched ([0095](0095-components-in-one-table.md)). It was already a component of its
own; only its default changes (`onByDefault: false`).

Off, as 0147 already said, nothing changes in any file: a folder's `index.md` is a document like any
other, listed in its folder under its own title; the folder is a folder, headed by its name in the
file tree, Compile and the corkboard. Its commands are not offered: New document inside, a document
dropped onto another, Add text to this folder, Split at cursor, Merge with next document.

**A workspace that never chose follows the new default**: its folders with an `index.md` show it as
a document again, until someone turns the component on. Nothing is carried over (Kuraa has no
public use to keep it for; a workspace that chose on keeps it). A Notion import (0194) still writes a
page with pages in it as a folder with its `index.md`, shown as the folder once the component is on.
