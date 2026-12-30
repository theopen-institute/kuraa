---
status: done
area: interface
changes: [0376, 0461, 0463, 0467, 0480, 0496, 0532, 0649]
---
# 0880 · Workspaces hidden from the menu, and those on your other devices in Settings › You alone

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1025](1025-settings-met-again-and-where-each-workspace-is.md).
<!-- /made -->

> Asked by the owner (2026-12-17): *"add the ability to hide workspaces from the picker (in the ordering widget), and
> don't show workspaces that aren't on this device in the picker. Show them only in the 'You' settings"*.

## What was there

The workspaces' menu (the picker: [0087](0087-navigation-is-made-of-components.md), [0429](0429-yours-beside-the-workspaces.md))
listed every workspace on this device, in the order arranged in Settings › You
([0463](0463-workspaces-in-the-order-you-give-them.md)), and below them, in the same group, those you are in that
another device of yours holds and this one does not ([0376](0376-your-workspaces-on-all-your-computers.md)): each by
its name in grey italics ([0496](0496-yours-offered-by-name.md)), an offline icon where its devices were all off
([0480](0480-offline-said-by-an-icon.md)), a line while your settings were still arriving
([0461](0461-your-workspaces-say-how-far-heard.md)), and in a browser on a server, **Workspaces on your other
devices…** ([0467](0467-a-seat-asks-your-computers-for-your-workspaces.md),
[0649](0649-a-seat-keeps-your-workspaces-listed.md)). The same offer was on the page shown with no workspace open
and in Add a workspace (0461), and in Settings › You › Your workspaces, under *On your other devices*. Nothing took a
workspace out of the menu short of removing it from the device.

## What is decided

1. **A workspace can be hidden from the menu, in Settings › You › Your workspaces.** Each row has a box at its right,
   ticked: unticked, the workspace is left out of the menu. It stays on this device, listed here (greyed) so it can be
   ticked again, and in Move to… and the other lists that follow the order, which are not the picker. The open
   workspace is listed in the menu whether or not, so the menu names where you are. *Built.*
2. **Its key goes with it.** The keys count the workspaces in the menu ([0532](0532-workspace-keys-by-their-place.md)):
   the first shown is ⌘1, the second ⌘2, to the ninth; a hidden one has none, and the shortcuts sheet lists those
   shown. The row's key column is blank for one hidden. *Built.*
3. **A setting of yours, with the order.** `workspaceHidden`, a list naming workspaces as `workspaceOrder` does (by
   their own id where they sync, else by their id on the list that hid them), kept in step among your devices
   ([0205](0205-your-settings-kept-in-step.md)), and in the browser too for a host that keeps none. The host checks it
   as it checks the order. It is set differently on this device with the order, as one group (0463's offer): hiding
   on one device hides on all unless the group is this device's. *Built.*
4. **The menu lists the workspaces on this device alone.** Those on your other devices and not here are no longer in
   it, nor the line while your settings arrive, nor the offline icon, nor the browser's **Workspaces on your other
   devices…**; the menu is the workspaces here, then Add a workspace…, one group as before
   ([0500](0500-people-out-of-the-workspace-picker.md)). The page shown with no workspace open and Add a workspace
   lose the offer too: **Settings › You › Your workspaces** is the one place they are offered, with **Copy here…**
   and, in a browser on a server, **Ask your other devices…**, as before. The welcome still offers them as you sign in
   ([0387](0387-welcome-offers-your-workspaces.md)): ticked there, they are copied; that is signing in, not the
   picker. *Built.*

## Why

The owner's words. A menu used every day lists what can be opened here; what is elsewhere, and how far this device has
heard from it, is Settings' to say ([0876](0876-the-invite-and-move-pages-say-less.md)). Hiding is in the ordering widget
because that widget is the menu's, row for row: what the menu lists, in what order, with what key.

## Where it is

`isHidden`, `withHidden` and `shownIn` in `core/client/src/workspaceKeys.ts`, with `hidden`, `hide` and `shown` in
`useWorkspaceKeys` (`keyOf` and the keys pressed count the shown); the box in `WorkspaceKeysSetting.vue`; the menu
given `shown` in `workspaceSync.ts`, and `workspaceMenu.ts` without the offer; the setting's check in
`core/host/src/you.ts`. `YoursSection.vue` is gone (the page with none open and Add a workspace); Settings › You keeps
`YourWorkspacesSetting.vue`. Tests: `core/client/test/workspaceKeys.test.ts`, `workspaceMenu.test.ts`,
`core/host/test/you.test.ts`, and `tests/e2e/hub.spec.ts` (hidden by its box, the menu without it, after a reload; the
offer in Settings › You alone).

## Not decided

- **Hiding the open workspace** leaves it in the menu until another is opened. Whether the menu should say so (a
  greyed name, as one still opening) is not asked for. *Known limit.*
