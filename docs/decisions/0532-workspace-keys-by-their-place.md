---
status: done
area: interface
changes: [0394, 0463]
---
# 0532 · Workspace keys by their place: the first ⌘1, the second ⌘2

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md) and [0902](0902-a-testers-fifth-round-third-quick-batch.md).
<!-- /made -->

> Asked by the owner (2026-12-08): *"I don't like how you can set a hotkey for each workspace. It should just always
> be your first workspace is command 1, the second workspace is command 2, and so on"*.

**Status: built.** It replaces how [0394](0394-workspace-keys.md) gives keys (a number chosen for each workspace in
Settings, none at first) and the part of [0463](0463-workspaces-in-the-order-you-give-them.md) that kept the order
apart from the keys. Which keys there are, where, and where they are shown stays as 0394 has it.

## Why

0394 gave no workspace a key until one was chosen, so most people never had them, and a person who arranged the menu
(0463) had a second thing to keep in step with it: ⌘1 need not be at the top. Most apps with tabs or windows number
them by place, and the order is already arranged in Settings › You. A key that follows the order needs nothing set.

## What is decided

- **A workspace's key is its place in the order** (0463), as the workspaces' menu lists them on this computer: the
  first ⌘1, the second ⌘2, and so on to the ninth; those after the ninth have none. ⌘ in the Kuraa app (Ctrl on Windows
  and Linux), ⌃⌘ in a browser on a Mac, none in other browsers, as 0394 decided. A number with no workspace in its
  place does nothing.
- **Moving a workspace moves its key**: arranged in Settings › You by dragging or by ↑ and ↓, each row shows its key at
  its right, as the menu does. There is no chooser and nothing to free.
- **No setting of its own.** `workspaceKeys` is gone from your settings; the keys follow `workspaceOrder`, which is kept
  in step among your computers and set differently on this device as before. Keys chosen under 0394 are no longer
  read: the order is what counts.
- **Shown where they were**: beside the workspace in the workspaces' menu (and the system's pop-up menu), and in
  Markdown and shortcuts (⌘/) under *Finding your way*, as *Open Fieldwork*, *by its place in the workspaces menu*.

## Not done

- **⌘9 for the last workspace**, as some browsers do: the owner's *and so on* is read as the ninth workspace by ⌘9. *Decided against: the owner's and so on is read as the ninth workspace.*
- **The same keys on every computer**: the order is kept in step, but a computer that does not hold a workspace leaves
  it out, so the places after it move up there. That is what the menu shows on that computer, and the keys follow the
  menu. *Decided against: the keys follow the menu each computer shows.*

## Where it is

`numberAt` and `useWorkspaceKeys` in `packages/client/src/workspaceKeys.ts`; the rows' keys in
`WorkspaceKeysSetting.vue`; the setting taken away in `packages/host/src/you.ts` and `apiTypes.ts`. Tests:
`packages/client/test/workspaceKeys.test.ts` and `tests/e2e/hub.spec.ts` (keys by place, moved with the order, shown in
Settings, the menu and the sheet).
