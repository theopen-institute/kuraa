---
status: done
area: interface
changes: [0374]
---
# 0397 · Undo for files

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0814](0814-narrower-losses-closed.md), [0989](0989-several-deleted-together.md) and [1022](1022-a-testers-reports-of-23-december.md).
<!-- /made -->

> Revises [0374](0374-delete-from-the-documents-menu.md) and the file tree's Delete… (asked first: now
> done at once, with Undo). Adds to [0093](0093-order-and-compile-over-folders.md) (a deleted name put
> back where it stood) and [0136](0136-what-a-review-of-the-whole-application-found.md) (a delete that fails puts back what it took).

**Status: built.** The owner: *"Is it possible and a good idea to make Undo also undo sidebar actions,
like deleting files?"*

## What changed

**⌘Z undoes the last change to files where no text is typed** (the file list, a folder's view, nothing
focused), and ⇧⌘Z (or ⌘Y) does it again. In an editor, a text field or a text area, ⌘Z is the text's
own undo, as before, even where the text has nothing left to undo: the two never cross. One stack of
file actions per window and workspace, the last 50; another workspace opened, another stack. What can
be undone:

- a file or folder deleted (put back);
- renamed, retitled or moved, in the tree, its row, the Rename dialog, Move to… or by dragging (back
  where it was, its folders' orders as they were);
- a folder's order changed, by dragging or Sort by name;
- a folder made, or a file made with New file… (deleted again).

Not a new document's draft (it has no file until it is written in, and its words have their own undo),
not files dropped or added from the computer, not a move to another workspace (0393): a later step
may add them. The desktop app's Edit › Undo does the same since [0398](0398-edit-undo-in-the-menu-bar.md).

**Deleting a file is done at once, and said**, in a note with *Undo* that fades after ten seconds
(longer while the pointer or focus is on it); from the tree's menu, the Delete key and the open
document's ⋯ menu alike, *Delete* without the ellipsis. **A folder is still asked about first**: it
may hold much, and others' files in it stay (0082); once deleted it is undone in the same way. After
⌘Z or ⇧⌘Z the note says what was undone or redone, with the opposite as its button.

## How a delete is held

The host moves what a delete takes (the file, its own files (0109), its person's companions (0082); a
folder with all in it, but others' own files) into the repository's own folder,
`.git/kuraa/deleted/<id>/`, instead of removing it, and answers the delete with that id
(`undo`). Nothing syncs that folder. `POST /api/files/restore` with the id moves it all back and commits
it, `Restore <path>`; where the folder's order (0093) named it, it is named there again, after the
name it followed (first where that one has gone). Refused with 409 where something is at one of its
paths again, and 410 where the delete is no longer held.

**Moved, not taken from git**, so it puts back what git could not: files git ignores or was never
told of in a deleted folder, a space's files (0066) beside their space's history, links as links.
On one disk a move costs nothing however much is deleted. Where the repository's folder is on another
disk, or a file cannot be moved, the delete is a plain one, as before, and its note has no *Undo*.

**Held for a while only**: until the host next opens the workspace, a day at most, and the last 20
deletes. An undo is for what was just done; the history keeps every deleted file as before.

**A delete that fails before its commit** now gives back what it took, where before what was removed
stayed removed, uncommitted.

## Why not undo through git

Every delete is a commit, so undoing it could have been checking its paths out of the commit before.
But a space's files are committed in the space's own history (0066), so one delete can be two
commits, or none of the workspace's; and git has nothing of the files it ignores. Holding what was
taken is simpler and loses nothing.
