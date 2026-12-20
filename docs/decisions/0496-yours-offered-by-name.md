---
status: done
area: sync
changes: [0376, 0464]
---
# 0496 · Your workspaces elsewhere offered by name

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0500](0500-people-out-of-the-workspace-picker.md) and [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-08); built.** It changes how the workspaces' menu words an offer of
[0376](0376-your-workspaces-on-all-your-computers.md), as [0464](0464-offered-from-devices-still-about.md) had it.

The owner, of the workspaces' menu: *"This 'Copy … from …' is too verbose. Just show the workspace with its name
grayed/italics. Then, when clicking on it, pop up a modal saying it will be downloaded."* A workspace of yours on
another device and not this one read **Copy “Funtimes” here from iPhone…**, longer than every other item there.

## Decided

- **Its name alone, in grey italics.** The menu's item is the workspace's name, muted and in italics, apart from
  the workspaces here as before (`workspaceMenu.ts`, `ContextItem.muted`). Pointed at (in the page's own menu), it
  says where it is: *Not on this device: on iPhone*. 0480's offline icon stays after it. *No longer apart: one group
  with the workspaces here, no divider, by [0500](0500-people-out-of-the-workspace-picker.md).*
- **Chosen, a dialog says it will be downloaded.** The question 0376 already asked is reworded: *“Funtimes” is not
  on this device yet. It will be downloaded from iPhone, which must be on.*, its button **Download**, and the
  notice while it comes *Downloading “Funtimes” from iPhone…*. Settings › You, Add a workspace and the page with
  no workspace keep their **Copy here…** rows, where there is room to say from where.
- **The system's menus show it too.** `platform.popupMenus` 1.2: an item may be `muted`. The desktop app on a Mac
  gives the item an attributed title (the menu font in italics, the secondary label colour). Tauri's menus take
  plain words and keep their NSMenu to themselves, so the app styles the pop-up menu as it begins tracking
  (`NSMenuDidBeginTrackingNotification`, which names the menu), by the items' places, and only where the menu has
  the number of items it built. Windows' menus show the name plain.

## Not decided

- On Windows the name is not told apart from the workspaces here; its dialog still says it is not on this device.
  *Dropped: workspaces not on this device left the menu ([0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md)).*
