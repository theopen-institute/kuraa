---
status: done
area: sync
changes: [0103, 0534]
---
# 0562 · A workspace not ready, greyed with a sync icon

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0916](0916-the-other-workspaces-ready-as-they-open.md).
<!-- /made -->

> Revises [0534](0534-adding-a-workspace-says-how-it-goes.md) (a copy's step said in the workspaces' menu) and
> [0103](0103-workspaces-out-of-cloud-folders.md)'s *(opening…)*.

**Status: asked for by the owner (2026-12-09); built.** The owner: *"This 'Finding your other device' is verbose and
changes the menu width. Instead, use an animated syncing icon and disable the row visually to show it's not yet
available."*

## What was there

A workspace still opening had *(opening…)* after its name in the workspaces' menu, and one being copied here its step
in place of it (0534): *(finding your other device…)*, *(connecting…)*, *(downloading 45%, 12.30 MiB…)*. The longest
widened the menu, and widened it again as the step changed.

## What changes

- **Its name alone, greyed**, as a disabled item is (`pending`, opacity 0.45), with a **sync icon turning** right after
  it (`status: { icon: 'syncing' }`, where 0480 puts the offline icon). The menu keeps the width its names give it.
- **The step is the icon's words**, said when pointed at: *Finding your other device…*, *Connecting…*,
  *Downloading 45%, 12.30 MiB…*, *Opening…*. The notice at the foot of the window still says how a copy goes.
- **It can still be chosen**, and opens once ready, as 0103 has it: greyed says *not ready yet*, not *not to be
  chosen*. A disabled item could not be pointed at for its icon's words either.
- **Such a menu is drawn by the page**, never by the system's own menus (0369, step 4), which cannot turn an icon; as a
  menu with icons on its rows already is.
- With reduced motion, the icon stands still, half seen, as the turning icons at a row's right do.
