---
status: done
area: render
changes: [0093, 0100, 0114]
---
# 0811 · Export is a dialog

> Changes where both Exports are drawn: the document's ([0100](0100-export.md), [0114](0114-export-is-the-one-item.md))
> and the book's ([0093](0093-order-and-compile-over-folders.md), named Export by 0529). Each was a panel beside the
> document; each is now a dialog over the page.

**Status: asked for by the owner (2026-12-15); built.** *"Export should be an overlay modal, not a sidebar. It's not
something to keep open while writing, the way other things are."* The panels beside the document (History, Comments,
the Inspector) are kept open while writing. Export is used once, when a file is wanted, and then closed.

## The decision

1. **The document's Export is a dialog** (Preview's surface in the dialog layer). **Export…** on the ⋯ menu and ⇧⌘R
   open it and render the page as before; it is large enough to read the rendered page in it (up to 1040px wide and
   88% of the window high), with its heading, the document's file name and a × at the top. At a phone's width it takes
   the whole window.
2. **Update when saved is gone.** It rendered the page again each time the document was saved, for a panel kept open
   while writing, which Export no longer is. **Render** renders it again while the dialog is open, and ⇧⌘R opens it
   and renders it from the document as it then is.
3. **The book's Export is a dialog** too (Compile's surface). Export… on a folder's menu opens it for that folder: its
   heading and a × at the top; the book's settings at the left and its contents (the outline, with what is left out,
   the headings and the words) at the right, one under the other where the dialog is narrow; at its foot, how the
   export stands and the **Export** button. At a phone's width it takes the whole window.
4. **What is being made stays.** While a file is made to be saved (a format chosen, a tool fetched for it, a book
   exported), Escape and a click outside the dialog do not close it, so the file is not lost on the way; its × still
   does.
5. **Its marks in the file tree stay** (left out, a book, no heading): they are seen once the dialog is closed.

The browser specs that typed in the document or used the file tree with Export open beside it close it first; those
that used Export as the example of a side panel (its motion, a phone's sheet drawn down) use History.
