---
status: done
area: interface
changes: [0106, 0148, 0192, 0219, 0439, 0469, 0490, 0501, 0766, 0858]
---
# 1115 · Ten more open questions, on books, files' fields, and things done by hand

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md).
<!-- /made -->

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-30): *"Yes"*, to building the ten as recommended. Built.**

## What is decided

1. **⌘F in a folder's Text view finds in every document shown** ([0148](0148-a-folder-as-one-text.md)), as it does where
   several files are chosen together: one bar, one count, next and previous going on from one document into the next.
   **Replace all** asks first, saying how many matches in how many documents, and says how many could not be changed.
   Undo is each document's own, as writing there is. *Built.*
2. **Search finds words in Office files** ([0219](0219-office-documents.md)): Word, Excel, PowerPoint
   and OpenDocument. A result opens the file, not yet at the word, as its view has no places to go to. Not searched:
   comments, deleted text, and a spreadsheet's numbers. *Built.*
3. **A PDF's or a picture's fields are used everywhere a document's are** ([0766](0766-fields-and-settings-for-every-file.md)):
   in a document set's columns, filters and sorting, on the corkboard and in the outline (synopsis, label, status), and
   in Search by property. ⌘Z undoes a change to them. In a set they are read, not written: they are changed in the
   file's own settings. *Built.*
4. **A book's figures can be numbered by chapter** ([0501](0501-numbered-figures-tables-and-equations.md)): *Figure
   2.3*, and tables, equations and theorems with them, as Quarto does, so none counts otherwise than the next. A choice
   in the book's Export under Numbering, off at first. A document's own header can say it too (`crossref:` `chapters:
   true`). An unnumbered chapter goes on from the one before, and before the first the numbers are plain. *Built.*
5. **A dedication or an epigraph goes before a book's contents**
   ([0106](0106-a-books-own-settings-and-epub.md)): a document ticked **Front matter** in Export comes after the title
   page, on a page of its own, without its title, a number or a line in the contents. It is laid out as it is written:
   centring is the writer's. A preface that wants its heading stays a chapter marked `{-}`. *Built.*
6. **Peeks are offered from the corkboard, the outline and Search** ([0490](0490-peeks-over-the-page.md)), on the
   right-click menu of a card, a row or a result, with the other ways to open it. No new keys. A peek from Search opens
   the document at its start. *Built.*
7. **New document after** ([0192](0192-one-page-tabs-and-beside.md)), on a document's menu in the file list: a new
   document in the same folder, just below it. One Undo takes it away, and its place. Not where the workspace is listed
   newest first, as there a place means nothing. *Built.*
8. **A table column's edge is dragged** ([0858](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md)), with a
   mouse, to make it wider or narrower, as the menu does: the same dashes in the file. *Built.*
9. **Several chosen files are dragged out at once** ([0469](0469-files-dragged-out-to-other-apps.md)), in the desktop
   app on a Mac: dragging one of the rows chosen takes them all, a folder standing for what is in it. *Built.*
10. **No picker of any colour for text** ([0439](0439-text-colour-and-alignment-by-named-classes.md)): the named colours
    follow the theme, light and dark, where a fixed one would be unreadable in one of them. *Decided against; nothing
    to build.*

## Faults found

- A document's title such as *Preface {-}* was printed in a book with its braces, and numbered.
- A book in Word had a second, empty list of figures or tables.
- Centred and right-aligned paragraphs, and an epigraph's attribution, were not aligned in PDFs.

- A table's kept column widths (0858) were drawn only in proportion: its columns shared what their words needed, not the
  table's width. They are drawn as wide as they are now.
- In the Text view, a document being opened had no height for a moment, so those after it were opened too early.

## What to know

- `kuraa.host` 6.10 (`ctx.fields`: a file's fields, whatever its kind), `editor.embed` 1.1 and `editor.plugins` 1.4 (documents shown
  together) and `kuraa.rooms` 2.2 (`mayChangeSaid`): each only adds. The search index is made again
  once, as it now keeps files' fields.
- An Office file is read for Search up to 64 MB unzipped and 4 million characters.
- In the Text view, a document far down has no editor yet: it is found in by its file's text, and is opened as a match in
  it is gone to or replaced. Text typed there meanwhile by someone else is counted once the bar is opened again.

## Not decided

- ⌘F in the Text view before anything in it is clicked: it does nothing yet, as the cursor is in no document.
  *Done in [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md).*
