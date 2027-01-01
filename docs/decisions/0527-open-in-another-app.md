---
status: done
area: interface
---
# 0527 · Open in another app

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0764](0764-a-shown-files-bar-where-the-formatting-bar-is.md), [1105](1105-small-open-items-the-page.md), [1131](1131-ten-more-open-questions-built-or-closed.md) and [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

> Asked by the owner (2026-12-08): *"can we create "open in" dialogs for documents being viewed (on both desktop and
> mobile)"*. Asked what it should do: open the file in another app on the device (not one of Kuraa's own places); on a
> computer, a dialog listing the apps; what the other app gets, the file as it is (first a choice of formats, then
> *"Wait, no, for that last question, do 'The file as it is'"*).

**Status: built.** It settles what [0301](0301-folders-dropped-large-files-asked-other-kinds-opened.md) left undecided
(*Open in its app* for the kinds Kuraa shows too), for the file in front of you, and uses
[0369](0369-what-the-platform-offers.md)'s `open.file` and `share` for the phone.

## Open in…

**Open in…** is where each kind of file says what can be done with it:

- **A document** (Markdown, R Markdown, a text file): its ⋯ menu, above Document settings. Not for a new document
  that is still a draft, with nothing written to a file yet, as Rename and Delete are not.
- **A file shown as it is** (0198: a PDF, an image, a book): a button at the end of its viewer's own bar. The core gives
  the view `openIn()` (`FormatViewContext.openIn`, **`shown.view` 1.2**) only for the workspace's file in a tab of
  its own and only where the device can. A file shown inside a component (`ctx.service(SHOWN_VIEW)`, a library item's
  PDF) gets none.

It hands the file to another app **as it is**, never a copy made from it (Export makes those). What it does depends on
the device:

- **On a computer whose host is on it** (`opensFiles`, 0301: the desktop app, or a browser at a hub on this
  computer): a dialog, **Open “name” in**, lists the apps this computer has for the file's kind, the one it opens
  it in first, marked *Default*. Choosing one opens the file there and closes the dialog. The host makes the list
  (`open-with.ts`), as it is the host that opens files (0369):
  - **macOS**: Launch Services (`NSWorkspace`'s apps for the file and its default), asked through JavaScript for
    Automation (`osascript -l JavaScript`, about 0.2 s), one of each name, copies tucked in a cache or a hidden folder
    left out (a test browser); opened by `open -a`.
  - **Linux**: the desktop's MIME database (`xdg-mime query filetype`, `gio mime`, names from the `.desktop` files);
    opened by `gio launch`. Without them, the dialog offers the default app alone.
  - **Windows**: no list from the host; the dialog offers the default app and **Choose another app…**, the system's own
    *Open with* dialog (`OpenAs_RunDLL`), which lists the apps and keeps a choice as Windows does.
  - A file that would run as a program is only shown in its folder (0301's rule), here too.
- **On a phone or a tablet** (`open.file`: the iOS app): no dialog of Kuraa's. The system's Open In… sheet is the
  dialog, with the file's bytes.
- **Elsewhere with a share sheet** (`share` that takes files: Android, a browser that has `navigator.share` for
  files): the share sheet, which lists the apps that take it.
- **Otherwise** (a browser at a server on another computer, without a share for files; the desktop app at a server's
  workspace): not offered. Export and the file's download are there.

## The page's app is never named by the page

The page asks the host for the list (`GET /api/open-file?path=&apps=1` → `{ how, apps: [{ id, name, default }],
chooser }`) and names one of its ids to open it (`POST /api/open-file?path=&app=`). The host lists the apps again and
opens the file only in one of them (`chooser` only on Windows). An id it did not list is refused (400), so the page
can never make the host run a program of its choosing. The rest is 0301's: only where the host opens files, never
through a link, outside the workspace or in `.git`.

## What the other app reads

What another app reads is the file on the disk. A text open in Kuraa is written to its file only a moment after it
changes (0077), so it is written first: by `POST /api/open-file` (as a file dragged out is, 0469), and, before a
phone's sheet is given the bytes, by **`POST /api/write-open?path=`**, which writes the open text at a file and
nothing else (a file only; open to anyone who may read the workspace, as it only does sooner what the host does anyway).

An app that changes the file changes the workspace's file, when the host is on this computer. Kuraa takes the change
as any outside change (0373). On a phone, the other app has a copy.

## Not decided

- **Other app…** on a Mac and Linux (an app the system does not list for the kind, chosen from Applications).
  *Done in [1131](1131-ten-more-open-questions-built-or-closed.md).*
- **The desktop app at a server's workspace**: the file is not on this computer. The desktop app could take its bytes
  into a folder of its own and offer them to this computer's apps (an `open.file` of its own). Until then the item is
  not offered there.
- **The file list's menu** (0301's *Open in its app*): the same dialog for a file not open. *Done in [1105](1105-small-open-items-the-page.md).*
- **Office documents** (0219: a Word file, a spreadsheet, edited by LibreOffice in the host): no button yet. The host's
  LibreOffice may be editing the file while another app has it, and the two would save over each other. That needs the
  office session closed and saved first. *Done in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).*
- **A library item's PDF** (shown inside a component): the component could offer it with a service of its own.
  *Done in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md), as a copy.*
- **Tests**: the host's (`open-files.test.ts`: the list's shape on whatever computer runs it, an app not listed
  refused, `tidy`, `gio mime` read, an open text written before another app has it). The dialog was tried by hand in
  a browser at the dev hub on a Mac (a document's ⋯ menu, a PDF's bar: this Mac's apps, the default first); no app was
  chosen there, so `open -a` was not run. The phone's sheet, Windows and Linux were not tried.
