---
status: done
area: interface
changes: [0061]
---
# 0847 · A folder called by its workspace's name

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

**Status: decided by the owner (2026-12-16); built.** Seeing `shared-workspace`, `shared-workspace-2` and
`shared-workspace-3` in their Kuraa Workspaces folder, holding *App Testing*, *Notes* and *Past Papers*: *"why are
these workspaces getting called "shared-workspace", "shared-workspace-2" … and then staying like that? It's highly
undesirable."* Told why, and offered folders named at the join and moved as a workspace is renamed: *"yes, build both,
and move on every rename"*.

## What it was

[0061](0061-one-name-for-a-workspace.md) gave a workspace one name, kept in it, and left its folder alone: a joined
workspace is copied into a folder chosen before anything of it is known, `shared-workspace` (or `-2`, …), and kept so.
A workspace made here was called by the name given then, and kept that folder however it was renamed after. So the
folders in Kuraa Workspaces said nothing of what was in them, and the Finder, a terminal or a backup showed only
`shared-workspace-N`.

## What is decided

**A folder Kuraa named follows its workspace's name.** It is called by the name as a new workspace's folder is (lower
case, words joined by hyphens: `app-testing`), or by the name and a number where another folder has that already
(`app-testing-2`). A folder called by its name, or by its name and a number, already is left as it is: a rename that
changes only its capitals or its stops moves nothing.

- **Which folders.** One in the folder new workspaces go in that Kuraa named: every workspace made, joined or copied
  there is at first, and one listed before this was if it is still called by its id on the list (as `shared-workspace`
  is), which is how those already joined are called by their names now. Never one the person chose (Open a folder…),
  one elsewhere, a server's (no one looks at its folders) or one that names itself nowhere yet (made before 0061, or
  joined from a server of a sealed workspace whose history has not come yet: called by its name once it does). The
  list says it of each (`follows`).
- **When.** As the workspace opens, before anything opens in its folder: so at start for those already here, and
  right after a join, the node that joined being let go of first and its host connecting anew (a join's node is open
  in the folder, and the name is known only once the copy is in it). And at every rename, made here or on another
  device: the workspace is closed, its edits written and committed, and opened again, as a move out of a cloud folder
  is ([0103](0103-workspaces-out-of-cloud-folders.md)), whoever has it open waiting the moment it is closed.
- **Its history follows.** The history kept beside the folder ([0700](0700-a-workspaces-history-beside-its-folder.md))
  is told where the folder is now, and the folder's bookmark is made again. Its id on the list stays, and with it
  every link to it and what this device keeps for it: only the folder is renamed.
- **A folder the person moves or renames themselves** (found again by its bookmark, or by Find it…) is theirs from
  then on, and stays as they called it.
- **A folder that cannot be renamed** (a file in it held open by another program, on Windows) stays as it is, the log
  saying why, and is tried again as it next opens.

## Not decided

- Whether the id a workspace is joined under (`shared-workspace`), which stays on the list and in the page's
  addresses, should be its name too. Not seen by most people, and changing it would change every link to it.
  *Decided against in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).*
