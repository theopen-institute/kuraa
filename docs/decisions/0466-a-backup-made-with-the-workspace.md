---
status: done
area: sync
---
# 0466 · A backup made with the workspace: a repository on GitHub for each new one

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0534](0534-adding-a-workspace-says-how-it-goes.md), [0544](0544-a-repository-kuraa-made-deleted-with-its-backup.md) and [1077](1077-a-backup-of-its-own-for-each-copy.md).
<!-- /made -->

> Adds to [0422](0422-the-personal-backup-a-persons-feature.md) (the personal backup, a person's feature) and to
> [0442](0442-your-servers-take-your-new-workspaces.md) (what Add a workspace hands a new workspace to). `kuraa.backup-kinds`
> 1.0 → 1.1. `PROTOCOL` is unchanged.

**Status: built.** The owner asked: *"is there any way to hook the app up to GitHub so that it automatically creates a
GitHub repository when you create a workspace? I have already given the app my GitHub key for everything… Does it
require a new component type?"* Shown that it needs no new kind of component (the personal backup already keeps a
token for github.com, shared among their computers, and a backup added is kept in their settings for each computer to
push to), only the step of making the repository; *"Yes, go ahead"*.

## Why

To back a workspace up on GitHub you made an empty private repository there yourself, copied its address, and pasted it
into Settings › Components › You › Personal backup. Kuraa already holds a token for the site that could make it.

## What is decided

### 1. A kind of backup may make a repository: `kuraa.backup-kinds` 1.1

`BackupKind.make` (optional, `@since kuraa.backup-kinds 1.1`), a `BackupMaker`:

```ts
make: {
  sites: ['github.com'],           // offered where a token for one of them is kept
  hosts: ['api.github.com'],       // what its fetch may reach, over https alone
  label: 'Back up to GitHub',      // what the box in Add a workspace says
  make({ name, site, token, user }, { fetch, log }) → { url },   // a private, empty repository: its https address
}
```

The core gives it the token kept for the site (`online/<site>`, here or shared from the person's other computers, 0440)
and a `fetch` that reaches the maker's `hosts` alone (network.ts's check, as a feature's credentials' is). It runs
only on the computer the workspace is made on. A kind with no `make` is offered as before: by address alone. Not a new
point, nor a new kind of component: what a backup is copied to is still a git address the core pushes to and fetches
from (0422 §1).

### 2. The personal backup makes one on GitHub

sync-git's `git` kind makes one on github.com (`github.ts`): whose the token is (`GET /user`), then a **private, empty**
repository (`POST /user/repos`, `auto_init: false`), named after the workspace in what GitHub takes (letters, digits,
`.`, `-`, `_`; others become dashes; accents dropped; `kuraa-workspace` for a name of none of those), with `-2`, `-3`, …
where the name is taken, in the account the token reaches. Its description says it is a Kuraa workspace. Other sites
(GitLab, Gitea) are not decided: each has an API of its own, and each would be a site of a maker.

A token that may not make repositories is said in words: a classic token needs the `repo` scope; a fine-grained one,
access to all repositories with Administration and Contents: read and write (one for selected repositories could
neither make the new one nor push to it). The token's help says so.

### 3. Ticked in Add a workspace, at first

Under a new workspace's name, beside your servers (0442), a box for each maker on a site whose token is kept (**Back up
to GitHub**), **ticked**, with a line on what it makes. The hub's `GET /hub/api/backup-offers` lists them (the owner's,
where new workspaces are made and your settings kept); `POST /hub/api/workspaces` takes `backups: [key]`
(`sync-git.git@github.com`). The workspace is made, then each repository, then kept as the workspace's backup in your
settings (`Backups.add`, as an address pasted is), so each of your computers copies to it, and the first push goes out.

**One not made stops nothing**: the workspace is made and opens, the dialog saying which and why first (as a server
that did not take it is said), with where to add one later. No setting remembers the box unticked: it is ticked each
time a token is kept, since a backup is what was asked for; one could be added if unticking it becomes the habit.

**Not decided here:** a button to make one for a workspace that has none (Settings › Components › You › Personal
backup still takes an address), which would raise the page's `kuraa.backups` too; an organisation's account rather than
the token's own; a repository made public. Removing a workspace or a backup never touches the repository (0036).
