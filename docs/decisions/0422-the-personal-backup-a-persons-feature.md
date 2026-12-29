---
status: done
area: sync
changes: [0059, 0115, 0382, 0383]
---
# 0422 · The personal backup, a person's feature on the core's copying

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1076](1076-a-fork-backed-up-in-a-place-of-its-own.md), [1077](1077-a-backup-of-its-own-for-each-copy.md) and [1086](1086-connections-a-line-each.md).
<!-- /made -->

**Status: built (2026-12-06).** Builds 0418's worked example (*Personal backup*) and the part of 0418 §9
that is the syncs' (a sync is a destination for the workspace's history, so its kind is the core's point). Changes
[0115](0115-a-personal-backup.md) (where a backup's address is kept), [0382](0382-a-seat-keeps-its-persons-backup.md)
and [0383](0383-a-phone-keeps-a-personal-backup.md) (how a seat and a phone get it), and
[0059](0059-online-copy-is-a-component.md) (what the component is). `PROTOCOL` is unchanged.

The owner asked whether the backup could be encapsulated completely, reaching the rest of Kuraa only through published
hooks. Shown that it could not yet (it is a run component, `kuraa.run.syncs` 1.0, and the core holds eight pieces that
exist for it alone), and that a person's feature cannot have a part per workspace while a backup is kept per workspace,
in each repository's git config:

> "Yes, this should be a personal setting, not a workspace setting. Please get started."

## Why

0418 says what stays in the core and what the component says:

- **The core keeps the copying**: git's fetch and push, the merge, and how what comes back is judged, as the person's own
  work, alike on every device (0025, 0115). A backup component can never loosen that.
- **The component says where the history goes, and with which account.**
- **It is the person's**, following them onto each of their devices, seats and phones.

Today none of that holds:

- **Where is the device's.** Each computer keeps its own list (`kuraa.online` in each repository's git config). A backup
  added on the laptop is not on the phone until it is added there too, address and all.
- **The component does the copying.** `OnlineCopies` (sync-git) runs fetch, push and the retry loop itself, through a
  `SyncGit` the core hands it and a `bringIn` that is the trust rule. It is the core's work in a component's code.
- **The core knows it by name.** `host.syncs`, the `/api/syncs` routes, the `syncs` kind of credential, the seat's
  bounds, the hub's sync notices, Sync now, the closing push, the command line's `kuraa-host backup` and the client's
  `SyncsSection` are each written for it.

## Decided

### 1. The core does the copying

What `OnlineCopies` does moves into the host (`backups.ts`), as the core's: each backup pushed to a few seconds after a
commit, fetched, merged and pushed every few minutes as the budget paces it (0389), on Sync, and before the host stops
(0412); a push refused because the copy moved followed by fetch, merge and push, never forced; what comes in judged as
this person's own device's (`asOwnDevice`, 0115); a seat's bounds (0382) kept. Nothing of this is a component's any more.

### 2. A point for where history is copied to: `kuraa.backups` 1.0

The core's point, in feature-kit beside `kuraa.compile-folder` and the rest (0417 §5). A contribution is a **kind of
backup**: what people call it, a sentence on it, an example address and help, and what it signs in with. It is data,
contributed from the feature's definition (`defineHost({ contributes })`), so it runs nothing.

```ts
contribute(BACKUPS, {
  id: 'git',                               // the kind, under its feature's id: a backup is kept as `<feature>.<kind>`
  label: 'Personal backup',
  description: '…', placeholder: 'https://github.com/you/notes-backup.git', help: '…',
  credential: { label: 'Token', perSite: true, travels: true, check },   // one for each site
});
```

Every kind is a git address today, which the core fetches from and pushes to: a kind is how it is described and signed
in to, not how it is copied. A kind that copies some other way (a bundle in a folder, an object store) would need more of
the point, and a record of its own.

**`kuraa.run.syncs` leaves**, with run-kit's `Sync`, `SyncContext`, `SyncGit`, `SyncSession` and `syncs` on a run
component. A manifest naming it is refused by name, saying where it went. run-kit's version is not raised for it: the
kit is not yet published (0417), and no component outside this repository brought a sync.

### 3. Your settings keep the addresses

The addresses are your settings (0205), one setting each, as your workspaces are (0376):

| Setting | Holds |
|---|---|
| `backup:<workspace id>/<name>` | `{ kind, url }`: a backup of that workspace, of that kind (`sync-git.git`), at that address; null once removed |

- **By the workspace's own id** (`kuraa.workspace`), the same on each of your computers, so a backup added on one is
  kept on all of them, each pushing to it and fetching from it as it runs that workspace. Each its own setting, so two
  computers adding one at the same time both keep theirs (merged as every setting is, the later change winning).
