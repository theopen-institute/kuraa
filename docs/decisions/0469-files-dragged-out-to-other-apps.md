---
status: done
area: interface
---
# 0469 · Files dragged out of the sidebar into other apps

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1113](1113-ten-more-open-questions-books-fields-and-gestures.md).
<!-- /made -->

> Asked by the owner (2026-12-06): *"It should be possible to drag files from the sidebar to a non-kuraa app or
> desktop."*

**Status: built (the desktop app on a Mac); to be tried by hand: no test can drag into the Finder.**

## What was there

A file's row in the sidebar (or a set's row, 0372) was dragged within the page alone: moved in the tree (0161), put
in a pane (0178), shown in a document's text with ⌥ (0182). Let go outside the window, nothing happened, or, in the
Finder, a link file (`.fileloc`) was made: the page's drag carried no file the system knew of.

## What it is now

- **In the desktop app on a Mac**, a workspace file or folder dragged out of the window, onto the desktop, into a
  Finder window or into another app (a mail being written, a chat), is **copied** there. It stays where it was in the
  workspace: outside the app, WebKit allows a page's drag only as a copy, so the Finder never moves it away.
- **An open document is copied as it is now**: its text is written to its file first (`Host.writeOpen`, each open
  text under a folder too), rather than within the save delay.
- **Within the page the drag is the page's own, as before**: the files join what it carries only once it is over
  another app, or out of every window of Kuraa's. Sooner, a drag with files in it would be taken for files from the
  computer within the page (an image dropped in the editor, imported again).
- Any workspace file's drag of the page's (`ctx.drag.item`'s `file`, `ctx.files.dragFile`: `FILE_DRAG`) does it, the
  file tree's rows and a set's alike (a corkboard's cards carry their own data alone, so not they); one file or folder
  per drag, as the tree drags one.

## How

- **The page** (`packages/client/src/dragOut.ts`): a monitor of the page's drags (Pragmatic's, 0161). As a drag of a
  workspace file starts, where the app gives drags files (`platform.dragOut`) and the workspace is on this computer
  (`opensFiles`, 0301), the host is asked where the file is (`POST /api/drag-out?path=`, which writes its open texts
  first, and refuses the workspace itself, a link, and anything outside it or in `.git`), and the app is told
  (`dragOut.carry([path])`); as the drag ends, told so (`dragOut.end()`). Told only while it is still the same drag,
  so the end never comes before its files.
- **The platform contract** (platform-kit): a new service, `dragOut` 1.0 (`carry(paths)`, `end()`), for the page,
  given only to the app's own pages (`anyPage: false`; the hub's, never a joined host's, whose files are not here).
- **The app** (`apps/tauri/src-tauri/src/drag_out.rs`): the commands `drag_out` and `drag_out_end` (the hub's
  capability), each not async, so run in the order said; the paths must be absolute and exist. At the window's start
  WKWebView, the drag's source, is given two methods of `NSDraggingSource`'s on wry's class for it (as spotlight.rs
  replaces two of the app delegate's): `draggingSession:movedToPoint:` (WKWebView has none), which, out of every
  window of the app's, adds the files to the drag's pasteboard; and `draggingSession:sourceOperationMaskForDraggingContext:`,
  WebKit's own asked first, which does the same when asked for another app (a Finder window over Kuraa's, which a
  point alone does not tell). The files are written as `NSFilenamesPboardType`, which the system also gives as one
  `public.file-url` item each, beside WebKit's own data, with `addTypes`, which keeps it. WebKit writes its data a
  moment after the drag begins, clearing what is there, so they are written again whenever the pasteboard's change
  count is not the one they left it at.

## Tried

In a WKWebView of a test program's (Swift, a drag played with synthetic events): a page's `text/uri-list` of a file
URL reaches the pasteboard only as a URL (`Apple URL pasteboard type`), which the Finder makes a link file of, not a
copy; files added in `beginDraggingSessionWithItems:` are cleared by WebKit's write just after; added once that
write is done, both files are there as `public.file-url` beside WebKit's data; WebKit's mask outside the app is Copy
(1), within it Copy, Move and Generic (21); WKWebView answers no `draggingSession:movedToPoint:`. The drag itself,
into the Finder, could not be played there (the system's drag follows the real pointer), so it is to be tried by
hand in the built app.

## Not now

- **A browser** (a seat, a server's page): Chromium's `DownloadURL` drag takes a file from an address, but the host's
  file routes need its token in a header, which a download cannot send; and Safari and Firefox have nothing like it.
  An address made for the drag (a short-lived ticket in the URL) would do it in Chromium; later, if wanted.
- **Windows and Linux**: WebView2 and WebKitGTK have drags of their own; each needs its own way in. The service is
  not offered there, so nothing changes.
- **Several chosen rows at once**: the tree drags one row; the service already takes several paths.
  *Done in [1113](1113-ten-more-open-questions-books-fields-and-gestures.md).*
