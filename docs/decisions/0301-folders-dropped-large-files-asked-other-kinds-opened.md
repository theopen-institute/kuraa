---
status: done
area: interface
---
# 0301 · Folders dropped, large files asked about, other kinds opened in their own apps

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0853](0853-a-testers-fourth-round-the-page-top-and-files-brought-in.md), [0973](0973-the-rest-of-the-audit-closed.md) and [1110](1110-ten-more-open-questions-answered-again.md).
<!-- /made -->

**Status: built.** Settles what [0297](0297-any-file-dropped-on-the-file-list.md) left open. The feature contract is
**3.3** (`NavigationContext.addFiles`'s `paths`).

0297 left three questions. The owner: *"1) Yes, show a dialog for large files. 2) Yes, include the files. 3) When
clicking on a non-viewable file, show an empty editor pane with just a single button to open it."*

## What is decided

### Large files, or many, are asked about first

Before files dropped on the file list (or chosen by **Add files…**) are added as they are, a dialog asks, **where
they come to 10 MB or more together, or 100 files or more**: the largest of them named with their sizes (eight, then
*and N more*), what they add to the workspace beside how large its history is now (the images dialog's bar, 0108),
and that everyone in the workspace downloads them and they stay in its history even if deleted. **Cancel** adds
nothing of the drop; **Add** adds them. Images dropped on their own still have the images dialog (0209) and only it.

10 MB is where a file starts to weigh on a workspace every device copies in full; most PDFs and documents are well
under it. The count catches a folder dropped by mistake.

### A folder dropped is added with its files

A folder dropped on the file list is added to the folder it is dropped on, its files **where they were in it**, its
folders made as they are needed:

- **Walked in the page** (`@kuraa/files`' `dropped.ts`): a dropped item says whether it is a folder only while the
  drop goes on (`webkitGetAsEntry`), so the items are taken then and walked after. **Hidden files and folders** (a
  name starting with a dot: `.DS_Store`, `.git`) are left out, as the computer's own file manager does not show them.
- **Its name kept where the folder has none like it**, else numbered as a file's is (`Field notes 2`): never merged
  into a folder already there. Names no computer can keep are made safe, a folder's as a file's (0297).
- **Its images are added as they are**, cleaned by the host (0108), at their full size: the images dialog is for an
  image chosen one at a time, not a folder of hundreds.
- **At most 2,000 files** a drop; more, nothing is added and that is said (*copy a folder that large into the
  workspace's folder on your computer instead*). Each file at most 50 MB, as 0297 has it.
- The file list hands the app each file with its path in the folder: `NavigationContext.addFiles(folder, files,
  paths?)`, `paths` **@since 3.3** (the contract's minor 3).

**One commit for many files.** The host takes files to a folder in lots (`POST /api/folder-files`): a line of JSON
saying each one's path and size, then their bytes, one after another, up to a little more than the largest file
allowed (54 MB) and 500 files. The page sends lots of up to 40 MB and 200 files, each one commit (`Add 37 files to
trips`), each file of a dropped folder at its exact path (one there already left out, said), a file on its own named
as 0297 has it (numbered where taken, the same file kept once). What is left out is said, each with why; the rest
of the lot is added. The route takes one file as well, and 0297's single-file form is gone.

### A file Kuraa does not show opens in a pane with one button

A file of a kind no format claims (an archive, a sound, a program) **opens on a click** like any other, in a pane
empty but for **one button**:

- **Open**, where the host is on this computer (`opensFiles`: a hub listening only on this computer and not a
  server's, as its owner's features are, 0047; the desktop app's, `pnpm host`): the host opens the file in the app
  the computer uses for its kind (`open` on a Mac, `explorer.exe` on Windows, `xdg-open` on Linux), with nothing
  between it and the program (no shell).
- **Show in Finder** (File Explorer, its folder), in place of Open, for **a file that would run as a program when
  opened**: a kind that runs, installs or follows a link somewhere else (`.app`, `.command`, `.exe`, `.bat`, `.ps1`,
  `.sh`, `.jar`, `.pkg`, `.webloc`, `.lnk`, `.desktop` and the like), or one with its executable bit set. Files reach
  a workspace from other people's devices; a click on Open is not a choice to run what one of them sent. Shown
  where it is, the person decides.
- **Download**, where the host is elsewhere (a server, a browser using a host on another computer): the file saved
  through the browser, as any download is.

The host says which (`GET /api/open-file?path=` → `{ how: 'app' | 'folder' }`, 404 where it opens no files;
`POST` does it), and `/api/workspace` says `opensFiles`. Never through a link, never outside the workspace or in
`.git`, as `/api/raw` is.

The file list's tip for such a file says so (*Kuraa does not show this kind of file. Opened, its pane opens it in
your computer's own app*). A file Kuraa cannot open at all (a link to somewhere else) still does not open.

## Not decided

- **Folders through Add files…**: the system's dialog chooses files or folders, not both; a separate **Add folder…**
  could be offered. *Done in [0571](0571-import-adds-any-file-and-create-in-plus.md).*
- **Opening from the file list's menu** (*Open in its app*) for kinds Kuraa does show too (a PDF in Preview). For the file open in front of you: **Open in…** in its ⋯ menu ([0527](0527-open-in-another-app.md)).
  *Done in [1105](1105-small-open-items-the-page.md).*
- **A dropped folder merged into one of its name** where the person means to add to it. *Done in [1110](1110-ten-more-open-questions-answered-again.md).*
