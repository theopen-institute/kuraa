---
status: done
area: sync
---
# 0445 · A workspace copied from its backup

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0782](0782-what-a-copy-and-a-backup-say-of-how-they-stand.md), [0788](0788-a-workspace-from-a-repository.md), [0789](0789-one-of-your-workspaces-from-its-server.md) and [1076](1076-a-fork-backed-up-in-a-place-of-its-own.md).
<!-- /made -->

> Asked by the owner (2026-12-06), after [0440](0440-credentials-on-all-your-computers-by-default.md): *"investigate
> and suggest a way forward for 4 as well"* (copying a workspace from your list when none of your computers that hold
> it is on), then *"go ahead with 4 as recommended"*.

**Status: decided by the owner; built.** Decides what [0422](0422-the-personal-backup-a-persons-feature.md) left open
(*Restoring a workspace from a backup*) and what [0115](0115-a-personal-backup.md) said a backup could not yet do.
`PROTOCOL` and the contracts are unchanged.

## What was there

A workspace in your list ([0376](0376-your-workspaces-on-all-your-computers.md)) was copied only from a computer of
yours that holds it, which had to be on. Its personal backup, which your settings keep for it by its id (0422), held its
history, but 0115 said a backup could not bring a workspace back alone: it holds no policy record, and nothing that says
which workspace it is.

Since 0376 that is no longer so. The workspace's entry in your settings, sealed for your own computers, holds what a
copy is made by: its id, its secret, its genesis, its branch and its records. The backup has only to bring the history.
And since 0440, the token the backup's site asks for is in your settings too.

## Decided

1. **A workspace in your list is copied from its backup where none of your computers holding it answers.** Your
   computers are tried first, as before; where the workspace has a backup, they are waited for 15 seconds, not two
   minutes, and then it comes from the backup. A computer that answers and refuses (you are out of the workspace) is
   not passed over for the backup.
2. **A workspace no computer of yours holds any longer is still offered, from its backup.** This is the case after a
   lost computer: a new one, signed in (the welcome, 0387), offers every workspace that has a backup.
3. **What is copied:** the workspace made from its entry in your settings, as a copy from a device makes it (its
   identity adopted, its genesis pinned, its records taken); the backup's branches fetched, with the token for its site
   (kept here, or sealed in your settings by another computer of yours, 0440), or this computer's own git sign-in; its
   branch checked out. The backup's remote is kept, marked as the backup's, so the workspace syncs with it from then
   on. Several backups: each tried in turn until one has the branch.
4. **What is not copied: what only some may read** (its spaces, 0066), which never goes to a backup. It comes from the
   first device of the workspace met, as the copied workspace finds the others whenever one is on.
5. **Taken as it comes**, as what a backup brings in is taken as your own device's work (0115): the backup is yours, at
   an address your settings keep for that workspace. Other members still judge what this device sends them by what you
   may change.
6. **Said where it came from.** The menu offers *Open "Grant" here… (in your backup at github.com/ada/notes-backup)*
   where no computer holds it; the question before copying says the backup is the fallback; the notice after it says
   *copied from your backup at …*. A backup of a kind you turned off (Settings › Components › You) is not copied from.

## Why

- **A backup is most needed when your computers are not there.** A lost or broken laptop, or the only computer holding
  a workspace turned off, should not keep you from your work.
- **Fifteen seconds** is long enough for a computer of yours on the same network or online to answer, so a copy usually
  comes from one (faster, and bringing the spaces too); short enough not to leave you waiting on one that is off.

## How it is built

`copyFromBackup` (peers/join.ts) beside `copyFromDevice`, which now says when no device answered (`Unreached`) apart from
one refusing; the hub's copy of one of your workspaces (`openYours`) falling back to it; `backupSignIn`
(shared-credentials.ts) for the token before any workspace is open; the list of your workspaces (`offered`) naming each
one's backups; the app's menu, question, notice and welcome saying so.

Where it was wrong (fixed 2026-12-07): the 15 seconds were passed to `copyFromDevice` as its `timeoutMs`, which was also
its fetch retries' deadline, so a computer that let the copy in near the end of them, and was still weighing its vouch,
had no time left to serve git: the copy stopped with a plain error, not `Unreached`, and the backup was never tried. Only
the wait to be let in is shortened now; the fetch keeps its two minutes from the start
(`packages/host/test/copy-from-device.test.ts`).
