---
status: done
area: interface
changes: [0142]
---
# 0164 · A document set is shown only as its list

> Revises [0142](0142-document-sets.md) (document sets): a set was shown as its list when clicked,
> with the corkboard, the outline and the text still a click away in the views' switch.

**Status: built.** The owner: *"For directories marked as document sets, don't also show corkboard,
outline, or text views."* And: *"when hovering over a checkbox in a checkbox column in document
sets, there's a small (x) that displays over it. That should be removed."*

## What changed

**A set's list is its only view.** For a folder that is a set, the views' switch offers the list
alone: not the corkboard, the outline or the folder's documents as one text. With one view left
there is nothing to switch between, so the set's header no longer draws the switch. A view asked
for by name for a set (`showFolder(folder, 'corkboard:…')`) shows its list instead, as a view not
offered for a folder did before. Every other folder is offered every view, as before; files and
folders chosen together (0150) are too, a set among them.

**Through the contract, not the other views knowing of sets.** A folder view gains `only`
(`FolderView.only(folder)`, `@kuraa/feature-kit/client`): where some view offered for a folder says
it is that folder's only view, the core offers those alone. `@kuraa/sets` says so for its list on a
set. The corkboard, the outline and the text are not changed and know nothing of sets; a view of
another component's that says `only` for the same folder is offered beside the list. An addition:
`FEATURE_API_VERSION` stays 2, and a core from before it offers every view, as before.

**No × on a checkbox.** A checkbox set in the list no longer shows 0142's ×, to clear it back to
the set's default, when the pointer is over it: it was drawn over the box. A checkbox is changed by
clicking it; its field stays written once set (checked or not), as a value set to the default does.
Other kinds keep their ×, beside the value.

## Not yet

- A set's documents on a corkboard or in an outline: when a set has views of its own beyond the
  list (a board, a table, 0142's *Not yet*), they are offered here, being the set's. *Done in [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md) (a board) and [1117](1117-ten-more-open-questions-choosing-searching-and-moving.md) (a calendar).*
