---
status: done
area: interface
---
# 0148 · A folder as one text

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1097](1097-a-service-asked-for-as-components-change.md), [1115](1115-ten-more-open-questions-books-fields-and-gestures.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md), [1131](1131-ten-more-open-questions-built-or-closed.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) and [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

**Status: built.** A component, **One text** (`@kuraa/onetext`, on by default): a folder view, **Text**, beside the
corkboard and the outline, showing a folder's documents, all through it, one after another as one text,
each written in where it stands. And one addition to the contract: a component may draw the core's own
editor for a document in an element of its own (`mountEditor`).

The owner, having asked why editing a folder's documents as one text was more than a way of showing
them: *"how about [that]. Is that finished too, on top of the new component architecture? If not, build
it."* And of its name: no implementation of Kuraa's is named after another product, so the view is
**Text**, beside **Corkboard** and **Outline**, and its component **One text**.

## What was in the way

It is mostly showing, as the owner said, and a page can be in many rooms at once: each editor connects
its own. What there was not:

- **A way for a component to have an editor.** The core draws the open document's editor; a component
  had panels, menus and plugins for that one editor, and nothing to draw another.
- **More than one editor in the page.** The editor took the window's ⌘F for itself, scrolled itself,
  and padded itself as the only page.
- **Many rooms.** A book is fifty to a hundred and fifty documents, each a live session on every device
  with it open (0077).

## What is decided

**The core draws documents' editors for components** (`FeatureClientContext.mountEditor(element,
path, { onGone })`, an addition: `FEATURE_API_VERSION` stays 2, absent in a core from before it).
What a component gets is the core's own editor, embedded: the document's room, its format's editor
module, the features' plugins, margin and selection actions as they are when it is made, and who may
change it, which it asks the host itself, as the app does for the open document (shown, not typed in,
until the host says). It is as tall as its text, scrolled with what holds it, the page's padding left
to the view; ⌘F finds in it only while it has the focus. The handle (`EmbeddedEditor`) gives its view
once the document is open, puts the cursor at its start (its title, where the page shows one: 0055)
or its end, and takes it down. A component cannot draw an editor any other way, and needs none: the
editor is one, whoever places it (0087's rule that what is done to files stays the core's, for the
editor).

**Text, the folder view** (`onetext:text`, offered for every folder, chosen in the views'
switch the corkboard and outline have, and remembered as theirs are):

- **What is in it**: the folder's documents (of a type with words, 0123), all through it, in the order
  the file tree shows them (`buildTree`, the tree's contract, 0146): the folder's own text first, where
  it has one (0147); each folder in it by its text, where it stands, or, without text, by a heading
  over what is in it; a folder with nothing to write in, not at all.
- **Each written in where it stands**: its title, its text, its comments, saved to its own file,
  committed and merged as when it is open on its own. **↗** beside each opens it on its own.
- **One text for the keys**: ↓ at the end of a document's text goes on into the next one's title; ↑
  from a title (or from the top of a text that shows none) goes back to the end of the one before.
- **Rooms only as it is read**: each document's editor is made once its place comes within a screen or
  so of what the view shows, its title holding its place until then; made, it stays until it goes from
  the folder or the view closes. A book opened at its start opens the rooms of its first few documents.

Its host half only names it: what it shows is navigation's, and each document is edited in its own room.

## Why this way

- **The core's editor, not a component's copy**: everything the open document has (its format's
  editing, comments, code chunks, conflicts kept in the text, who may change it) is had here too, and
  stays so as the editor changes. A view that drew the documents some other way would be a
  second editor to keep alike.
- **A room for each document, not one joined text**: each document stays one file, one history and one
  set of permissions; others editing a document, open on its own or in their folder's Text view, edit with
  you live. A joined text would need splitting back into files at every save, and a merge would no
  longer read whole documents (0025).
- **Made as it is read**: what a folder has costs nothing until it is reached.

## Not yet

- Selecting across documents, and find and replace across them (each document finds in itself).
  *Done in [1115](1115-ten-more-open-questions-books-fields-and-gestures.md): finding. Decided against in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md): selecting across documents, each an editor of its own.*
- Undo across documents: ⌘Z undoes in the document the cursor is in. *Known limit.*
- The ⋯ menu, the word count and the panels for the document the cursor is in (they are the open
  document's; ↗ opens it on its own for them); Composition mode over the Text view.
  *Done in [1131](1131-ten-more-open-questions-built-or-closed.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
- A selection of documents (a search's results, a collection) as one text, not only a folder's.
  *Done in [0150](0150-files-chosen-together.md) and [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md).*
- Rooms taken down again as they are scrolled far away; features turned on or off while the view is
  open reaching the editors already made (they are made with the features as they are then).
  *Done in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md): an editor far from the screen let go of. The other since [0423](0423-the-editor-a-component-its-contract-apart.md): an editor opens again as components change.*
