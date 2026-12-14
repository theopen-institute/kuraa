---
status: done
area: interface
changes: [0178, 0179]
---
# 0786 · A folder view kept as the workspaces' list is read again

**Status: asked for by the owner (2026-12-14), from a tester's report; built.** On an iPhone, as a workspace was
being copied here (restored), a tester typing a new document's title in a document set saw the keyboard *"keep going
away violently"*.

## What was wrong

A folder view (0178: a set's list) and a page (0179) are each mounted once and kept, drawn anew only for another
folder, page or component. Whether the component was another was told by the list's entry for it: an object made anew
each time the features in use were worked out again. They are worked out again whenever the workspaces' list is read,
and while a workspace is opening or being copied here the app reads that list each second. So each second the set was
taken down and mounted again: its field gone with the focus in it (the phone's keyboard let down), and what was typed
in it gone too, or, as the field was left, added as a document by its half-typed title.

## Decided

1. **A folder view and a page kept by their component's contribution** (built): the object the component itself gives,
   the same until the component is loaded again. Another folder, page or component still draws them anew.
2. **A set's new-document field adds what was typed only when left by the person** (built): the focus going to another
   box (Tab, a click), or a click or tap elsewhere a moment before (22e84e7c0's leaving by a click kept). Focus taken
   from it with nothing done (a page laid out again, the phone's keyboard let down by the system) leaves what was typed
   in the field to go on with, not a document by half its title.
