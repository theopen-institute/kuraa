---
status: done
area: sync
---
# 0588 · Workspaces made before 0376 sync too

Settles a question [0376](0376-your-workspaces-on-all-your-computers.md) left open (*Workspaces made before this and
never shared are listed only once they sync*), as 0376 does for a workspace made now.

**Status: built.**

> Found by the owner (2026-12-09): `pnpm dev` signed in offered Aging Project, App Testing and Field notes, not
> Kuraakhaani. Kuraakhaani was made on 2026-11-26, before 0376, and never shared: it had no secret, did not sync, and
> was never listed for the owner's other computers. Offered: turn syncing on for such a workspace by itself, or a switch
> in Workspace settings; the owner: *"build the automatic sync"*.

## Decided

**A workspace Kuraa made in its workspaces folder, that does not sync, starts syncing as it opens** on a computer that
keeps your settings: as one made now does (0376), and for good, as a first invitation would have. It is then listed
in your settings like any other, so your other computers offer it.

- **Only one Kuraa made**: a folder directly in the hub's workspaces folder. A folder opened from elsewhere
  (*Open a folder…*: a repository of your own, say) is left as it is, as it was when opened; inviting someone to it
  still turns syncing on.
- **Only where your settings are kept**: not where they are only read (0582: `pnpm dev`), nor on a server or a seat,
  which make none (0099, 0170).
- **Nothing else changes**: it becomes a workspace of its own with you its owner, as the first invitation made it
  before; its files and history stay. Nobody else is let in: syncing between devices needs the workspace's secret,
  which only your computers have (sealed in your settings).

As it opens, or, where it opened before your settings did (at start), as they open and as they change.

A workspace made now opened as it is made would be turned on twice at once (here, and as it is made): the second waits
for the first (`Host.startPeers`).

## Tests

`packages/host/test/yourWorkspaces.test.ts`: a laptop holding a workspace made in its folder and never shared, and a
folder opened from elsewhere: the first starts syncing, is offered on the desktop and copied there; the second does not.
