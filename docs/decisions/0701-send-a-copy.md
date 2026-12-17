---
status: done
area: sync
---
# 0701 · Send a copy…

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0876](0876-the-invite-and-move-pages-say-less.md).
<!-- /made -->

> Step 5 of [0700](0700-a-workspaces-history-beside-its-folder.md), which keeps a workspace's history beside its folder,
> and follows [0696](0696-a-copied-folder-is-not-that-device.md). Adds an action to Settings › Workspace.

**Status: built (2026-12-12).** Asked of 0700 by the owner: *"continue with this feature until it is completely
done"*, Send a copy… being its last step, its own decision.

## What was there

To give a workspace to someone who is not in it (a supervisor, an editor, a colleague with no Kuraa), a person zipped
its folder in the Finder. Before 0700, that zip carried the whole history (every deleted sentence), the device's key,
the workspace's secret and who is in it (0696). Since 0700 the folder no longer holds any of those. But it still holds:

- **the files of private spaces** the person reads (0066: they lie in the folder beside the rest);
- **files not yet committed**, as they are on the disk;
- **the pointer** to the history (`.git`), useless to anyone else and refused by Kuraa elsewhere as plain files (0700).

## What is decided

**Settings › Workspace has *Send a copy…***, for anyone who has the workspace open. It says what the copy holds and what
it does not, then saves a zip where the person says: the desktop app's save dialog, a phone's share sheet, a browser's
downloads (the platform's `save`, 0369).

| The copy holds | It does not hold |
|---|---|
| the workspace's files as everyone in it has them: the branch's last commit, with what is open committed first | its history: earlier versions, deleted text |
| its settings (`.kuraa/`): its name, format, codes, sources, styles, and what it imported from other workspaces (0415) | the files of private spaces, which are kept on refs of their own and never on a branch (0066) |
| one folder named for the workspace, its files inside | who is in it, their devices, keys, the secret (all in the git folder) |

The zip is made from git, not from the folder (`GET /api/workspace/copy`), so it holds what the workspace holds, not
whatever lies in the folder. Its name is the workspace's, with what systems refuse in a file's name replaced
(`Novel: a draft` → `Novel- a draft.zip`).

Opened by someone with Kuraa, the folder is plain files with Kuraa's settings: Open a folder… makes it a new workspace
of their own (0696, 0700). Opened by someone without, it is Markdown files and their pictures, in folders.

## Not decided

- **A copy with its history** (a git bundle of the branch, no spaces): for someone who is to continue it elsewhere
  with its past. Asked for by no one yet; an invite link is the way to share a workspace with its history.
- **A copy of part of it** (a folder, a document with what it links to): a render's *made from* (0081) does the
  latter for a document's output.
- **Leaving anything of the workspace's own out** (its settings, what it imported): the copy is what everyone in it
  has, said before it is saved.

## Where

- `packages/host/src/http.ts`: `GET /api/workspace/copy` and `copyName`.
- `packages/client/src/workspaceActions.ts`: `sendCopy`; `SettingsWorkspace.vue`: the button; `strings/shell.ts`:
  `menu.sendCopy…`.
- `packages/host/test/sendCopy.test.ts`.
