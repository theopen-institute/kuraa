---
status: done
area: sync
---
# 0700 · A workspace's history beside its folder, not in it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0705](0705-every-person-in-a-folder-of-their-own.md), [0716](0716-a-history-found-where-the-home-moved.md) and [0814](0814-narrower-losses-closed.md).
<!-- /made -->

> Follows [0696](0696-a-copied-folder-is-not-that-device.md), whose step 2 (the device key in the key store) this sets
> aside for the workspaces Kuraa makes. Changes where each workspace's git repository is kept on the disk.

**Status: asked for by the owner (2026-12-12); built, steps 1 to 5 (step 5 is [0701](0701-send-a-copy.md)).** Weighing what a zipped workspace
folder carries (0696), the owner asked: *"can we/should we move the .git folder outside of the repo folder itself?"*
They added two things: that the git folder should *"document the location that it expects the folder to be"*, so that
a folder moved by hand is asked after (*"Hey, where'd that folder go?"*) rather than lost, and that the git folder
should stay on the same disk, in a hidden `.kuraa` folder, so nothing costs more space or time. Asked whether that
made a zipped folder safer, and told what it would and would not carry, they said: *"write up the decision record for
moving .git out and start building it"*. Asked *"Why not put everything in a .kuraa folder? Don't we always need
account-specific locations?"* and *"Is 'Histories' the right name? This is a git folder with additional configuration
data, no?"*, they chose `~/.kuraa/repositories` and the name *repositories* (*"yes, make both changes"*), then: *"continue
with this feature until it is completely done"*.

## What was there

A workspace is a git repository, its `.git` folder inside the workspace's folder. Everything the computer knows of
the workspace is there, hidden in the Finder, and goes wherever the folder goes (a zip sent to someone, a shared
drive, a cloud folder, a duplicate):

- **its history**: every earlier version of every file, the text deleted or rewritten among them;
- **its keys and secret** (0696): the device's key, its log in the policy's base, the workspace's secret;
- **who is in it**: people's names, their devices' names, who may read what (`records.json`), when each device was
  last seen and how servers are reached (`hints.json`);
- **what this computer keeps for it**: files deleted a while ago, kept to be put back (0397); the state of documents
  open in rooms; the text read out of PDFs (0213); runs' outputs, renders, drawings; components' own data; other
  devices' data (0319).

0696 made Open a folder… tell a copy apart and never open it as the device it came from, but the copy still carried all
of the above to whoever was sent it. And a `.git` folder in a folder that iCloud Drive or Dropbox keeps is damaged when
the service holds back or evicts its files (0103 moves such a workspace out).

## What is decided

### Where

- `packages/host/src/repositoryHome.ts`: where a git folder goes (`repositoriesFor`), moving one out and back in, the
  pointer, the record, what an open finds (`repositoryState`), whether Kuraa made one (`madeByKuraa`) and moving an
  older one out (`moveOutIfFree`).
- `packages/host/src/hub.ts`: `createNow` and `apartFor` (new, joined and copied workspaces), `openFolder` and
  `openNow` (the checks, step 4's move), `notePlace`, `foundByBookmark` and `found` (step 3), `removeNow` (the history
  taken back in before a workspace is put away, or put away itself where its folder is gone); `hub-routes.ts`:
  `POST /hub/api/workspaces/<id>/found`; `peers/join.ts`: `apart`, for joins and copies; `hub-yours.ts`: a backup's
  copy.
- `packages/host/src/outside.ts`: the history's own files watched where it is (a branch switched or a commit made
  outside the app, heard as `.git/…` in the folder was); `gitProgram.ts`: `upload-pack` given the git folder as git
  says it.
- `packages/platform-kit`: `bookmarks` 1.0; `apps/tauri/src-tauri/src/bookmarks.rs`: a Mac's.
- `packages/client/src/workspaceActions.ts`: Where did it go? (`ask.ts`: a second answer).
- Tests: `packages/host/test/repositoryHome.test.ts` (new, moved, duplicate, nowhere, put away; older ones moved over
  and a coder's left; found by a bookmark and where told), `peopleAtOnce.test.ts` (a join), `bookmarks.rs`'s own,
  `tests/e2e/hub.spec.ts` (a gone folder asked after).
