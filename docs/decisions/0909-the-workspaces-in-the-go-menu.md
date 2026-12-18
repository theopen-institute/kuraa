---
status: done
area: apps
changes: [0394, 0734]
---
# 0909 · The workspaces in the Go menu

**Status: asked for by the owner (2026-12-18); built.** *"should we add a workspace list to the Go menu?"*, then, on
the proposal, *"go ahead, build it"*. It builds what [0394](0394-workspace-keys.md) left undone, a menu in the desktop
app's menu bar listing the workspaces with their keys, in Go rather than Window, and adds to Go as
[0734](0734-the-go-menu-always-there.md) has it.

## What was there

Go held Back and Forward alone. The workspaces' keys, ⌘1 to ⌘9 by their place in the order
([0532](0532-workspace-keys-by-their-place.md)), were shown only in the workspaces' menu and on the shortcuts sheet: the
menu bar, where a computer's apps show their keys, had none of them.

## What is decided

- **Go lists the workspaces beneath Back and Forward**, a line between: those the workspaces' menu shows, in its order,
  each by its name with its key, as the menu has them ([0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md):
  those on this device, not hidden, and the open one whether or not). Chosen, it opens, as choosing it from that menu
  does. Add a workspace… stays in File ([0487](0487-file-add-a-workspace.md)).
- **Go rather than Window**: a window shows one workspace and changes it; a workspace is a place to go to, as Finder's
  Go lists places.
- **The open workspace is greyed**, without its key, as 0734 has a greyed item; so Go names where you are. The menu bar
  has no ticks (`platform.menuBar`), and greyed says enough.
- **Each is one of the core's commands**, `core:workspace:<id>`, so that the menu bar, which lists only what
  `commandList()` gives, places them; Go to file lists them after `>` too, under *Workspaces*, which reaches those after
  the ninth by the keyboard. The open one is there listed but not to be done: **`PaletteCommand.disabled`**
  (`kuraa.page.window` 1.2), greyed in the menu bar and left out of Go to file.
- **Chosen under a dialog, nothing opens**, as their keys do nothing there; but for Settings alone, which stays open on
  the workspace chosen ([0552](0552-another-workspace-from-settings.md)).
- **The desktop app's alone**: a browser and a phone have no menu bar. A host of one workspace lists none.

## Where it is

The commands in `core/client/src/appCommands.ts` (`workspaces`, `openWorkspace`), given in `App.vue` from
`useWorkspaceKeys`' `shown` and `keyOf`; `disabled` in `contracts/page-kit/src/shared.ts`; placed in Go in
`components/menu-bar/src/menus.ts`; left out in `components/quickopen/src/match.ts`. Tests:
`components/menu-bar/test/menus.test.ts`, `components/quickopen/test/match.test.ts`.
