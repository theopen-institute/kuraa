---
status: done
area: people
changes: [0110]
---
# 0687 · New private file, and the owner's list by audience

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0776](0776-only-you-to-read-and-no-default-row.md), [1111](1111-ten-more-open-questions-answered-again.md) and [1136](1136-ten-more-open-questions-windows-items-and-scrivener-folders.md).
<!-- /made -->

> Changes [0110](0110-the-owner-reads-everything.md)'s *No Only you*: a file may be read by its maker alone (and, as
> before, the owner and the workspace's servers, who read everything). Adds to [0069](0069-permissions-on-files-and-folders.md)
> (a new file's space) and to what the owner's file list shows. Who reads what, and who changes a space's readers, as
> in 0110.

**Status: asked for by the owner (2026-12-12); built.**

## What was there

A file read by fewer people was made one of two ways: in a folder whose readers were already fewer (0069), or made for
everyone and then narrowed with **Permissions…**. The second left the file's name, its first version and whatever was
saved before narrowing on the workspace's own branch, which every device has. And no one could choose to read a file
alone (0110: the host refused an audience of its sender alone; *What is only yours belongs in a workspace of your own*).

The owner: *"to create a file with restricted read permissions, it seems necessary to first make it available to
everyone and then to move it to a narrower space. This seems undesirable."* No dialog for every new file: *"I just want
a second option, from the disclosure triangle: new private file."* And of the owner: *"I still think that owners should
see everything, but for tidiness files without owner in the audience should still be possible to create. A use case
might be a personal notes file that isn't private but also shouldn't clutter up the owners file tree."*

## What is decided

- **New private file**, in ＋'s menu and a folder's, beside **New file…**, where the workspace is shared with others.
  It makes a document of the default kind at once (as ＋ does), in a space of its own whose audience is its maker
  alone, made first: nothing of it, not even its name, is ever on the workspace's own branch. People are added later
  by its **Permissions…**, which only widens who reads it.
- **An audience of one's self alone is allowed** again, for a file (Permissions… may leave you alone checked) and a
  folder. The owner and the workspace's servers still read it (0110): access is as it was.
- **The owner sees by audience.** The owner holds every space, but their file list leaves out files whose audience
  does not hold them: the list is tidy, not private. **Settings › Workspace** lists the files it leaves out, under
  **Not in your file list**, each with who reads it and **Open**. Anyone else holds no such files, so for them nothing
  changes.
- **Said once, and always beside it.** The first time someone other than the owner chooses New private file, before
  the file is made: *Only you will see this file in your list. The workspace's owner can still open it, as they can
  open everything in the workspace*, with **Don't show this again on this device**. After, the file's readers line
  says it as for any file: *Only you and the owner can read this document.* The owner is told nothing: theirs is theirs.

## Why

Privacy that starts after the first save is not privacy: a file made in its space from the start keeps everything of
it from those who should not read it. And 0110's reason for *No Only you*, that the owner reads everything anyway,
is answered by saying so where it is chosen and beside the file, rather than by refusing it: the owner keeps control,
and people get the tidiness of files that are theirs.

## How

- Host: `POST /api/files` takes `private: true`, making the file into `PathRules.privateSpace()` (a new space,
  `[maker]`, as `setAudience` makes a file's own); `notYouAlone` is gone. `PathRules.notListed(paths)` names the files
  of spaces whose audience does not hold this person; `GET /api/tree` leaves them out, and `rules()` gives the owner
  `notListed` (path, readers in words).
- Client: `FileActions.newPrivate` (testid `context:new-private-file`), its notice by `askConfirmChecked`, remembered in
  the browser's storage (`kuraa.privateFileNoticeSeen`); `paneAccess.youOwn`; `RulesSection`'s **Not in your file list**
  (`not-listed:<path>`, `open:<path>`), opened through Settings' `openFile`.

## Not decided

- Search, links and graph views may still find the owner's not-listed files: only the file list (and what is chosen
  from it, as quick open) leaves them out. *Decided against in [1136](1136-ten-more-open-questions-windows-items-and-scrivener-folders.md): search finds what you may read.*
- A **New private folder**: a folder's Permissions… may now leave its maker alone, but ＋ offers no such item.
  *Done in [1111](1111-ten-more-open-questions-answered-again.md)*, for the owner and admins.
