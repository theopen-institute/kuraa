---
status: done
area: sync
changes: [0101, 0279]
---
# 0377 · Sync with nothing to press, and a warning when it cannot

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0666](0666-the-light-says-how-it-syncs.md).
<!-- /made -->

**Status: built.** *Its light and warning changed by [0666](0666-the-light-says-how-it-syncs.md): the light is how
the workspace syncs, offline is grey and no warning.* No workspace has a sync icon any more. Each syncs by itself, and the open one is also synced with
its online copies when something suggests it might be behind: when it opens, when the window comes back to the front,
and when the workspaces' menu opens. If something keeps a workspace from syncing as it should, there is a warning: in
place of the light beside its name, and on its row in the workspaces' menu. This replaces the icon of
[0101](0101-syncing-any-workspace.md) and [0279](0279-the-sync-icon-only-when-it-has-something-to-say.md).

A user's report: *"Sometimes when you are in a workspace and everything is up to date, but you change something, the
sync button doesn't reappear even if you click on the workspace name in the top left. The only way I've found to make
it reappear is exit the workspace, then re-enter it."* The owner: *"Why show the icon at all? Why not just do the
sync?"* and *"also indicate if sync isn't working correctly for some reason."*

## Why

Under 0279 the icon showed only when the online copy lacked saves, a sync had failed, or a sync was going on. After an
edit, none of these lasts long enough to see. The edit becomes a version about 30 seconds after the last keystroke,
and that version is pushed about 5 seconds later. So the icon showed "1" for a few seconds at most, often between two
of the page's checks. Re-entering the workspace seemed to bring it back only because opening a workspace syncs it, and
the icon turned while that ran. People read the icon's absence as "my change was not noticed".

The icon also asked for nothing that does not happen anyway (0279, *Why*): a device's work reaches the others when it
is saved, and changes reach the online copy seconds after they become a version. The one real gap was work another
device left on the online copy, fetched every five minutes. That gap is now closed at the moments people are likely
to care about it, without a button.

What does need saying is when syncing is *not* working. Under 0279 that was a warning colour on an icon that came and
went with everything else. Now it is a warning of its own, shown until the problem is gone.

## What is decided

**No sync icon** (`workspaceMenu.ts`). The rows of the workspaces' menu carry no sync icon. Nothing about syncing
needs to be pressed.

**Synced when it might be behind** (`workspaceSync.ts`). The open workspace is synced with its online copies, quietly:

- as it opens (0279);
- when the window comes back to the front (focused, or shown again);
- when the workspaces' menu opens. This is the click the report describes.

These syncs happen at most once every 30 seconds. A workspace with no online copy is not synced at these moments: its
devices bring their work as they save it. Like 0279's sync on opening, these syncs say nothing unless their merges
kept conflicts.

**A warning when something keeps it from syncing** (`syncTrouble.ts`). Each of these is a line in the warning's
tooltip:

- an online copy whose last sync failed, with the first line of why;
- this device removed from the workspace;
- a device on a newer or older Kuraa that this one does not sync with;
- a server that has not taken in this device's work for ten minutes (a moment behind is work on its way, 0112), or one
  that has stopped taking in work because its disk is nearly full (0121);
- this computer offline, with no other device connected;
- a workspace with a server that has had no device connect for half an hour (as Settings › Workspace says, 0138: this
  device may have been removed while it was away).

Other devices that are all switched off are not a problem: a person's desktop may be off for the weekend. A server is
always on, so its absence is.

**Where the warning shows.** In the sidebar, a warning triangle takes the light's place beside the workspace's name.
If the light is red (the host cannot be reached), the red light stays, because it says more. Pointed at, the
triangle's tooltip says what is wrong. Pressed, it syncs the workspace again at once and opens Settings where the
problem is dealt with: the online copy's own panel in Components if its sync failed, otherwise Settings › Workspace
with its devices and servers. In the workspaces' menu, a workspace with a problem has the same triangle on its row. For
the open workspace, pressing it does what the light does. For another workspace, pressing it opens that workspace,
where its light leads on.

**The contract** (feature contract 4.8). A layout learns of the problems from `ConnectionInfo.trouble` and passes on a
press with `LayoutContext.syncTrouble()`. The lines are also the last of `ConnectionInfo.syncing`, where a failed online
copy is said once, with why.

## Not chosen

- **An icon on the open workspace's row only, dimmed when in step.** This was the first thought. It would be one place
  to press, but pressing it would do nothing that does not happen anyway. A button suggests a chore, as 0279 found.
- **Counting edits that are not yet a version as unsynced.** The icon would then show from an edit until its push about
  35 seconds later, and vanish by itself again. That is the same confusion, only longer.
- **A notice when a background sync fails.** Failures that clear themselves at the next try (a laptop waking without a
  network yet) would interrupt. The warning stays where it can be looked at, and goes when the problem goes.
