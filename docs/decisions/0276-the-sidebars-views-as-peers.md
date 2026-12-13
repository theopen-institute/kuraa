---
status: done
area: interface
changes: [0190, 0232]
---
# 0276 · The sidebar's views as peers

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0429](0429-yours-beside-the-workspaces.md).
<!-- /made -->

*Since [0429](0429-yours-beside-the-workspaces.md):* above the Library and Devices the bar says *Into* and the workspace instead; your view is kept for you, not by workspace.

**Status: built.** Above the Library, Devices or any other view of the sidebar, the bar is the one
above the files: the view's name, a menu of every view, at its left, and the magnifier, Search, at its
right. There is no ‹ back to the files any more. This settles what
[0232](0232-the-views-under-the-files-name.md) left open (*whether ‹ should go now that the menu has
the files*) and revises *At another view* there and in [0190](0190-the-sidebar-without-its-strip.md).

The owner: *"Get rid of the back arrows on Library and Devices. These are peers to the Files list, not
dependencies."*

## What is decided

**Every view has the same bar** (`@kuraa/sidebar`): *Library ▾* (or the view's name) at its left, the
menu of every view as 0232 has it, and the magnifier at its right, as at the files. The name is drawn
alike at every view, small and muted (0232 drew it in the text's colour away from the files, as a
place one was visiting). The files are reached as any view is: from the menu, or by their keys (⇧⌘E).

**‹ is Search's alone.** Search is not a view but something opened over one: ‹ beside its field, and
Escape with nothing typed, go back to the view it was opened over (the files, the Library, Devices),
not always to the files. That view stays drawn beneath it meanwhile, and is kept with the choice for
this workspace in this browser, so a page loaded again at Search goes back to it too. ‹'s tooltip
names it (*Back to Library*), with its keys where it has any.
