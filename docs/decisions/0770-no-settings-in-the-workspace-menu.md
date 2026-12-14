---
status: done
area: interface
changes: [0429, 0590]
---
# 0770 · No Settings in the workspace's menu

**Status: built.**

> Asked for by the owner (2026-12-14): *"remove settings from this dropdown, now that the widget is in the same line as
> the selector"*.

## Decided

**The sidebar's menu of places (the workspace's name, ▾) has no Settings… at its foot.** The gear beside the name on the
same line ([0590](0590-settings-beside-the-workspace-name.md)) is the sidebar's one way to Settings, so the menu's item
only said it twice. The menu keeps the workspaces and, below them, yours (the Library, Devices).

- **Nothing lost**: the gear opens Settings at You, as the menu's item did ([0483](0483-settings-open-at-you.md);
  0590's *at the open workspace* was written before it).
- **The core's menu says it, navigation asks** (`workspaceMenu`'s `o.settings: false`, shell.surfaces 2.5): the core's
  own fallback menu, where no layout is on, keeps its Settings…, and so does a navigation that draws no button of its
  own for it.

## Tests

The browser specs that opened Settings from the menu's item (the sidebar's and the desktop app's helpers, the phone's
check of Settings' sizes) open it by the gear, then You; navigation.spec checks that the menu has no Settings.
