---
status: done
area: interface
---
# 0463 · Workspaces in the order you give them, beside their keys

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0532](0532-workspace-keys-by-their-place.md) and [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md).
<!-- /made -->

> Adds to [0394](0394-workspace-keys.md) (workspace keys) and to your settings
> ([0205](0205-your-settings-kept-in-step.md), [0241](0241-set-differently-on-this-device.md)).

**Status: built; the keys follow the order since [0532](0532-workspace-keys-by-their-place.md), so the first point below no longer holds.** Two reports: *"No way to change order of workspaces in menu..."* and *"Option to also sync order of
workspaces and hotkeys that bind each workspace?"*. The owner asked whether the order should follow the keys; on the
proposal below, *"go ahead"*.

The workspaces' menu listed the workspaces in the order they were added on that computer (the hub's list,
`.kuraa-workspaces.json`), and nothing changed it. The keys already followed you among your computers (0394); nothing
said so.

## What is decided

- **The order is not the keys'.** Keys are none by default, only nine, and none in browsers off a Mac (0394): an order
  made from them would leave most people, and every Windows browser, with no way to arrange the menu, and would ask
  for a key to move a workspace up. So the order is its own setting, **set beside the keys**: Settings › You's group,
  now **Workspace order and keys**, lists the workspaces in their order, each row dragged to its place (its grip says
  it can be), or moved by its **↑** and **↓** (seen as the pointer is on it, always on a touch screen, and by the
  keyboard), with its key's chooser as before. Where there are no keys, the rows are still arranged there.
- **The menu follows it**, and so do the system's own pop-up menu (where that component is on), **Move to…** (0393)
  and importing from another workspace (0415). One never placed (added since, or first here) comes after those placed,
  in the order added. Reordering leaves the keys as they are: ⌘1 need not be at the top.
- **One of your settings, kept in step among your computers** (`workspaceOrder`: a list, the first first), naming each
  workspace as a key does (0394): by its own id where it syncs, else by its id on the list of the computer that placed
  it. Moving a workspace here keeps the places of those only on your other computers, so arranging them on one leaves
  the others' as they were. A workspace that never syncs is not the same workspace on another computer, so neither its
  place nor its key can follow it there.
- **Set differently on this device**, the order and the keys together: one offer for the group (`DeviceOverride`'s
  `also`), as the two arrange one menu.
- **It says so.** The group's first line: *The order and the keys follow you to your other devices*, the second
  report's question answered where it is asked.

## Not done

- **Arranging in the menu itself.** A menu closes as a drag begins, the system's pop-up menu cannot be dragged, and a
  long press in a menu on a phone is easily made by mistake. *Decided against: a menu closes as a drag begins, and a long press in one is easily made by mistake.*
- **Numbering in order** (⌘1 to the first, and on): not asked for; the rows show their keys, so a few choices do it. *Done in [0532](0532-workspace-keys-by-their-place.md).*
- **The order of the hub's own list**, which the first workspace opened with nothing else to go by still follows: a
  computer's, not yours. *Known limit.*

## Where it is

`ordered`, `moveTo` and `cleanOrder` in `packages/client/src/workspaceKeys.ts`, with the order in `useWorkspaceKeys`
(`move`, `ordered`, `applyOrder`); `arranged` in `App.vue`, given to the menu (`workspaceSync.ts`), Move to… and
imports; the group in `WorkspaceKeysSetting.vue` (dragged through `pageDrag`, as a set's columns are); `also` in
`DeviceOverride.vue`. The setting's check in `packages/host/src/you.ts`. Tests: `packages/client/test/workspaceKeys.test.ts`,
`packages/host/test/you.test.ts`, and `tests/e2e/hub.spec.ts` (arranged by ↑ and dragged; the menu so, and after a
reload).
