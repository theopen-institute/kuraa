---
status: done
area: sync
changes: [0461]
---
# 0480 · In the workspaces' menu, offline said by an icon

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-07); built.** It changes the menu's part of
[0461](0461-your-workspaces-say-how-far-heard.md).

The owner, of the workspaces' menu: *"Instead of text showing it offline, just show an icon next to the
name."* 0461 put a greyed line under the workspaces offered from your other devices where none of them was
connected (*Not connected to iPhone (last connected 2 hours ago). A workspace added there since shows here
once it is on.*): a long sentence in a menu used every day.

## Decided

- **An icon after the name.** A workspace offered as **Copy “…” here from …** whose devices holding it are all
  known here and offline has a small offline icon (a cloud struck through, muted) right after its words. Pointed
  at, it says which and when one was last connected: *iPhone is offline (last connected 2 hours ago).* It is not
  pressed on its own: the row is, as before. None where one of its devices is connected, or where one is not
  known to your settings' syncing (`workspaceMenu.ts`, `ContextItem.status`).
- **The line goes from the menu, but for settings arriving.** The menu still says *Your settings are still
  coming from your other device…* while they are, as nothing else there would. Settings › You, Add a workspace
  and the page with no workspace keep 0461's line: there it explains an empty or short list, with room for it.

## Not decided

- Where no workspace is offered and your devices are offline, the menu now says nothing of them; 0461's
  line still says it in Add a workspace. *Settled by [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md): the menu offers none, and Settings › You alone says how far this device has heard.*
