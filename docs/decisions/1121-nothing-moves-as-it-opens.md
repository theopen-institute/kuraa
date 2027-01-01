---
status: done
area: interface
changes: [0343, 0565, 0987, 1009, 1036]
---
# 1121 · Nothing moves as it opens: the margin's room, Settings, and what the window's buttons cover

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md), [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md) and [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

**Status: built (2026-12-31); untried in the desktop app and on an iPhone.** Four of the owner's reports in App Testing.

## Decided

1. **On a phone, the margin's room is kept while Annotations is on** (owner: *"always keep the wider margin if
   annotations is on"*). *"First, shortly after load, the gutter appears for tags and comments, which forces text to
   reflow."* In a narrow pane the right margin was made room for only once the live editor had a mark to draw, never in the
   preview shown before it, so every document with a comment was wrapped again as it opened. The room is now there from
   the first, in every document, marked or not, and in a new document's page while it is made. A component says it marks
   the margin (`marksMargin`, `editor.plugins` 1.5), so the editor need not know which one does. Not in the inspector's
   notes, where it is made only for a mark, as before. It costs a phone's text 22px of its width.
2. **In Settings, nothing is shown beneath what still waits for its answer.** *"Many layout shifts when opening
   settings. These should be eliminated as much as possible."* Each part asks its own question of the host and was drawn as
   it was answered, moving down whatever was under it. A part that waits now says so (`data-waiting`), and what follows it
   in its section is not shown until it has its place, so a section fills from its top. Your keys, your workspaces and
   error logging, which grew a piece at a time, are shown whole. The list of sections waits the same way for Running code.
   An answer longer than a second and a half in coming holds nothing back any more.
3. **A banner leaves the window's buttons their room** on a Mac (*Banner overlap in macos*). Since navigation runs to the
   window's top (0565), it alone left them room, and a banner over it was drawn under them. The first banner is now as
   high as the window's row and starts clear of them, and the window is dragged by it.
4. **⌘A in a document's title selects the title** (Ctrl+A off the Mac). The title is drawn inside the editor, so the
   browser selected all of the editor; the header's guard made that the end of the text, and what was typed next went
   there.

## Not decided

- *"Then the editor header appears, which forces everything down"*: not reproduced, with an icon or a cover, its
  component slow to load, or nothing kept from before. Which document it was is asked of the owner. *Settled by [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md): not seen since; opened again if it is.*

## Later

- What a component draws in its own card in Settings (a site's links, tablets) says nothing of waiting: it may still grow as it is
  answered. *Done in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).*
- On a computer, the formatting bar comes with the live editor and moves the text 44px down from where the preview had it.
  *Done in [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md): its room is kept.*
- Edit › Select All chosen from the menu with the mouse, in a title, is still the browser's. *Done in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
