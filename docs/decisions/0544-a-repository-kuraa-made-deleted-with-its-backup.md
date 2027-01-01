---
status: done
area: sync
changes: [0036, 0466]
---
# 0544 · A repository Kuraa made, deleted with its backup where you tick it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1076](1076-a-fork-backed-up-in-a-place-of-its-own.md) and [1077](1077-a-backup-of-its-own-for-each-copy.md).
<!-- /made -->

> Changes [0466](0466-a-backup-made-with-the-workspace.md)'s *removing a workspace or a backup never touches the
> repository* (from [0036](0036-backups.md)), for a repository Kuraa made alone. `kuraa.backup-kinds` 1.1 → 1.2,
> `kuraa.backups` 1.0 → 1.1. `PROTOCOL` is unchanged.

**Status: built.** The owner asked (2026-12-08): *"There should be a way from the app to delete a GitHub repo that it
created… Only be able to delete ones created by Kuraa, obviously. Otherwise, we could get into some trouble. Is this a
good idea?"* Shown the shape below (kept by GitHub's id, checked before deleting, an unticked box, the token's
`delete_repo` scope), *"Yes, go ahead"*.

## Why

Since 0466, Add a workspace makes a private repository on GitHub for each new workspace, ticked at first. Test
workspaces and ones given up leave their repositories behind, and Kuraa offered no way to take them away: you went to
GitHub and deleted each by hand, the token Kuraa held for making them unused for undoing them.

## What is decided

### 1. Which repository Kuraa made is kept, by the id its site gave it

`BackupMaker.make` may give the repository's id as the site knows it (`{ url, id }`, `@since kuraa.backup-kinds 1.2`):
on GitHub its numeric id, the same while it is renamed or moved. The core keeps it with the backup in your settings
(`backup:<workspace>/<name>` → `{ kind, url, made: { site, id } }`), only where its kind can delete what it made. That
is what says Kuraa made it: not the address (another repository may be given one's old name), nor the description
Kuraa writes (*Kuraa workspace: …*, which anyone can write). A backup added by its address has no `made`, nor does one
made before this, so none of those is ever deleted from Kuraa: delete those on the site.

A computer with an older Kuraa reads such a backup as before, ignoring `made`, and removes it as before.

### 2. A kind of backup may delete what it made: `kuraa.backup-kinds` 1.2

`BackupMaker.delete({ id, url, site, token, user }, { fetch, log })`, optional. The core gives it the site's token and a
`fetch` that reaches the maker's `hosts` alone, as `make` has (0466). It deletes that repository and no other, or throws
in words for people and deletes nothing.

The personal backup's, on GitHub (`github.ts`): whose the token is (`GET /user`); the repository by its id (`GET
/repositories/:id`), never by name; then it is left, saying why, where it is **no longer the token's own** (moved to
someone else or an organisation), **public**, has **forks** (deleting a private repository deletes its forks), or
**anyone else** may reach it (a collaborator but its owner, or someone invited: `GET …/collaborators`,
`…/invitations`); where GitHub would not say, it is left too. Only then `DELETE /repos/:owner/:name`, by its name now.
One GitHub no longer shows the token is not taken as deleted: the error says it may be gone already, and to remove the
backup without deleting.

Deleting needs more than making: a classic token the **`delete_repo`** scope beside `repo` (GitHub gives neither with
the other); a fine-grained one *Administration: read and write*, which 0466 asked for already. A token without it is
said, and nothing is removed. The token's help says so. GitHub keeps a deleted repository 90 days, to restore from the
account's Settings › Repositories.

### 3. Asked as the backup is removed, unticked: `kuraa.backups` 1.1

`BackupView.made: { site }` marks a backup whose repository Kuraa made and can delete from here, and
`remove(name, { repository: true })` deletes it before removing the backup (`DELETE /api/backups/:name?repository=1`;
409 and why where it could not be, the backup kept). In Settings › Components › You › Personal backup, **Remove** on
such a backup asks first, in the panel: *Remove the backup at …?*, a box **Also delete its repository on github.com**,
**unticked**, a line on what it deletes and that GitHub keeps it 90 days, and **Remove** (**Remove and delete** while
ticked) or **Cancel**. Any other backup is removed at once, as before, and its repository is never touched.

Only on a computer of yours (`managePerson`): not from a seat on a server (0382), which keeps your token but where a
deletion is not what a browser elsewhere should reach; there such a backup has no `made` and is removed as before.

## Not decided here

- **Removing a workspace** from your list offers no deletion: it leaves its folder on this computer, and your other
  computers keep it and its backup. Open it and remove its backup first. A workspace deleted for good, everywhere, would
  be the place for it. *Decided against in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md): removing one deletes nothing.*
- Repositories made before this (no id kept) are not matched by name or description: delete them on GitHub. *Decided against: no id was kept to match them by.*
- Archiving instead of deleting (undoable, `repo` scope alone) was weighed: it leaves the repository in your list,
  which is what this is to end. *Decided against: it leaves the repository in your list.*
