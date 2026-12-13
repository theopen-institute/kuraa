---
status: done
area: editor
changes: [0375]
---
# 0553 · Fields under the title in the document's face

> Revises [0375](0375-a-sets-fields-under-the-title.md)'s type: the line under a document's title is drawn in the
> document's face, not the app's.

**Status: asked for by the owner (2026-12-08); built.** The owner, having changed their theme's font: *"The checkbox
descriptions, done and in progress, should follow that font."*

## What was there

0375 drew a set's fields under the title in the app's small type (`--font`, the system's sans), so a theme's or a
person's choice of face left them as they were: *Done* and *In Process* in the system's sans under a title in the
document's face.

## What is decided

**The line under the title is in the document's face** (`--serif`, the text's, as a theme or a person sets it), at the
same small size as before (`--fs-13`), the app's size and not the document's. Its names, checkboxes' names and fields
being edited alike, and anything another component puts there, which inherits it. The band over the title (Add icon,
Add cover, Comment, Code) stays in the app's type: it is controls, not the document's.
