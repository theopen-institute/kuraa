---
status: done
area: interface
changes: [0147, 0157, 0186, 0192, 0199, 0210, 0216, 0357, 0460, 0490, 0543, 0766, 1109]
---
# 1112 · Ten more open questions, on headings, books, Word's comments and merging

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-30): *"Yes, do all ten with your recommendations"*. Built.**

## What is decided

1. **⌘P, then `#`, goes to a heading** of the open document ([0157](0157-quick-open.md)): its headings in order, then
   those the letters match, best first. The cursor is put at the heading's end. *Built.*
2. **A PDF's own bookmarks are its Contents** ([0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md)), a list in its bar as
   a book's is, there only where it has some. No thumbnails: they would be a panel of their own for what the bookmarks and
   Find do. *Built.*
3. **Books are searched** ([0460](0460-epubs-a-format-shown-as-it-is.md)): the workspace's Search finds words in EPUBs
   and opens the book at them, and ⌘F finds in the open one, with the bar a PDF has. Not in a locked book, and a book
   of fixed pages is opened but not at the word, as its view has no places. *Built.*
4. **Word's comment threads are kept both ways** ([0199](0199-word-comments-imported.md),
   [0216](0216-comments-exported-to-word.md)): replies come in as replies and go out as replies, a comment resolved in
   Word is resolved here and the other way round, and comments go out with their dates. So a resolved thread is in the
   Word file, marked resolved, where [1109](1109-ten-more-open-questions-answered.md) left it out: whoever is sent the
   file can read it. A reMarkable still gets none, as a page can't fold them. Pandoc writes no threads, so they are put
   into the file it wrote (`word-threads.ts`); a file not as expected is left as it was, its comments apart. *Built.*
5. **Pictures are copied with the text around them, and Copy image is in the right-click menu**
   ([0543](0543-an-image-copied.md)). Text copied with pictures gives another app the pictures too (up to 40 MB of them).
   Pasted in the same workspace they are the same files, named from the new place; from another workspace, copies kept
   with the document. *Built.*
6. **A document split takes copies of the pictures it uses** ([0147](0147-documents-in-documents.md)): what the new
   document names among the files kept with the first is copied beside it. The first keeps its own, as another version or
   an Undo may need them. Comments stay with the first, as 0147 has it: they are each person's own to move. *Built.*
7. **A title never renames its folder** (0147), as it never renames its file ([0022](0022-titles-and-filenames.md)):
   **Rename…** on the folder's row does. *Decided against; nothing to build.*
8. **Several documents chosen in the file list are merged into the first** ([0192](0192-one-page-tabs-and-beside.md)):
   **Merge 3 documents** on their menu, in the list's order, each under its title, their footnotes kept apart. Asked once;
   one Undo takes the text out and puts them all back. Offered where all are documents of one kind. *Built.*
9. **The side peek and the inspector are as wide as their edge is dragged**
   ([0490](0490-peeks-over-the-page.md), [0210](0210-the-inspector.md)), as the sidebar is
   ([0186](0186-settings-in-the-strip-and-the-sidebars-width.md)): by the arrow keys too, a double click giving the first
   width again. All three are kept on each device, for every workspace, as a width suits a screen. *Built.*
10. **A PDF or a picture given a title in Document settings is shown by it** ([0766](0766-fields-and-settings-for-every-file.md)),
    in the file list, its tab and ⌘P, which still finds it by its file's name. A PDF's own title, inside it, is not used:
    it is as often *Microsoft Word - draft3.doc*. *Built.*

## Two faults found

- **Merging lost the pictures of the document merged.** They were deleted with it, as files kept with it, and the text
  brought in named files that were gone. They are now copied beside the document it goes into, a name taken by another
  file numbered.
- **Splitting a private file made a document everyone could read** ([0687](0687-new-private-file.md)), in a folder
  everyone reads. The new one is now read by whoever reads the one it came from. So is every copy a component makes of a
  file (`copiedFrom`), unless the folder it goes to has readers of its own.

## What to know

- A file's given title is `called` in the file list, apart from a document's `title`: a document's is written in it and
  changed by typing, a file's is in its fields. Office files keep their fields inside themselves, which the file list
  would have to unzip to read, so they are shown by their names.
- `kuraa.page.files` 1.10 (`NavigationFile.called`), `shell.menus` 2.3 (`fileMenu`'s `together`: the rows chosen with
  the one asked about), feature-kit 7.2 (`rewriteReferences`), and for Word's threads `kuraa.run.renderers` 1.4,
  `kuraa.host` 6.9 and `import.plans` 1.1: each only adds.
- Reading a long book was slow, its places found by a walk that grew with the square of a chapter's length: *Don
  Quixote* took 5 seconds to open its places, and now a tenth of one. A chapter that is not well formed was read as the
  parser's error message; it is now read as it is drawn.
- Word reads a comment's date as local time, where Kuraa writes it in UTC, so Word may show it some hours off. Coming
  back, it is right.

## Not decided

- **Pictures left behind.** A split or a merge undone leaves the copies it made, and a split leaves the first document
  the pictures only the second uses. **Files…** shows them; nothing is deleted unasked.

## Tested

On the host: a split's pictures copied and named from there, a merge's numbered or used as they are; a private document
split into a private one; a PDF listed by its title as its fields change. Word's threads through pandoc and back; an
exported file opened by LibreOffice, its replies and resolved marks right, and imported again as LibreOffice saved it.

Seventeen public books, Arabic and vertical Japanese among them: the text the host reads the same as the page's.

In the browser (Chromium; books in WebKit too): each of the ten that has something to see.

Not tried: Word itself, with a file exported or one it saved; pictures copied with text into another app; the desktop
app; a phone; Find in books written from right to left or downwards.