- **A workspace that does not sync yet starts to** as a backup is added to it, as a new one does since 0376: it then has
  an id your other computers know it by, and it is listed among your workspaces.
- **Not sealed.** A seat reads them (it keeps its person's backups, 0382), and a seat opens nothing sealed (0384). So
  anyone holding a copy of your settings (a server holding a seat's, your own backup of them) reads which workspaces, by
  id, you keep backups of and at which addresses. An id finds nothing without the workspace's secret, and the
  repositories are private; the tokens stay sealed or the seat's own, as before.
- **The repository's git config is a cache.** Each backup has a remote, found by its address or made for it
  (`online-<owner>-<name>`, from the address) and marked as the backup's (`remote.<name>.kuraaonline`), made and
  removed as your settings change; a remote that is not marked is never removed. `kuraa.online` is read no more.
- **Moved once.** As a workspace opens where your settings are kept, each backup its git config names (`kuraa.online`)
  is written into them, and the config entry taken away. The remote stays, under its name.
- **A seat copies only to an https address** among them (0382's bounds): a path or an ssh address is on your own
  computer's terms, and on a server it would reach the server's files or its keys.
- **The tokens travel as they were meant to.** The names your settings seal credentials under left out the backups'
  (`online/<site>`) and the features' keys (`features.<id>/…`), so neither went to your other computers, whatever their
  switch said; both are now let through.
- **Where no settings of yours are kept, there is no backup**: a server's own hub, as since 0115; a computer with no
  identity yet, until it has one; `pnpm dev`, which leaves your settings to the desktop app (0205), unless
  `KURAA_YOU=on`. There the backups are listed, and the panel says where to add one, but offers no address
  (`canManage` false). **`kuraa-host backup` goes**: the command line keeps no settings of yours.

### 4. The feature: a person's, with no part

`@kuraa-writer/sync-git` becomes a feature, **Personal backup** (`sync-git`), `"scope": "person"`, on by default:

- **Its host module is data**: the contribution above, and nothing else. No part runs.
- **Its page part draws the backup's settings** (`shell.settings`, place `you`, opened from its row in Settings ›
  Components › You): the open workspace's backups, each with how it stands, an address to add, and its token, as
  `SyncsSection` did, which goes, with the Syncs kind of component in Settings.
- **Switched off for you** (Settings › Components › You), none of your computers copies to it; the addresses stay in
  your settings.

### 5. A page service, `kuraa.backups` 1.0

For the panel, one of the page's core services (`CoreHost.backups`, `BackupService`): the open workspace's backups,
the kinds offered and how each stands (`now`, `onChange`, read every few seconds while a panel listens),
`add(kind, address)` and `remove(name)`; refused where this host keeps no settings of yours, or is a seat that keeps no
backups. How they stand is already a fact (`kuraa.sync-state`, 0417 §6): the warning triangle and the closing page read
it as before, and the triangle opens the panel of the feature whose kind of backup failed.

**The token is typed into the core's row, not the component's.** `mountCredential(element, name)` draws the core's
credential row (0298) for that backup's site in an element the panel gives, so a secret never passes through a
component's code, and every credential is entered in the one row Kuraa has for them.

## How it is built

1. **The core's copying, the point and your settings** (§1–3): `backups.ts`, `kuraa.backups` in feature-kit,
   `backup:` settings, the move from git config, credentials of the `backups` kind (a seat's its own, 0382), sync-git a
   feature with its contribution; run-kit's syncs and `kuraa-host backup` gone. The client's section reads the new
   routes (`/api/backups`), in Settings › Components › You. *Built.*
2. **The panel in the feature** (§4–5): the page service, the panel as `shell.settings`, `SyncsSection` gone, the
   wiki's pages. *Built.*

## Not decided here

- **Restoring a workspace from a backup** (0418's "places to get a workspace from", on the welcome). A backup holds no
  policy record and no space (0115), so it cannot bring back a shared workspace alone. A record of its own. *Settled by
  [0445](0445-a-workspace-copied-from-its-backup.md).*
- **A background round that fetches from a backup on a phone** (0383): as before. *Done in
  [0861](0861-a-phones-round-syncs-with-its-backup.md).*

## Taken as recommended

The owner said to get started. These were the choices made on the way, each the recommended one; any can be revisited
before the build is merged:

1. **The core does the copying**, not the component through a git service (0418's wording). A git service published
   to components would be a wide surface to version, and would hand the trust rule's edges to them.
2. **Addresses unsealed in your settings**, so seats keep their backups (§3), at the cost said there.
3. **A backup added to a workspace that does not sync turns syncing on**, so it has an id to be kept by.
4. **`kuraa-host backup` goes.**
