---
status: done
area: interface
---
# 0312 · Move to…

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1105](1105-small-open-items-the-page.md).
<!-- /made -->

The next part of [0221](0221-a-host-on-phones.md)'s step 6, after [0309](0309-a-long-press-for-a-right-click.md): **Move
to…** in a file's menu and a folder's, beside Rename. A file or a folder moved only by a drag onto a folder (0161), and
a drag needs a mouse, or on iOS a long press held on and moved, which 0309 now gives the menu first. Move to… does what
a drop onto a folder does, with a list to choose from: for a finger, for the keyboard, and for anyone who does not drag.

**Status: built.** The owner (2026-12-03) asked for it after 0309.

## The list

Move to… opens a dialog (`MoveDialog.vue`, from the core's FileActions, as Rename's is):

- **The workspace's folders**, the top level first, then each folder under its parent, indented, each by an icon (a
  folder's as the tree draws it). The top level is shown by the workspace's name, as the sidebar does (a drop on the
  name moves a file to the top), not as "the top level", a word from the code. They are the folders
  the workspace's files are in (a new, empty folder holds a placeholder file, as git keeps no empty folder), but
  Kuraa's own (`.kuraa/`), as the tree shows them.
- **The folder it is in now** is shown, marked *already here*, and not offered.
- **A folder is not offered inside itself**, nor in a folder of its own: those are left out of the list.
- **A filter** above the list when there are nine folders or more, matching any part of a folder's path. Filtered,
  each folder is shown by its whole path, and Enter moves it to the first one.
- **One press moves it**, as a drop is one. Cancel or Escape moves nothing.
- **On a touch screen**, each row is 44 pixels tall.

Moved, it is the same move as a drop's (FileActions' `move`): a rename, the open file following it, and the folder it
went to opened in the tree. Into a folder arranged by hand (0093), it goes at the top, as anything new there does
(0306).

## Not decided here

A whole folder (0149, a folder whose contents are one document) is offered like any other folder. A drop onto one is
not possible in the tree, so the list may later leave those out too. Moving several files chosen at once (0150) by
Move to… is built since: [0542](0542-several-moved-together.md). *Done in [1105](1105-small-open-items-the-page.md), for a folder moved in the same
workspace.*

## Tested

In the `phone` project (`touch.spec.ts`): a file moved by a long press, Move to… and a folder tapped, the list's rows
44 pixels tall, its own folder shown but not offered. A folder moved to the top level with what is in it, not offered
inside itself. Cancel moves nothing.
