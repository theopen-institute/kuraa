---
status: done
area: interface
---
# 0096 · The corkboard and the outline

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0540](0540-a-changed-row-stays-put.md), [0853](0853-a-testers-fourth-round-the-page-top-and-files-brought-in.md), [0895](0895-a-testers-fifth-round-later-reports.md), [0908](0908-a-folders-card-names-what-is-in-it.md), [1022](1022-a-testers-reports-of-23-december.md), [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) and [1131](1131-ten-more-open-questions-built-or-closed.md).
<!-- /made -->

**Status: built.** A component, `@kuraa/corkboard` (on by default), and two things the core gives
components for it: views of a folder in the main area, and a document's header fields set whether it
is open or not.

The owner, asking what came next for writing long works, chose these: two views of a
folder, its documents as index cards (the corkboard) or as rows with columns (the outline), each built
on what 0093 and 0094 made: a folder's order, kept in `.kuraa-order`, and each document's synopsis,
label, status, words and target, kept in its header.

## What is decided

**A folder shown in the main area.** Where a document is shown, a folder can be: in a **folder view**
a component gives (`folderViews`: an id, a name, and how it is drawn). **Clicking a folder's name in
the file tree shows it**, in the view last shown (in this browser), else the first; **its icon opens
and closes it** (*revised*: at first both were on the folder's right-click menu, and a click opened and
closed it; the owner: "instead of accessing the corkboard/outline by right clicking the folder, make it
trigger by clicking on the folder itself. Clicking on the folder icon still folds and unfolds", "and
remove corkboard/outline from the rightclick menu"). Where no component gives a folder view, a click
on its name opens and closes it, as before. The folder shown is marked in the tree as the open file
is (`shownFolder`). It stays until a document is opened (from it, or anywhere), and goes when another
workspace is opened. A view is told its folder, may show
another (`showFolder`: a folder's card opens that folder in the same view), and may switch to another
view of the same folder. **The folders above it** head both views, from the workspace down
(`novel › coast`), each shown there when clicked: the way up, and to the **whole workspace**, which
has no row in the file tree to click (the owner: "is it possible to view the corkboard/outline of the
whole workspace?"). Its context is navigation's (the files, the folders' orders, opening, `place`
to arrange): it shows the files as the file tree does, never apart from them.

**The corkboard**: what is in the folder, in the file tree's order (its order, then folders and
documents by name, as `@kuraa/files`'s own `buildTree` has it), one card each. A document's card has its
title (click: it opens), its synopsis (click: written in place), its label (the card's top edge in the
label's colour, and its name), its status, and its words (of its target). A folder's card says how
many documents are in it, all through it, and their words (click: that folder's corkboard). Another
file's card has only its name. Drag a card before or after another (the side of it the pointer is on):
the folder's order, which the file tree follows. Folders stand apart from documents ("folders need to be visually distinct from files"): a folder's card is a stack of cards, of its own colour, its name beside a folder's icon; its row tinted; documents beside their type's icon.

**The outline**: the same, as rows: title, label, status, words, target across the width, the
label's colour by the title, and **the synopsis on a second line of its own, indented** (*revised*:
it was a column; "Make synopsis an indented second line in the outline view. Expand the remaining
fields to fit"). Synopsis, label (those used suggested), status (the five usual stages and those used) and
target are edited in place; Enter, or leaving the field, saves it. What is typed stays as typed until
it is saved, whatever the view is told meanwhile (a save elsewhere, a commit). Drag a row above or
below another to arrange them.

**A document's header fields, set open or not.** The corkboard and the outline change documents that
are not open, so the core gives components a **documents** service (`host.documents.setHeader(path,
fields)`, a component using it saying so: `uses: ['documents']`). The host sets those fields in the
file's header (made where it has none, gone where none is left; the rest of it, comments and all, as
it was), and where the document is open, its room takes the change, as a title changed by **Rename…**
is: everyone in it sees it at once. It is committed, credited to whoever asked (`POST
/api/documents/header`), and refused where they may not change the document.

The component's host half gives what the cards show (`GET cards?folder=`): each document's details
(read as Document details reads them, 0094), words and target; each folder's documents and words, all
through it. It tells its client halves when a document is saved, or files move, are committed or
arrive, and they ask again.

### Not yet

Several cards chosen and moved at once; cards in a freeform arrangement; the outline's columns
chosen, sorted, or widened; a document's own target and words beside its sections (an outline of its
headings); the view following its folder when the folder is renamed.
*Partly built in [0178](0178-panes-and-tabs.md) [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md), [1118](1118-ten-more-open-questions-colours-columns-and-marks.md) and [1131](1131-ten-more-open-questions-built-or-closed.md); left: cards in a freeform
arrangement; a document's own target and words beside its sections.*
