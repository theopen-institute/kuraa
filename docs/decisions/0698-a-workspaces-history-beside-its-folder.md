# 0698 · A workspace's history beside its folder, not in it

> Follows [0696](0696-a-copied-folder-is-not-that-device.md), whose step 2 (the device key in the key store) this sets
> aside for the workspaces Kuraa makes. Changes where each workspace's git repository is kept on the disk.

**Status: asked for by the owner (2026-12-12); step 1 built, steps 2 to 5 proposed.** Weighing what a zipped workspace
folder carries (0696), the owner asked: *"can we/should we move the .git folder outside of the repo folder itself?"*
They added two things: that the git folder should *"document the location that it expects the folder to be"*, so that
a folder moved by hand is asked after (*"Hey, where'd that folder go?"*) rather than lost, and that the git folder
should stay on the same disk, in a hidden `.kuraa` folder, so nothing costs more space or time. Asked whether that
made a zipped folder safer, and told what it would and would not carry, they said: *"write up the decision record for
moving .git out and start building it"*.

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

### Where the history is kept

**A workspace Kuraa makes keeps its history (its git folder) outside its folder, on the same disk.** The folder holds
the workspace's files, its committed `.kuraa/` settings, and one small hidden file, `.git`, saying where the history is:
`gitdir: <path>`, git's own way (`git init --separate-git-dir`, as submodules and linked worktrees are kept). Git, and
every program that uses git, works in the folder as before; libgit2 and the git program both follow it (tried on both,
with libgit2 alone and with the program beside it).

Where, by the disk the folder is on:

| The folder is on | Its history is kept in |
|---|---|
| the disk this hub keeps its data on (the computer's own disk, for the app) | `Histories/` beside the hub's list of workspaces (`~/Library/Application Support/kuraa/…/Histories` for the app) |
| another disk (an external drive) | `.kuraa/<this account>/Histories/` at that disk's top, readable by this account alone, as macOS keeps `.Trashes` |
| a disk whose top cannot be written (a network share, a locked disk) | the first row's, with the costs below |

So space goes where the workspace is, putting a deleted file back stays a move on one disk (0397), a drive carries its
workspaces whole (taken to another computer, its history is on it), and a workspace in a cloud folder (on the computer's
own disk) has its history outside the cloud folder. The pointer is the history's full path, so a folder moved anywhere
on the computer still finds it; a disk renamed or mounted elsewhere (`Archive` → `Archive 1`), whose histories are no
longer where their pointers say, is looked in again: the same place under `.kuraa/` at the top of the disk the folder is
on now, the pointer written anew. (A pointer relative to the folder would survive the disk's renaming, but not the far
commoner move of the folder.) Each history's folder is named for its workspace and a
few random letters (`Novel-3f9a2c.git`), so a person looking can tell whose it is.

### The history says where its folder is

The history records the folder it belongs to (`kuraa.folder`, Kuraa's own setting, its real path). Not git's
`core.worktree`: with it, git in a duplicate of the folder would work on the original. Each time a workspace opens
(at start, and by Open a folder…), the hub follows the pointer and compares:

| What it finds | What that is | What is done |
|---|---|---|
| the history names this folder | as it should be | opened |
| the history names a folder that is gone, or no longer points to it | **moved** by hand | the record follows; the list's entry too, where the list had the old place |
| the history names another folder, still there and still pointing to it | a **duplicate** (the Finder's, or a copy on this disk) | asked: opened as a separate workspace of its own, with a copy of the history of its own (never two folders on one history) and nothing of the workspace's sync (0696's *own*); refused at start |
| the pointer leads nowhere | a **copy from elsewhere** (sent, or a cloud folder synced from another computer) | plain files: Open a folder… offers to use it as a workspace, as for any folder, the pointer taken away |
| a pointer with no record of Kuraa's | a repository someone keeps that way themselves | opened as it is, as one with `.git` inside |

### A folder moved by hand is asked after (step 3)

A workspace on the list whose folder is gone asks *"Where did "Novel" go?"*, with **Find it…**: the folder chosen is
checked against the history's pointer, and the record and list follow. On a Mac the list keeps a bookmark of each
folder, which follows a move or a rename on its disk, so the question comes only for a move to another disk, or a
folder deleted. Opening the moved folder with Open a folder… answers it too (above).

### What a copied folder carries then

Its files, its private spaces' files (0066: whoever reads a space holds its files in the folder, beside the rest), the
hidden `.kuraa/` (its name, settings, codebook, sources, and what was imported from other workspaces, 0415), and the
pointer. None of the history, keys, secret, people or caches. **Send a copy…** (step 5) is for the rest: a copy without
private spaces, saying what `.kuraa/` holds.

### What is left as it is

- **A folder that comes with its own `.git` folder** (Open a folder… on a repository someone keeps, a coder's) keeps it
  there: its history is its owner's to place. 0696's guard is for these.
- **The command line** (`kuraa-host --dir`) works in a folder as it is, either way.
- **A server's workspaces** (0099) are the server's own, never copied by hand: left as they are until there is a
  reason.

## Costs

- **The folder is no longer the whole workspace.** A copy made by hand of the folder alone is its files. A person who
  backs up only their Documents folder backs up no history (the app's data is in Library). Kuraa's own copies (your
  workspaces on all your computers, 0376; personal backups, 0445; the other devices) are where history is had again.
- **A history is found only through its folder's pointer, or the list.** Deleting a workspace (0545) takes its history
  away with it; a folder deleted by hand leaves its history in `Histories/` until Kuraa notices (step 3 asks).
- **Opening checks one more thing**: reading the pointer and one setting, and the recorded folder's pointer for a
  duplicate.

## Steps

1. **New workspaces** (Add a workspace › New, and a plain folder made one by Open a folder… › Use this folder) made
   with their history beside them; every open checks the history's
   record (moved, duplicate, nowhere, as above); Open a folder… follows a moved workspace, asks for a duplicate, and
   offers a folder whose history is nowhere as plain files; a workspace deleted takes its history back in first. *Built.*
2. **Joins and copies** (an invite link, your workspaces on all your computers, a backup's copy) made the same way.
3. **Where did it go?**: a listed workspace whose folder is gone asks for it; bookmarks on a Mac.
4. **Existing workspaces moved over**, each as it opens while nothing else holds it: its `.git` folder moved beside it,
   the pointer written, said once in a notice. A workspace whose folder is on a disk whose top cannot be written stays.
5. **Send a copy…**, its own decision.

## Not decided

- **A phone**: the workspaces are in the app's own folder there, and the Files app can share them. Step 1 is the same
  there ([0221](0221-a-host-on-phones.md) step 9: nothing special for phones), but is untried on one.
- **Windows and Linux** disks: a disk's top is found by where the device number changes going up the folders; drive
  letters and mount points both work that way, untried.
- **A USB stick without permissions** (exFAT, FAT): whoever has the stick reads its `.kuraa/`. No worse than a `.git`
  inside the folder, but 0696's step 2 (the device key in the key store) would still help there.

## Where

- `packages/host/src/historyHome.ts`: where a history goes, moving one out, the pointer, the record, and what an open
  finds (`historyState`).
- `packages/host/src/hub.ts`: `createNow` (new workspaces), `openFolder` and `openNow` (the checks), `removeNow` (the
  history taken back in before a workspace is put away).
- `packages/host/src/outside.ts`: the history's own files watched where it is (a branch switched or a commit made
  outside the app, heard as `.git/…` in the folder was); `gitProgram.ts`: `upload-pack` given the git folder as git
  says it.
- `packages/host/test/historyHome.test.ts`.
