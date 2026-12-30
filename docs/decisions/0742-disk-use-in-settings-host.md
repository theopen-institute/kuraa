---
status: done
area: servers
changes: []
---
# 0742 · Disk use in Settings › Host

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0895](0895-a-testers-fifth-round-later-reports.md), [0900](0900-a-testers-fifth-round-second-quick-batch.md), [1066](1066-the-state-folder-sorted.md) and [1106](1106-small-open-items-the-easy-ones.md).
<!-- /made -->

**Status: built.** Asked by the owner (2026-12-14): *"a panel in the host settings for local disk storage. It should show
how much is used by the directory, the history, and the kuraa records. Other indicators like number of records would be
useful too."*

## Where it stood

Nothing in Kuraa said what its workspaces take on the disk. Since [0700](0700-a-workspaces-history-beside-its-folder.md)
a workspace's history is no longer in its folder but beside it, under `~/.kuraa/people/<folder>/repositories`, so a
look at the folder in the Finder no longer shows it either; and Kuraa's records (`kuraa/` in the git folder: the records
of who is in the workspace, the base putting them in order, and what this device keeps for it) are in neither place
anyone would look.

## What is decided

1. **A part of Settings › Host, *Disk use*, at its foot**, for the host's owner alone, as the folders themselves are
   ([0047](0047-browser-equals-desktop.md)): not a section of its own
   ([0722](0722-settings-in-parts-under-headings.md)'s parts, in the section it belongs to).
2. **Each workspace on the hub's list, a row**, with three columns, each in bytes on the disk (as `du` counts them, a
   file's blocks) and a count under it:
   - **Folder**: the workspace's folder, without the pointer to its history (or a `.git` folder in it); its files.
   - **History**: its git folder without Kuraa's folder in it; the versions its `HEAD` holds.
   - **Records**: Kuraa's folder in the git folder (`kuraa/`); the records this device holds (`records.json`).

   A part not to be found (a folder gone, a history not here) is a dash. A workspace a server took out and keeps a while
   is left off.
3. **The whole, above the table**: how much in all, for how many workspaces, and how much is free of how much on the
   disk new workspaces go to. Past eight workspaces, the table is folded under a line, the whole still said.
4. **Read from the disk as Settings opens** (`GET /hub/api/disk`, owner only), one workspace after another, never kept:
   it is right each time it is looked at, and asked twice while it adds up, the same reading answers both.

## Not decided

- What else Kuraa keeps on the computer besides its workspaces (the packages and tools folder, a person's folder in
  `~/.kuraa`, caches) is not counted here. *Done in [1106](1106-small-open-items-the-easy-ones.md).*
  *Partly built in [0900](0900-a-testers-fifth-round-second-quick-batch.md) and
  [1066](1066-the-state-folder-sorted.md); left: packages and tools, and caches.*

## Later

- A way to make a large history smaller from here (git's own tidying), or to say which files make it large. *Smaller: settled by [0756](0756-past-versions-of-large-files-fetched-when-opened.md) (past versions of large files let go of, the setting beside Disk use); which files make it large still open.*
  *Settled: said in [0744](0744-a-workspaces-health-in-settings-workspace.md) too, and kept there.*
