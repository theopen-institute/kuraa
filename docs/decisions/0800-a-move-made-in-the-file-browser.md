---
status: done
area: sync
changes: [0373, 0109, 0082]
---
# 0800 · A move made in the file browser is a move: what is kept beside a document goes with it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1104](1104-small-open-items-the-host.md).
<!-- /made -->

Extends [0373](0373-files-changed-outside-committed.md) (files changed outside the app, committed), which took a file
renamed or moved in Finder or Explorer as one gone and one new, and nothing more; and
[0109](0109-a-documents-own-files.md) and [0082](0082-annotations.md), whose companions and own files follow a move made
in the app.

The owner asked what becomes of a document's marks when someone moves files in Finder, and whether Kuraa should look
for what was left behind and mend it.

## What happened

What is kept beside a document is known by its name alone: its comments and codings in `report.md.annotations/`
(0082), its pictures and other files in `report.md.files/` (0109). A move in the app carries them, keeps each file in
its space, writes references to what moved again, records the move in its commit (0222) and follows the folders'
orders (0093). A move made in the file browser did none of this. 0373 committed the document as gone at one name and
new at another, so:

- **The document dragged alone** (the usual case: its folders are beside it, not in it) left its comments, codings and
  pictures under the old name. They showed in the file list on their own, as those of a deleted document do; the
  document opened without its comments, and with its pictures broken.
- **Renamed in place** (`report.md` to `chapter-1.md`), the same.
- **Dragged with its folders**, its marks were found again, but nothing pointing to it followed, nor its own `../`
  links; and the others' annotation files in the folder were not committed (*You may not change this file*), though
  the gate takes everyone's files moved unchanged with their document.
- **Open in the app while moved**, the room went on writing the old path: the next keystroke made the file there
  again, and the moved copy was left behind, out of date.

## What is decided

**A file gone from one place and found at another in the same sweep is a move, where that is plain**, and is done as
the app does one (`outside-moves.ts`):

- **Plain** means one of:
  - **the same bytes**: what was committed at the old name is what is at the new one, whatever it is called now;
  - **the same name, much the same text**: a text file of the same name in another folder, at least half of its lines
    as they were (what git takes for a rename).

  Each way, only where exactly one file gone and one file new match: two copies of one picture moved together match
  by name; anything still in doubt is left as 0373 leaves it. A file kept beside a document is never matched on its
  own: it goes with its document.
- **Not a move** where the person could not make it in the app: a file with permissions of its own, moved by someone
  not an admin (0069), or a new name another computer could not keep. Those are committed as before.
- **What is done**, in one commit: the document's companion folders and its own files' folder, where still at the old
  name and nothing is at the new, moved beside it (rooms on them closed first); each file of a space kept in its space
  at its new path (`carrySpaces`); references to what moved written again in every document that names it, and the
  moved document's own relative references from its new place, where this person may change them (0109); the commit
  saying each move (0222), so a merge takes another device's edit to where the file went. Then its permissions go with
  it and it reads as its new folder does (`peers.moved`), the folders' orders follow (0093), and components are told
  of a rename, as for a move in the app.
- **What the file browser moved with it** (its folders dragged along) is the same move: everyone's annotation files
  in them committed with the document, as the gate takes them, never left *not synced*.
- **Named as a move in the app is**: `Move report.md to ch/`, `Rename report.md to chapter-1.md`; several at once,
  `Move a.md, b.md and 3 more to ch/` or `Move or rename …`.
- **A document open in the app** whose file was moved, its folder still there, is closed as the app closes one renamed
  ([0136](0136-what-a-review-of-the-whole-application-found.md)'s `folderGone`): its people sent to where it went, what
  they had typed since written there. Where it went is a file in no commit with what the room last wrote, of the same
  name or (one only) another. Where nothing is found it stays open, as before, and the next save writes it back.

**What is left behind is said.** Where no move can be told (the document edited and renamed at once, deleted, or
moved while two others like it were), its folders stay where they are, as 0082 has a deleted document's. The file
list says what they are: a file kept beside a document that is not there has `besideGone` (the page contract's
`NavigationFile.besideGone`), its tip saying *Kept beside report.md, which is no longer here*, and the folder's row
says it too. Nothing is moved or removed on a guess ([0723](0723-devices-confirmed-one-by-one-never-removed-by-default.md)).

## Steps

1. **The move found and done** (`outside-moves.ts`, `outside-files.ts`), and an open document followed
   (`room-closing.ts`, `outside.ts`). Built.
2. **What is left behind, said in the file list** (`besideGone`). Built.

## Not decided

- **Putting what was left with a document, by hand.** A person may rename their own annotation file and a document's
  own files' folder in the app; others' annotation files are taken by the gate only with their document's own move, so
  a folder left behind cannot be given to another document without a change to what the gate takes.

## Later

- **By a document's id** (0182's `kuraa-document-id`): a document edited and renamed at once, matched by the id in its
  header where it has one. *Done in [1104](1104-small-open-items-the-host.md).*
