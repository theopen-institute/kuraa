---
status: done
area: components
---
# 0619 · The app's own files said once

> Answers [0613](0613-what-the-core-review-of-10-december-found.md)'s 2G ("is this the app's own file"). Interprets
> [0093](0093-order-and-compile-over-folders.md) (files named `.kuraa-` are the app's, about their folder),
> [0189](0189-what-a-review-of-the-components-found.md) and [0195](0195-the-workspaces-own-bibliography.md) (the
> workspace's own folder, `.kuraa`) and [0373](0373-files-changed-outside-committed.md) (a new folder's `.gitkeep`)
> as one rule; adds it to feature-kit's `/workspace` (6.1).

**Status: accepted; built.**

## What it was

Which of a workspace's files are Kuraa's, not the writer's, was decided in about a dozen places, each its own way:

| Where | Left out |
| --- | --- |
| The file tree (kernel `buildTree`) | the top `.kuraa` folder; `.gitkeep` |
| The page's file list (`listedFiles.ts`) | names beginning `.kuraa-` |
| Go to file (`FilesList.vue`) | paths beginning `.kuraa/`; `…/.gitkeep` (not a top one) |
| Move to… (`FileActions.vue`), Devices' folders | the `.kuraa` folder and those in it |
| Subdocuments' names in a folder | any name beginning `.kuraa` (`.kuraanotes/` too, a `.kuraa` folder anywhere); `.gitkeep` |
| Compile's book | names beginning `.kuraa-`, `.gitkeep`; a folder named `.kuraa` anywhere |
| Search | paths beginning `.kuraa/`; names beginning `.kuraa-` |
| Links' chooser, another workspace's documents | paths beginning `.kuraa/` |
| The host: import from, move to another workspace | the `.kuraa` folder and what is in it |
| The host: what a component may rename or delete | the `.kuraa` folder (and the core's files, a folder's order) |

## The rule

In the kernel (`app-files.ts`), given to components by feature-kit's `/workspace`:

- **`APP_FOLDER`, `inAppFolder(path)`**: the workspace's own folder is `.kuraa` *at its top*, and what is in it. A
  folder of the writer's named `.kuraa` further down, or one whose name only begins so, is the writer's.
- **`isAppName(name)`**: a name beginning `.kuraa-`, in any folder, is a file about its folder (0093).
- **`isAppPath(path)`**: either. Not shown, searched, ordered, compiled, offered to link to, imported or moved as the
  workspace's.
- **`KEEP_FILE`** (`.gitkeep`) is not the app's: the file list has it, so that the folder is there; each view that
  lists files leaves it out.

writeAtomic's temporary names (`.<name>.kuraa-tmp-<hex>`, [0338](0338-one-way-to-write-a-file-whole.md)) stay the
host's alone: its file list never has them.

## What changed where

- **Subdocuments** lists a folder as the tree does: a `.kuraa` folder further down, and a name like `.kuraanotes`, are
  in its order now.
- **Compile** puts a `.kuraa` folder further down in the book, as the tree shows it.
- **Links' chooser** no longer offers another workspace's `.kuraa-` files (`.kuraa-notes.md`) to link to, as it never
  offered this workspace's.
- **Import from another workspace and Move to another workspace** refuse a `.kuraa-` file on its own, as they refused
  the `.kuraa` folder; a folder moved still takes its own with it.
- **What a component may rename or delete** is unchanged: only the `.kuraa` folder (`inAppFolder`), as components
  keep their own `.kuraa-` files (a set's, a book's, templates').
- Go to file, Move to…, Devices' folders, the file list and search leave out what they did.
