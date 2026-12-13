---
status: done
area: interface
changes: [0064]
---
# 0240 · Each part of a Settings section a card of its own

> Changes how the parts of a Settings section ([0064](0064-four-kinds-of-settings.md)) are told
> apart: a card each, where they were divided by a line. What is in each section, and where, is as
> before.

**Status: built.** The owner asked for clearer dividers between the parts of Settings › Host, and
for the design of the window as a whole to make its sections plainly separate: "sections are not
clearly separated from each other."

Each part was divided from the next by a thin line, 10–12px above its heading, the same line as
under the section's own heading; its heading was the size of the words in it; and what Advanced
opened ran on to the line of the next part, so it read as much like the next part as its own.

## What is decided

- **A card for each part**: on the section's ground (the nav's colour, quieter than the window), each
  part a card of the window's colour, outlined and rounded, with 12px between one and the next. The
  section's own heading has no line under it; the first card starts beneath it.
- **What a part is**: in You, Document, Components and a subpanel, each of its parts, as before; in
  Workspace, People; Groups and Permissions (one card, the line between them kept, [0230](0230-workspace-settings-tidied.md)); and Leave; in Host, each group of its settings (Other
  computers, Running code, New workspaces, Saving; and, to others, what it lets code do and the styles
  it adds), where they had all been one part.
- **Within a card**, its groups are still divided by a line (Theme and the host's styles; in a
  subpanel, each of its steps), the first drawing none.
- **A part's heading** a little larger than the words in it (15px).
- **What Advanced opens** is set in under it, with a line at its left, so it reads as part of its
  group.
- In both themes, from their own colours: the ground is `--bg`, a card `--surface`, its outline
  `--border`, so a theme made in Kuraa (0212) carries over.
- A flag's note under a group's row (*Set by --workspaces on the command line.*) is under it; it had
  put the group's heading beside the row.
