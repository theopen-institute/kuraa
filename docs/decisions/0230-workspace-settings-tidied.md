---
status: done
area: interface
changes: [0065, 0169]
---
# 0230 · Workspace settings tidied: its first line, a divider, no Details, the owner's Leave

> Revises the Workspace line of [0169](0169-settings-say-whose-and-where.md)'s table, the branch and
> commit kept in Settings › Workspace by [0065](0065-no-menu.md), and the owner's note under **Leave
> this workspace…** in [0111](0111-people-first.md).

**Status: built.** The owner asked for Settings › Workspace to be reorganized: its first line to say
*Settings kept in the workspace*, a line between Groups and Permissions, the Details disclosure gone,
and the note under the owner's greyed-out **Leave this workspace…** (*As its owner, give the role to
someone else first (in their view, under People).*), which was not grammatical, replaced by one that
is plainly about the button being disabled.

## What is decided

- **Its first line**: *Applies to everyone in "…". Settings kept in the workspace.* "Kept in the
  workspace" alone could be read as the workspace's files; it is its settings.
- **Groups and Permissions divided** by a line, as the window's other parts are: they are two
  things, one section only because one component (the rules) shows both. *Later, at the owner's
  asking, once parts were cards ([0240](0240-settings-parts-as-cards.md)): a card each, Groups then
  Permissions, and the clashes between rule changes ([0078](0078-restrictive-wins.md)) a
  third while there are any; an error said in the card whose button it came from.*
- **No Details.** The workspace's branch and latest version are no longer in Settings. Branches are
  not a word the app uses elsewhere, and the history shows the versions; whoever needs the branch has
  git.
- **The owner's Leave**: still greyed out, as the owner may not leave until someone else is owner.
  On the button's own line, after it and its ?, a short note pointing back at it: *← Make someone
  else the owner first*, short enough to stay on that line. It is the button's description for screen
  readers, so it is read as the reason the button is disabled, not a sentence of its own; hovering
  the button or the note says the rest: *You are the owner: to leave, first make someone else the
  owner (open them under People)*.
