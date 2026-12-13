---
status: done
area: interface
---
# 0310 · A file named in its row

**Status: built.** Adds to [0119](0119-quiet-file-rows.md) (a file is renamed from its right-click menu and F2, which
open the Rename dialog): a double-click on its row names it there.

The owner: "Double click on a document on the sidebar to change the name quickly."

The Rename dialog asks for three things (the kind of file, a document's title, its filename) and is the way to change
any of them. Most of the time only the name people see is wanted, and the dialog is a lot of window for that.

## What is decided

**A file's row double-clicked becomes a field with what the row says**, all of it selected: a document's title (empty
for one without a title yet, its filename shown faintly), any other file's filename. ⌘- and Shift-double-clicks
choose rows (0150), as single clicks do, and do not name. The first click opens the file, as any click does.

- **Enter keeps it; Escape lets it go**, and the keys go back to the tree, on the row under its new name.
- **Leaving the field keeps it too** (a click elsewhere, Tab), as in Finder.
- **A name that cannot be** (no title, a filename with “/”, one already taken) is said as any error is; after Enter the
  field stays open to fix it, after leaving it the name stays as it was.
- **A document's filename follows its new title where it followed the old one**, or is still the name New file gave it
  (0270); otherwise only the title changes, as in the dialog. Another file keeps its folder and takes the name typed.
- **While the field is open its row is not dragged**, so a drag in it selects text.

Folders are not named this way: a folder's name opens it and its icon folds it, and a folder with text of its own
(0147) has a filename that is not its title's. F2 and the menu rename them as before; the dialog stays for a file's kind
and for a filename apart from its title.

## How

The file tree is a component (0087) and renaming is the core's, so the core offers it on the navigation context:
`renameInPlace(path, name)`, its path afterwards or null (feature contract 4.1). The core's (`FileActions.vue`) uses the
dialog's rules: a titled kind's name is its title, `pathForTitle` its filename where it follows.

**A closed document's title is the host's again.** The page shows an open document's title as it is typed, ahead of
the host's list (0178, `listedFiles.ts`), and kept doing so after the document was closed. A title changed while it
closes (a double-click, then a click on another file) or after (Rename… on a document opened earlier, a title changed
on another device) was saved but the sidebar showed the old one until the page was loaded again. Now a document no pane
shows keeps its title as typed only until the host's list has it, or has another, which is then shown.
