---
status: done
area: apps
---
# 0398 · Edit › Undo in the menu bar

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0405](0405-a-theme-saved-as-it-changes.md).
<!-- /made -->

> Adds to [0397](0397-undo-for-files.md) (undo for files, which the menu's Undo left to the text) and
> [0369](0369-what-the-platform-offers.md)'s step 4 (Kuraa's commands in the desktop app's menu bar).

**Status: built.** The owner, after 0397: *"make Edit › Undo in the menu bar do it too"*.

## What changed

**Edit › Undo and Redo are Kuraa's**, first in Edit, with ⌘Z and ⇧⌘Z, in place of the webview's own: chosen,
they do what the keys do where the focus is. In an editor, the editor's own undo (the session's, in a
document); in a text field or area, the field's; elsewhere (the file list, nothing focused), the last change
to files (0397). They are page commands (`core:undo`, `core:redo`), so they are in Go to file's list of
commands too, done there once the list has closed and given the focus back.

**Before, the menu's Undo was the webview's**, which knows only text it typed itself: it was greyed in a
document (the editors keep their own history, the session's), and it could not reach the files'. Where no
page of a workspace is open (the app's starting page), the webview's own are there still.

**The keys go to the page first**, as every menu key does (0369): ⌘Z in an editor or in the file list is
done by the page and never reaches the menu, so nothing is undone twice. The menu has a key only where the
page leaves it, as in a text field, where its Undo asks the field for its own.

**The editors take the system's undo too.** A document's editors (the session's undo, not ProseMirror's own
history) now answer `beforeinput`'s *historyUndo* and *historyRedo*, as CodeMirror's source view already
did: the menu asks them so, and so does a phone's shake or three-finger swipe, which before reached the
webview's own undo, knowing nothing of the session's. The webview's undo is never let change an editor's page.
