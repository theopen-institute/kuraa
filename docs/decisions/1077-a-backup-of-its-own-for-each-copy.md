---
status: done
area: people
changes: [0422, 0466, 0544, 0914, 1069, 1070, 1075]
replaces: [1076]
---
# 1077 · A backup of its own for each copy

**Status: done (2026-12-28).** Replaces [1076](1076-a-fork-backed-up-in-a-place-of-its-own.md), written the same day and
never released.

## Why

A fork and the workspace it came from mixed at a shared backup address, as a backup is merged from as well as pushed to
(1076 shows how). 1076 gave each a place of its own in the one repository. The owner: *"Wouldn't it be better to just ask
the user to input a new address? Keeping multiple different forks on a single backup is really strange."* It is: the
site's page shows one of them, whoever may read the repository reads all, and deleting it deletes every one.

## What it decides

1. **An address holds one workspace.** One that another workspace of yours is backed up at is refused, with why. *Built*
   (`Backups.add`).
2. **A copy of a workspace that is backed up gets a repository of its own**, where Kuraa made the original's
   ([0466](0466-a-backup-made-with-the-workspace.md)): made on the same site, with the token kept for it, and named after
   the copy. This holds for a fork your copy moves to (1069), and for a copy made or joined beside
   ([0914](0914-a-workspace-unsealed-by-its-owners-choice.md), [1070](1070-forks-made-beside-and-known-of.md),
   [1075](1075-a-claim-joined-beside-the-copy-here.md)), which had no backup, and nothing said so. *Built*
   (`copyBackups.ts`, `Hub.backedUpToo`).
3. **Where none can be made, you're asked for an address.** The original's address was pasted, or there is no token, or
   the site refuses or doesn't answer within 15 seconds. The copy says it has no backup, and where the original's is, with
   **Add a backup…** and **Dismiss**. It's said until a backup is added, on this or another computer of yours. *Built*
   (`backupWanted.ts`, `wanted` in `/api/backups`). Where the original has several, each that no repository was made for is
   asked for in turn. Until 0.39.1 one made was enough for the rest to go unsaid (the audit of 28 December).
4. **The original's backup stays as it is.** It's how that workspace comes back if you want it.
5. **What is written in a fork never goes to a backup of the workspace left**, from the moment of moving on. Kept from
   1076. *Built* (`Backups.ours`).
6. **A repository Kuraa made isn't deleted while another workspace of yours is backed up there**, as two computers could
   still give one address at once. Kept from 1076. *Built* (`Backups.remove`).

## Later

- An address emptied of its backup in Kuraa still holds what was there. Another workspace backed up there afterwards takes
  that in. The wiki says to give each a new, empty repository. *Known limit.*
- Two computers of yours moving to the same fork at the same moment, before either hears of the other, each make a
  repository. The fork is then backed up at both. *Known limit.*
