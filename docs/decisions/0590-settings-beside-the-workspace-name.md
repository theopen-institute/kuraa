---
status: done
area: interface
---
# 0590 · Settings beside the workspace's name

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0770](0770-no-settings-in-the-workspace-menu.md).
<!-- /made -->

Adds to [0429](0429-yours-beside-the-workspaces.md), which took the ⚙ from the sidebar's foot and left Settings at the
foot of the header's menu, and [0565](0565-the-workspace-at-the-top.md), which put the workspace's name alone on the top
line.

**Status: built.**

> Asked for by the owner (2026-12-10): *"a widget to open settings on the right side of the workspace picker. It should
> be visually subtle."*

## Decided

**A gear at the right of the sidebar's top line, after the workspace's name, opens Settings**: as **Settings…** at the
foot of the name's menu does, at the open workspace (with none open, at yours: `NavigationRegion.settings()`, there
since 0186). The menu keeps its **Settings…** (until [0770](0770-no-settings-in-the-workspace-menu.md), which takes it
out).

- **Quiet**: the muted colour of the bar's buttons, fainter still (60%) until pointed at, focused or pressed, then as
  they are; 15px in a 26px button, a finger's 44px on a touch screen (0318).
- **The sidebar's own**: drawn by the sidebar (sealed, 0424) through its frame's `nav.settings()`; the core and its
  other navigation are unchanged, and the core's fallback menu keeps its Settings.
- Its tooltip and name *Settings*, without keys: the sidebar is not told Settings' keys (⌘, or ⌥⌘, in Safari).

## Tests

None: a button calling what the menu's Settings… already calls; seen in the app.
