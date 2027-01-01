---
status: done
area: interface
---
# 0393 · Move to another workspace

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0798](0798-codes-that-come-with-a-move.md) and [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

Move to… ([0312](0312-move-to.md)) moved a file or folder only within its workspace. It now offers the host's other
workspaces too: a file or folder moved into a folder of another workspace on the same host.

**Status: built.** The owner (2026-12-04) asked for it, and chose the defaults below.

## In the dialog

Where the host has other workspaces open (a hub's, not a host of one folder), Move to… shows a **Workspace** chooser
above the folders: this one first (*Name (this one)*), then the others by name. Another chosen, its folders are read
(the top level first, as for this one) and offered, every one: none is *where it is*, and none is left out as inside
itself. One press moves it, as before. Then a note says where it went, and what it left behind (below); the open file,
if it went, is open no more, as after a delete.

## On the host

`POST /hub/api/move` (`move-across.ts`): `{ from, path, to, folder }`, the two workspaces by the hub's ids. Within a
workspace a move is a rename; across two it cannot be, so it is a copy, then a delete:

1. **Saved first.** Its rooms, and those of what is kept beside it, are closed as a rename closes them, so what was
   typed is in the file before it is read.
2. **What goes.** A folder: every file in it (its order file, 0093, among them). A file: it, what is kept beside it
   (its companion folders' own files, 0082) and its own files (`report.md.files/`, 0109). A link is refused, as the
   other workspace could not hold what it points to. At most 512 MB at once, as it is read whole.
3. **There first**, in one commit (`Move <path> here from <workspace>`), by `createFiles`: all or nothing, a name
   taken there refused before anything is written, a folder this person may not add to refused, into the space
   (0069) of the folder it lands in. Images are kept byte for byte (`asIs`), not cleaned as an added image is: one that
   could not be cleaned would be left out, then deleted here.
4. **Then out of here**, in one commit (`Move <path> to <workspace>`), its folder's order following as after a delete.

A move cut off between 3 and 4 leaves two copies, never none.

## What does not go with it (the owner's defaults)

- **Its history** stays in the workspace it left; in the other it begins with the move. Carrying history across
  repositories is not practical.
- **Others' own files beside it** (their comments and marks, 0082) go with it where the other workspace lets this
  person add them, which is where it is shared with no one: in a shared one, a person's own file is theirs alone to
  write (the gate refuses anyone else's), so a copy would be refused by every peer. Where they do not go, or where this
  workspace keeps them theirs (it is shared), they **stay here**, as a delete leaves them (0082), and the note says how
  many.
- **Links** to it from documents left behind are left as they were, leading nowhere, and the note names those
  documents (found as a rename finds the documents it would write again, 0109). Its own links to documents left here
  likewise lead nowhere; they are not listed.
- **Permissions and spaces** (0066, 0069) are not carried: it takes those of the folder it lands in, as anything added
  there does. Someone may move a file only some may read into a workspace all its people read; they could copy it
  there anyway.
- **Only the same host's workspaces.** Not those held only by your other devices (0376), and not a host of one folder,
  which has no other.

## Not decided here

A drag from the file list onto another workspace in the workspace menu (*decided against in
[1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md)*); a move between two devices' workspaces.
Several chosen files at once (0150) are built since: [0542](0542-several-moved-together.md). Folders' orders within a moved folder go with it (their files are in it); its place
in the order of the folder it lands in is the top, as for anything new there (0306).

## Tested

`packages/host/test/move-across.test.ts`: a document with its own files moved, committed there and gone here, the
document linking to it named and left as it was; a folder with everything in it moved into a folder of the other; a
name taken there, the same workspace, and nothing at the path refused, nothing changed.
