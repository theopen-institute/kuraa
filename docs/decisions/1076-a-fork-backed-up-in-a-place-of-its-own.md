---
status: done
area: people
changes: [0422, 0445, 0544, 1069]
---
# 1076 · A fork backed up in a place of its own

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [1077](1077-a-backup-of-its-own-for-each-copy.md).
<!-- /made -->

**Status: done (2026-12-28).** What [1069](1069-a-fork-is-a-workspace-of-its-own.md) left for later: a fork and the
workspace it came from share a backup's address where both are yours.

## What went wrong

A fork you go on in keeps the backups of the workspace you left (1069 §6), at the same addresses. A backup is more than a
copy: every few minutes its branches are fetched and merged in, as work from another computer of yours
([0039](0039-online-copy.md), [0115](0115-a-personal-backup.md)). So where one computer of yours was in the fork and
another still in the workspace before:

- **the fork's work went into the workspace before**, and from there to everyone in it, as yours;
- **that workspace's work went into the fork**, also as yours, that of someone the fork was made to leave out included.

Nothing was lost or overwritten, as a backup is never force-pushed. But the two became one again, with nothing said.
`fork-backup.test.ts` showed it before the change. Two workspaces given one address by hand did the same.

And **Also delete its repository** ([0544](0544-a-repository-kuraa-made-deleted-with-its-backup.md)) was offered on
both, so either could delete the other's backup.

## What it decides

1. **An address keeps one workspace's branches as its own, and any other's apart.** The first workspace there is kept as
   before (`refs/heads/…`, `refs/spaces/…`). Another of yours is kept under `refs/kuraa/workspaces/<its ID>/`, which
   only its own backup fetches and pushes. A backup says so in your settings (`apart`), so each computer of yours uses
   the same place. *Built* (`backupPlace` and its neighbours in `syncGit.ts`; `backups.ts`).
2. **A fork gone on in takes the backups in a place of its own.** It's backed up from the start, with nothing to set up
   and nothing to say. *Built* (`backupsForFork`, `you.ts`).
3. **So is a workspace given an address that another of yours has already.** *Built* (`Backups.add`).
4. **Each comes back from its own place** ([0445](0445-a-workspace-copied-from-its-backup.md)). Given the address alone,
   Kuraa takes the workspace whose branches are the repository's own; the others are in your list. *Built*
   (`copyFromBackup`, `byBackup`).
5. **A repository Kuraa made isn't deleted while another workspace of yours is backed up there.** The box isn't offered,
   and the host refuses. Once one is left, it's offered again. *Built* (`Backups.remove`).
6. **What is written in a fork never goes to a backup of the workspace left**, even in the moment before the fork's own
   backups are in your settings, or where they couldn't be written there. *Built* (`Backups.ours`).

## What it costs

A git site's page shows the branches of the first workspace alone. The fork's are in the repository, and git fetches them
by name, but the page doesn't list them.

## Later

- An address emptied of its backup in Kuraa still holds what was there. Another workspace backed up there afterwards takes
  that in. Give each a new, empty repository, as the wiki says. *Dropped: left open again in [1077](1077-a-backup-of-its-own-for-each-copy.md).*
