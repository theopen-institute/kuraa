---
status: done
area: interface
changes: [0093, 0106, 0142, 0148, 0150, 0168, 0178, 0199, 0209, 0766, 1115]
---
# 1116 · Ten more open questions, on finding, pictures, sets and books' chapters

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md).
<!-- /made -->

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-30): *"Yes"*, to building the ten as recommended. Built.**

## What is decided

1. **⌘F in the Text view before anything in it is clicked** ([1115](1115-ten-more-open-questions-books-fields-and-gestures.md))
   opens the bar over all its documents, as it does with the cursor in one of them. So do an editor's other commands:
   they are done in the document last written in, else the first shown. *Built.*
2. **What a search finds can be opened together** ([0150](0150-files-chosen-together.md)): **Open together**, above the
   results and on a saved search's list, shows every document found as one text, in the file list's order, as files
   chosen there are. Offered for two documents or more; PDFs and other files found are passed over. *Built.*
3. **A book's chapters numbered in words, or on a line of their own** ([0106](0106-a-books-own-settings-and-epub.md)):
   choices in the book's Export where chapters are numbered, *Chapter One: Arrival*, or *Chapter One* above *Arrival*. A
   contents list keeps the two on one line. The words are English, as *Chapter* is. *Built.*
4. **A book's top folders as its parts** ([0106](0106-a-books-own-settings-and-epub.md),
   [0093](0093-order-and-compile-over-folders.md)): *Part I* on a page of its own, the chapters numbered on through
   them. A choice, **Top folders as parts**, off at first: every top folder with a heading is one, and a folder's own text
   stands under its part's title. A folder named *Interlude {-}* has its page without a number. In Word, PDF, HTML and
   EPUB alike. *Built.*
5. **An SVG file opens as its picture** ([0209](0209-images-a-format-shown-as-they-are.md)), its code one step away: **Source** on its
   menu (⌥⌘S), as a document's. What leads to a line of it (a search's result, a conflict) opens its code there. It
   stays a file of lines: edited together, merged and searched as before. *Built.*
6. **A document set shown as a board** ([0142](0142-document-sets.md)): a column for each value of a choice, a document
   dragged to another column given that value. Chosen under **View** in its toolbar, once the set has a choice, and kept
   with the set for everyone. Documents without a value are in the default's column, or one of their own. Within a column
   a card is arranged as a row of the list is; Alt+Shift+← and → move it from the keyboard. Filter, Sort and Open in are the
   list's own. An older app shows such a set as its list. *Built.*
7. **An Office file's own title, author, subject and keywords are fields** like its others
   ([0766](0766-fields-and-settings-for-every-file.md)): shown and changed in its settings, and used in sets, Search and
   the outline. They are kept where Word and LibreOffice keep them. *Built.*
8. **Comments in an OpenDocument text come with it** ([0199](0199-word-comments-imported.md)) as it is imported, as
   Word's do: on the words they were on, with their replies, and those resolved marked so. *Built.*
9. **The sidebar is put away by dragging its edge** ([0168](0168-the-sidebar-put-away.md)) to less than half its least
   width. Brought back, it is as wide as it was. *Built.*
10. **No floating windows, and no pane locked against the file list's clicks** ([0178](0178-panes-and-tabs.md)): peeks
    ([0490](0490-peeks-over-the-page.md)) and a document in a window of its own
    ([1016](1016-the-ways-of-opening-one-list.md)) do most of it. *Decided against; nothing to build.*

## Faults found

- An open right-click menu closed by itself when the file list moved under it, as files came. It closes on the person's own
  scrolling only.

## What to know

- `kuraa.page.window` 1.5 (`showFiles`), `kuraa.page.files` 1.11 (`mayMakeIn`), `shell.tabs` 2.4 (`editorCommands`) and `editor.embed` 1.2 (`run`): each only adds. The search index is made again
  once, as an Office file's own properties are read into it now.
- On a phone the board scrolls sideways in itself; ✎ on a card changes its value without dragging. A picture or a PDF is on
  the board but stays in its column, as its fields are its settings' to change.
- An SVG's **History** is offered while its code is shown, not its picture.
- An Office file's title does not take the place of its name in the file list.
- Word makes a book's contents list from its headings, so a chapter's number on a line of its own is followed there by a
  space, without a colon. Hidden entries could have one, but would go stale as a chapter is renamed in Word.
- An OpenDocument comment on words deleted under tracked changes goes with them.

## Not decided

- A reference to a section (`@sec-…`) counts the headings marked as not numbered too, in the document and in what is made
  from it: after a *Preface {-}*, the first chapter is *Section 2*. Not counting them asks what a reference to one of them
  then says: its title, perhaps. *Settled by [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md): not counted, and its title.*
