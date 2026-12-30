---
status: done
area: interface
changes: [0106, 0148, 0192, 0219, 0439, 0469, 0490, 0501, 0766, 0858]
---
# 1113 · Ten more open questions, on books, files' fields, and things done by hand

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-30): *"Yes"*, to building the ten as recommended. Built.**

## What is decided

1. FIND
2. **Search finds words in Office files** ([0219](0219-office-documents.md)): Word, Excel, PowerPoint
   and OpenDocument. A result opens the file, not yet at the word, as its view has no places to go to. Not searched:
   comments, deleted text, and a spreadsheet's numbers. *Built.*
3. **A PDF's or a picture's fields are used everywhere a document's are** ([0766](0766-fields-and-settings-for-every-file.md)):
   in a document set's columns, filters and sorting, on the corkboard and in the outline (synopsis, label, status), and
   in Search by property. ⌘Z undoes a change to them. In a set they are read, not written: they are changed in the
   file's own settings. *Built.*
4. CHAPTERS
5. FRONT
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

## What to know

- `kuraa.host` 6.10 (`ctx.fields`: a file's fields, whatever its kind), which only adds. The search index is made again
  once, as it now keeps files' fields.
- An Office file is read for Search up to 64 MB unzipped and 4 million characters.
