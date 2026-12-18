---
status: done
area: interface
---
# 0394 · Workspace keys: a number given in Settings, none by default

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0532](0532-workspace-keys-by-their-place.md) and [0909](0909-the-workspaces-in-the-go-menu.md).
<!-- /made -->

> Adds to the app's keys ([0044](0044-polish.md), [0085](0085-a-tidier-shortcuts-sheet.md)) and to your settings
> ([0205](0205-your-settings-kept-in-step.md), [0241](0241-set-differently-on-this-device.md)). The first piece of
> [0196](0196-components-from-elsewhere.md)'s *keys a person can change*, kept so the general one can take it in.

**Status: built; arranged beside an order of their own by [0463](0463-workspaces-in-the-order-you-give-them.md); the keys given by their place in that order since [0532](0532-workspace-keys-by-their-place.md), no longer chosen.** The owner: *"What about hotkeys for switching between workspaces? This shouldn't happen by default,
but specific hotkeys can be assigned from the settings (just numbers?)"*; then, on the proposal, *"go ahead, no keys
in Windows browsers"*.

Switching workspaces took the workspaces' menu: a click on the workspace's name, then one on the other.

## What is decided

- **No workspace has a key at first.** Settings › You has **Workspace keys**: each workspace on this computer's list,
  with a choice of *None* or a number from 1 to 9. A number belongs to one workspace and a workspace has one number:
  giving a number that is taken moves it.
- **The key is the number with ⌘** (Ctrl on Windows and Linux) in the Kuraa app, desktop or phone, which has no tabs.
  **In a browser on a Mac, with ⌃⌘**, as ⌘1–⌘9 are the browser's tabs. **In other browsers there are none**: Ctrl and
  Alt with a number are their tabs' too, Ctrl+Alt is AltGr on Windows (it types characters), and elsewhere it is ⌥⌘1–3
  under another name (the headings). The group says so there, and offers nothing.
- **It opens the workspace**, as choosing it from the menu does; the open one's key does nothing. Like the app's other
  keys it waits while a dialog is open. Nothing in the app had these keys (⌘0 is the window's actual size, ⌥⌘0–3 the
  headings); they are kept from components, given to a workspace or not ([0189](0189-what-a-review-of-the-components-found.md)).
- **Shown where the workspace is**: at the right of its row in the workspaces' menu (and in the system's own pop-up
  menu, where that component is on: a pop-up menu item's `keys`, the platform contract 1.7), and in Markdown and
  shortcuts (⌘/), under *Finding your way*, as *Open Fieldwork*.
- **One of your settings, kept in step among your computers** (`workspaceKeys`, by number), so that ⌘2 opens the same
  workspace on each. A workspace that syncs is named by **its own id** (the same on every device that holds it; the
  hub's list now gives it, `HubWorkspace.workspace`); one that does not, by its id on the list of the computer that
  gave it the key, so on another the key opens the workspace listed there by that id, if any. A key given before a
  workspace synced still finds it by that id; given again, it is named by its own. A number given to a workspace not
  on this computer opens nothing here: listed apart in the group, *⌘4: a workspace not on this device*, to be freed.
- **Set differently on this device**, as your other settings can be (0241), where your settings are kept in step.

## Not done

- **A Window menu in the desktop app's menu bar** listing the workspaces with their keys: the menu bar is a component's
  (0369, step 4), and this page's keys work without it. *Done in [0909](0909-the-workspaces-in-the-go-menu.md), in Go.*
- **Keys for workspaces on your other computers** (0376's, offered in the menu): opening one copies it, which is asked
  first; not a key's to start. *Decided against: since [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md) the menu does not offer them.*
- **Keys for other commands** (0196's *keys a person can change*): this setting is by number and workspace, kept apart
  from the commands' so that one can come in its own time. *Done in [0526](0526-your-shortcuts.md).*

## Where it is

`workspaceKeySpec` and `WORKSPACE_NUMBERS` in `packages/client/src/keys.ts`; `useWorkspaceKeys` and its pure parts
(`assignKey`, `numberOf`, `workspaceFor`) in `packages/client/src/workspaceKeys.ts`, wired in `App.vue` and
`appKeys.ts`; the group in `WorkspaceKeysSetting.vue`, in `SettingsYou.vue`; the menu's keys in `workspaceMenu.ts` and
`ContextMenu.vue`; the sheet's lines in `help.ts`. The setting's check in `packages/host/src/you.ts`; each workspace's
own id on the list in `packages/host/src/hub.ts`. The pop-up menu's `keys` in `packages/feature-kit/src/platform.ts`
and `apps/tauri/src-tauri/src/menu.rs`. Tests: `packages/client/test/workspaceKeys.test.ts`,
`workspaceMenu.test.ts`, `packages/host/test/you.test.ts`, and `tests/e2e/hub.spec.ts` (none at first, a number
moved, opened by its key, shown in the menu and the sheet).
