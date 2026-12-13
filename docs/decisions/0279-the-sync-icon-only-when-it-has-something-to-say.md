---
status: done
area: sync
changes: [0101]
---
# 0279 · The sync icon only when it has something to say

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0377](0377-sync-with-nothing-to-press.md).
<!-- /made -->

*Superseded in part by [0377](0377-sync-with-nothing-to-press.md): no sync icon at all, a warning where something keeps a workspace from syncing, and the open workspace synced with its online copies also as the window comes to the front and as the workspaces' menu opens. Its sync as a workspace opens stays.*

**Status: built.** In the workspaces' menu, a workspace's row has the sync icon only when there is
something to say about how it syncs: saves its online copy lacks, a last sync that failed, or a sync
going on now. A workspace in step has none. And a workspace with an online copy is synced with it as it
opens. This revises *The icon says how it stands* in [0101](0101-syncing-any-workspace.md).

The owner, looking at the menu with the icon on two rows: *"Do the "sync" buttons add any value? How
much time can actually pass between syncs?"*

## Why

Every workspace syncs on its own, whether it is open or not: the hub keeps them all open (0103).

- **Its devices:** a device that saves a version says so, and the others fetch it at once. They also
  fetch when they connect, and a failed fetch is tried again within a minute. Documents open on two
  devices are edited together live.
- **Its online copies:** each version is pushed about five seconds after it is made. They are
  fetched from and merged in every five minutes (`onlineSyncMs`).

So a click of the icon saves nothing that would not arrive within seconds, except the five-minute
wait for work another device left on an online copy. An icon on every row that syncs, all the time,
looked like a chore the person had to do. It is worth a look only when it says something they may want
to act on.

## What is decided

**The icon shows only when there is something to say** (`workspaceMenu.ts`). It shows when:

- the online copy lacks saves (with how many beside it),
- its last sync failed (in the warning colour), or
- a sync is going on (turning).

Pointed at, it says what it says now. Clicked, it syncs that workspace, as 0101 has it. The light beside
the open workspace's name still says how it syncs at any time.

**Opened, a workspace is synced with its online copies at once** (`workspaceSync.ts`). This covers
both switching to it and starting the app. Otherwise it could be up to five minutes behind work another
device left on its online copy. This sync is quiet: it says nothing unless its merges kept conflicts,
and a sync that failed shows on the icon. A workspace with no online copy is not synced as it opens:
its devices already bring their work as they save it.

**Not chosen: sync on clicking the open workspace's name.** That click closes the menu. Giving it a
sync people cannot see would surprise those who expect only that, and those who want it would never
find it.
