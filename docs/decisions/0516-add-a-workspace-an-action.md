---
status: done
area: interface
changes: [0087]
---
# 0516 · Add a workspace… an action, not one more workspace

**Status: asked for by the owner (2026-12-08); built.** It changes how the workspaces' menu draws Add a workspace…
([0087](0087-navigation-is-made-of-components.md), as [0429](0429-yours-beside-the-workspaces.md) placed it); where it stands,
[0500](0500-people-out-of-the-workspace-picker.md)'s one group, is kept.

The owner, of the workspaces' menu: *"The 'Add a workspace...' isn't sufficiently visually distinct, and I'm not sure
about its placement."* It was in italics, as something new; a workspace of yours on another device and not this one is
in grey italics too ([0496](0496-yours-offered-by-name.md)), right above it, so it read as one more workspace, one not
here.

## Decided

- **＋ where the open workspace has ✓**, at the left of its words, which stay aligned with the workspaces' names; its
  words and the ＋ in the accent colour, that of the ＋ button beside the menu. Not in italics: in this menu italics
  say only *not on this device* (0496). `ContextItem.adds` in place of `emphasis` (`ContextMenu.vue`), which nothing
  else used; a menu with no ✓ column gives it one for the ＋.
- **Where it was**: the foot of the workspaces, in their group, no divider above it (0500). That is where a switcher's
  *add another* is looked for, and it belongs with what it adds to; the ＋ and the colour tell it apart without a
  line.
- **The system's menus** (the desktop app's, `platform.popupMenus`) show its words plain, as before: they take no
  colour or icon from the page.

## Not done

- Moving it among your views and Settings…, below the divider: apart, but away from the workspaces, against 0500. *Decided against: away from the workspaces, against 0500.*
- A divider above it alone: 0500 took it away, and it would cut the workspaces offered from your other devices off
  from it. *Decided against: 0500 took it away, and it would cut off the workspaces offered from other devices.*
- At the top of the menu: unusual, and it moves the workspaces and their keys (0394) down. *Decided against: unusual, and it moves the workspaces and their keys down.*
