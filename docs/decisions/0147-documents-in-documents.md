---
status: done
area: editor
---
# 0147 · Documents in documents

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0192](0192-one-page-tabs-and-beside.md), [0371](0371-documents-in-documents-off-by-default.md), [1106](1106-small-open-items-the-easy-ones.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) and [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).
<!-- /made -->

**Status: built** (where they are offered revised by [0192](0192-one-page-tabs-and-beside.md): none in the ⋯ menu; New document inside and Merge with next on a document's menu in the tree, Split at cursor at its keys, Join at the Text view's seams; a folder's own text, everywhere through the core; New document inside, a document
dropped onto another, Add text to this folder; Split at cursor; Merge with next document). A
component, `@kuraa/subdocuments` (on by default; off by default since [0371](0371-documents-in-documents-off-by-default.md)), and the core's answer to which file is a folder's
text, given to every view.

The owner, of the gap analysis against dedicated writing apps, which put this first among what Kuraa lacks:

> "Documents with children. [In those apps] any document can contain sub-documents and any folder can
> hold text. Kuraa keeps folders and documents strictly separate. Splitting a document at the cursor
> and merging several are missing too."
>
> "Propose how to implement this, as a component (as always)"

and, the extension points it needed in place ([0146](0146-components-own-extension-points.md)):
*"okay, keep going."*

## What is decided

**A document with documents in it is a folder with its text in it**, as `index.md` (or `index.Rmd`,
`index.qmd`): `novel/part-one/index.md` is *Part One*, and the documents in `novel/part-one/` are
in it. A folder given text is the same thing. Plain files, as Quarto and Hugo read them.

- **Inside, not beside** (`part-one.md` next to `part-one/`): the core already treats a folder and
  what is in it as one, for permissions, private folders, moves, renames and deletes. A pair beside
  each other would be two things to move, which a merge from another device could part, and a
  folder's permissions would not cover the file beside it.
- **What it costs**: a document given documents moves, `scene.md` to `scene/index.md`, in one commit
  through the core's move (`moveFile`), its own files, companions and open editors going with it,
  its history following the rename. Links to it from other documents are not followed, as for any
  rename today.
- **A folder whose last document goes stays as it is**, shown as one row with nothing under it: no
  file moves back.

**The core says which file is a folder's text, to every view.** A feature may answer it
(`folderText(folder, names)`, on either half: the name of the folder's text among what is directly in
it, or null); the core asks those in use in turn, takes the first answer, and gives it to every
component (`FeatureClientContext.folderText`, `FeatureContext.folderText`). This is the core's,
not the file tree's to offer (0146's rule of thumb): the tree, the corkboard and Compile all need it.
`@kuraa/subdocuments` answers with the folder's `index` document. Turned off, nothing changes in any
file: `index.md` is a document like any other again.

How each shows it:

- **The file tree** (`buildTree`, in `@kuraa/files/contract`, keeps a folder's text as its `text`,
  apart from what is in it): one row, its text's title, a pages icon (which opens and closes it, as a
  folder's icon does); clicking the title opens the text; marked as the open file is while its text is
  open; the text not listed under it.
- **Compile**: the folder headed by its text's title (even where the text itself is left out of the
  book), its text first under it with no heading of its own, its headings one level down
  (`BookItem.text`); a folder compiled whose own text it has begins with it.
- **The corkboard and the outline**: the folder's card titled by its text, with its synopsis.

**Putting documents in a document.**

- **New document inside** (a document's right-click menu, and its ⋯ menu): the document becomes its
  folder's text, in its place in its folder's order, and a new document is begun in the folder (the
  core's New file, as ＋ makes one).
- **A document dropped onto another** in the file tree, onto the middle of its row: the one dropped
  onto gets documents in it, and the one dropped goes in. The tree takes drops onto a folder and
  between rows itself; onto a document, a component does: this is `files.rows`, the tree's extension
  point (0146), and `@kuraa/subdocuments` contributes to it. Its contribution reaches the component's
  own context through `activate`, as a contribution is declared with its feature, once.
- **Add text to this folder** (a folder's right-click menu): `index.md` made, titled by the folder's
  name, and opened. A folder with text has **Show what is in it** instead (its corkboard or outline,
  which clicking its row no longer shows).

**Split at cursor** (⌥⇧⌘K, the ⋯ menu): what follows the cursor goes into a new document right after
this one in its folder's order.

- **Where**: at the cursor, inside a paragraph if it is there; at the start of a paragraph, before it.
  Never in the header: with nothing left in this document, or nothing to take, it says so.
- **Its title**: the selected text, if there is a selection (cut at its start); else the heading it
  begins with (taken out of its text); else what the person types when asked.
- **What goes with it**: this document's label, status and keywords (they are part of the same work),
  not its synopsis; every footnote definition it refers to, wherever it was. One referred to from both
  sides is in both; one only the new document refers to leaves this one.
- **In what order**: the new document is made first (its host half, `POST split`: named from its
  title, `pathForTitle`), committed with a `Kuraa-Split: <from> -> <to>` trailer; only then is the text
  taken from this one, as one change ⌘Z puts back (the new document stays). A failure to make it
  takes nothing away.

**Merge with next document** (the ⋯ menu): the document after this one in its folder (in the tree's
order; a folder after it is not one) is added at the end, under its title as a heading (unless it
begins with that heading), its footnotes relabelled where this one has the same label (`1` → `1-2`);
then it is deleted, its history kept. It is asked first. It is deleted before its text is added, so a
document that may not be deleted is not doubled.

**What the core gives every feature for it** (additions, `FEATURE_API_VERSION` stays 2; each absent in
a core from before it): `folderText`, as above; navigation's `order` and `place`, and ＋'s `newFile`;
and `deleteFile`, which deletes without asking, as `moveFile` moves: the feature has asked.

Its host half's routes: `GET texts` (the folders with text), `GET neighbours?path=` (the document
after one, and its folder's names in the tree's order), `GET text?path=` (a document as it is now),
`POST split`, `POST text`.

## Not yet

- **Comments following a split** (0146's `subdocuments.split`, its step 3). Comments are each person's
  own file, changed only from their own devices, and while the document is open its comments are kept
  in its room, written by the room: the device that splits can move neither someone else's comments
  nor, from its host half, its own on a document open in a room. The trailer every split commits is in
  place for each device to find splits by; moving comments needs the annotations' room state to take
  them across, decided apart. Until then, comments on the text taken stay with the document split,
  their passage no longer found there. *Done in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).*
- A document's images in its own folder (`report.md.files/`) copied to the new document's when split:
  its text still points to the old document's. *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md).*
- Renaming a folder's text's title renaming the folder too (Rename… on its row renames the folder
  alone; the title is typed in the page); Delete on its row; Enter on its row opening its text.
  *Done in [1106](1106-small-open-items-the-easy-ones.md): Enter and Delete on the row. Decided against in
  [1112](1112-ten-more-open-questions-headings-books-and-merging.md): a changed title renaming the folder.*
- Merging several chosen documents at once (the tree chooses one at a time), or with a folder after.
  *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
- A Scrivener project's documents with documents in them imported as folders with text (0116 makes
  their text the folder's first, untitled document). *Done in [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md).*
- The top level's own text; a document set's (0142) folder text left out of its list. *Decided against in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).*
