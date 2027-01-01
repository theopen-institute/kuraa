---
status: done
area: research
changes: [0570]
---
# 0599 · Khaani keeps each kind in its folder

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1147](1147-ten-more-open-questions-tiff-components-and-looking.md), [1149](1149-ten-more-open-questions-bibliographies-and-back.md) and [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md).
<!-- /made -->

Revises [0570](0570-kuraa-khaani.md) step 1, where a project's file said only where *new* documents of each kind are
put (`folders:`), and its documents could be anywhere in the project's folder.

**Status: decided; built.**

> The owner (2026-12-10): *"khaani should automatically manage subfolders within it, based on type"*

## 1. A document of a kind is moved into its kind's folder

A project's `folders:` now says where its documents of each kind **are kept**, not only where new ones are made
(unsaid, as before: *Observations*, *Field memos*, *Reading responses*, *Literature memos*, *Concept maps*, *Theory
memos*). A document anywhere else in the project whose header names a kind (`khaani-type:`, 0597) is moved there, as
the file tree moves one (0465): its own files and companions with it, links to it following, its tab following it,
one commit of its own (*Keep dawn.md with the observations, in study/Observations*), undone as any move is. No step to
press and nothing asked: the owner asked for it to be automatic.

- **In its place** is in its kind's folder **or any folder inside it**: *Observations/Site A/* is the writer's own
  arrangement and is kept. Not deeper in another kind's folder, though: a field memo in *Observations/* goes to *Field
  memos/* even where *Field memos* is said to be inside *Observations*, and one in *Field memos/Observations/* is no
  observation's place. Folder names are matched case aside, as a Mac or Windows names them.
- **When:** a moment (1.5 s) after a document is saved, given a kind or another (by the kind under its title, 0594, the
  dashboard's menu, *Copy their kinds*, *Move to “khaani-type”*, or typed in its header), files are committed, moved
  or brought in (another device's work, a change on disk); and every project's documents a few seconds after the
  workspace opens, and again when a project's file changes. So a project made of a folder already full (a Notion
  import) is put in order once it is made.
- **Its name is kept;** where one of that name is in the folder already, `-2`, `-3` … is added (as a new document's
  is).
- **Left as they are:** documents of no kind (they have no kind's folder), a template set aside (0591 §3), files kept
  beside a document, and a document whose move was refused (another space's, one this person may not change: tried
  again once it changes). A document in a project inside another project is the inner project's.

## 2. A kind's folder renamed: the project's file follows

A kind's folder renamed or moved in the file tree, still inside the project (*Observations* to *Field notes*), is
written into the project's file as that kind's folder, so its documents are in their place where they now are and new
ones go there too. A folder holding a kind's folder (renamed or moved) is followed the same way. Moved out of the
project, its documents leave the project with it, and the project's file is left saying what it said: the next
document of that kind makes the folder again.

## 3. Moves need `workspace.move`

Khaani's manifest says it may move files (`may`: `workspace.move`), for `rename` in its host part (host-kit 6.1).

## Why moved, not shown

Keeping the folder arranged as the method is (a folder for each kind) was weighed against leaving files where they
are and showing them by kind (the dashboard and the kinds' pages do that already). The owner asked for the folders to
be managed: the file tree, a Mac's Finder and every other tool that sees the folder then show the method's order too.

## Not decided

- **A project that keeps its own arrangement:** no switch to turn the moves off yet; a writer's arrangement inside a
  kind's folder is kept, which may be enough.
  *Decided against in [1147](1147-ten-more-open-questions-tiff-components-and-looking.md): it is enough.*
- **One commit for many:** each document moved is a commit of its own (the host's `rename` moves one), so a project made
  of a large import is put in order in as many commits. A move of several in one commit would want host-kit's
  `rename` to take several. *Done in [1149](1149-ten-more-open-questions-bibliographies-and-back.md).*
- **Making the six folders at once** when a project is made: they are made as their first documents arrive.
  *Decided against in [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md): none is empty so.*

## Tested

`packages/khaani/test/method.test.ts`: in its place or not (deeper, case aside, a kind kept at the project's top),
kind folders followed through a rename and not out of the project, the project's file written, names numbered.
`packages/host/test/khaani.test.ts`: a project made of a folder with an observation out of place (moved, numbered) and a
field memo in *Observations* (moved), one deeper in its folder left; a document given a kind moved; *Observations*
renamed in the file tree followed in the project's file, nothing moved back, and a new observation made there.
