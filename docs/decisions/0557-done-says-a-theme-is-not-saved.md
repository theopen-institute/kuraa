---
status: done
area: interface
---
# 0557 · Done says a theme is not saved

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0559](0559-a-theme-too-hard-to-read-kept-as-a-draft.md) and [1008](1008-the-main-panels-drawn-by-the-core.md).
<!-- /made -->

> Adds to [0405](0405-a-theme-saved-as-it-changes.md) and [0063](0063-settings-keep-what-you-change.md):
> Settings' Done does not leave the theme editor's unsaved changes behind without a word.

**Status: asked for by the owner (2026-12-09); built.** After 0556, the owner: *"Make Done warn when the theme isn't
saved."*

## What was there

The theme editor saves as it changes (0405), once the theme passes the theme check. Until it does (a colour too close
to its background to read, say), or where keeping it was refused, the editor says *Not saved yet: …* at its foot and
keeps the version saved last. Settings' Done (and Escape, and a click outside it) closed Settings all the same, and
the changes since were gone, with nothing said where the person was looking. 0556 was one such case, found the hard
way.

## What it is now

- **The editor tells the core.** A theme editor's context has `unsaved(why)` (`shell.theme-editor` 1.1, optional, as
  an older core has none): Kuraa's editor calls it with what its *Not saved yet* says, as that changes, and with null
  once there is nothing it cannot keep, or as it is left.
- **Done stays, and says why.** Closing Settings while there is such a change keeps it open at You, with the editor,
  and says by Done: *Your latest changes to the theme are not saved: … Change that, or discard them.*, beside
  **Discard changes**, as a value not valid does there (0063). Made keepable, the theme is saved as it changes and the
  words go; Done then closes. **Discard changes** closes, the version saved last kept.
- **Only Done and its like.** The editor's own way back to You, and the page closing, are as they were: the way back
  leaves the editor, not Settings, and its *Not saved yet* is said beside it until then.
