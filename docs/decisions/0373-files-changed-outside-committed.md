---
status: done
area: sync
---
# 0373 · Files changed outside the app are committed, and so synced

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0800](0800-a-move-made-in-the-file-browser.md), [0818](0818-files-written-whole-everywhere.md), [0821](0821-deletions-made-outside-asked.md) and [0986](0986-the-starts-other-work-after-the-first-screen.md).
<!-- /made -->

**Status: built.** Extends [0037](0037-host-safety.md) (outside edits taken into a room) and
[0136](0136-what-a-review-of-the-whole-application-found.md) (`commitInTheWay`, which left alone the
files incoming work does not touch).

A person reported: *"If you manually add in a file in the operating system file browser, it doesn't
sync! The only way to get it to sync is to edit it slightly."*

Devices sync commits. The host committed a file changed outside the app only where a room held it:
its outside change taken into the room (0037) and committed with it. A file no room held (copied in
with Finder or Explorer, edited in another program and never opened in Kuraa, renamed or deleted
there) the watcher told the pages of, so it showed in the file list here, and nothing committed. It
stayed on this device until someone edited it in the app, or until work coming in changed it too
(`commitInTheWay`). A PDF or an image, which the app does not edit, never synced at all; nor did a
deletion or a rename made in the file browser.

## What is decided

**A file that differs from what is committed, and that no room holds, is committed as it is** once
it settles (`outside-files.ts`):

- **When the watcher sees it change**, a moment after it last changed (`outsideCommitMs`, 2 seconds;
  a file whose time of change is newer than that is still being written, a large copy say, and is
  looked at again). Changes that come together (a folder copied in) are one commit.
- **As the host starts**, for what changed while the app was not running: anything git sees
  differing, after the room notes of 0136 are committed. Only where the host watches its folder: not
  a server's (0099), which nothing edits.
- **Made, changed, renamed or deleted**: the workspace's own files as git sees them (what
  `.gitignore` leaves), and the files of the spaces this device holds, which plain git is kept off
  (0066) and which are compared with their space's ref. A space's file goes into its space's
  history; a new file into the space of who reads its folder (0069), as a file added in the app is.
  Named as the app names its commits: `Create smith-2020.pdf`, `Edit notes.md: Notes` (the parts changed), `Delete old.txt`,
  `Rename a.txt to b.txt` (the same bytes under a new name), `Add a, b and 3 more`.
- **A file a room holds is its room's**, as before (0037): its own file, and the files a feature keeps
  beside its document (0082). A new file goes to the top of an arranged folder (0306).
- **Not while git is in the middle of an operation**, or with no branch checked out: looked at again
  once it is done (every few seconds).

**Never committed:** what the computer or a program makes for itself, by its name: Finder's
`.DS_Store` and `._*` copies of a file's details on other disks, Windows' `Thumbs.db` and
`desktop.ini`, the lock files Office (`~$*`), LibreOffice (`.~lock.*#`) and Emacs (`.#*`) keep
while a file is open, editors' swap and backup files (`*.swp`, `*~`), and downloads not finished
(`*.crdownload`, `*.part`, `*.download`). Nor a link (0037), nor a repository inside the workspace
(0136).

**Left, and said in the file list** (`TreeEntry.notSynced`, the feature contract's
`NavigationFile.notSynced`, 4.5; a mark on the row, its tip saying why):

- **A file larger than 50 MB**, the limit on a file added in the app (0297): git keeps every
  version for good on every device. It stays on this computer; made smaller, it is committed.
- **A new file whose name another computer could not keep** (a `:` or `?`, a name ending in a dot;
  as the app refuses one it is given): renamed, it is committed.
- **A file this person may not change** (0069): another device's gate would refuse the commit.

Images copied in are committed as they are: an image added in the app is cleaned of its details
(0108), but a file another program put on the disk is not changed.

## What it means for git used beside the app

0037 assumes people use git in the folder too. Their changes not yet committed are now committed by
Kuraa a moment after they are made, as a room's edits are, and a `git add` staged in the meantime is
committed with them. Chosen on merit (Kuraa has no public use to keep the old way for): a file that
stays on one device, looking synced in the file list, loses work; a person who wants files Kuraa
leaves alone lists them in `.gitignore`.

## Not done

- **An empty folder made in the file browser** is not synced: git keeps files, not folders. A folder
  made in the app is given a `.gitkeep`; one made elsewhere is synced once something is in it. *Known limit.*
- **The file list does not hide the system's files** it does not commit (`.DS_Store`): it lists
  what git leaves, as before.
  *Done in [0895](0895-a-testers-fifth-round-later-reports.md): the system's files are not listed.*
