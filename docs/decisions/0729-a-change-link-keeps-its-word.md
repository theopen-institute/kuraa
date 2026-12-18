---
status: done
area: people
changes: [0508]
---
# 0729 · A Read and change link keeps its word

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0883](0883-a-device-in-already-let-in-by-a-link.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-13); built.** Changes [0508](0508-people-who-only-read.md): what a link
made while everyone could change the workspace lets its holder do, once the people are chosen. The policy's rules are
unchanged: no rules version, no `PROTOCOL` change.

The owner, of the confirm before the first link for someone who only reads (*From now on, only the people in this
workspace now, and those you choose, can change it. Whoever joins by a link made before this one can only read, until
you let them change things in Settings › Workspace › Permissions*): *"Is it even necessary? … Why all the verbiage?"*
and, told why it was there: *"This is kind of a weird work flow. Can't we make this more consistent?"*

## Why it was odd

Under 0508 a **Read and change** link made while everyone could change the workspace put its holder in the workspace
alone: there was no one to tell apart. Choosing the people (or making the first **Only read** link, which chooses
first) then turned every such link still open into one for someone who only reads, though it said *Read and change*
when it was made. The confirm, and the switch's, were there to warn of that.

## What it is

- **A link for someone who may change things puts its holder among those who may, whichever way it is**: in the group
  of the people chosen where they are chosen, and in the same group where everyone may (`changersFor`). Its grant names
  the group, so it means the same after the people are chosen as before.
- **The group is there before the first such link**: a link's group must be there when it is joined, so the first one
  puts everyone in the workspace in it, as choosing would. Everyone in it is among those who may change it while
  everyone may; nothing names it until the people are chosen, so it changes no one's say.
- **Which group is ours while everyone may**: `can-change`, or `can-change-2` and on, the first with no one in it or
  no rule naming it (a permission's writers or readers, a space's audience; `changersName`). A group an admin made for
  a rule of theirs is named by it.
- **Everyone again keeps the group**: the permission goes, the group stays (0508 emptied it), as links made meanwhile
  put people in it too. Chosen again: everyone in the workspace then is put in it, as before.
- **Not asked**: neither the first **Only read** link nor **Only people you choose** asks first, as neither takes
  anything from anyone. **Everyone** still asks, as it lets those who only read change things.
- **Shown nowhere by its name**, whichever way it is: `PeopleInfo.changersGroup` names it where everyone may too, and
  Permissions leaves it out of the groups.

A link made before this, while everyone could change the workspace, still puts its holder in the workspace alone.

## Where it is

`peers/changers.ts` (`changersOf`, `changersName`, `setChangers`, `changersFor`), `PeopleInfo.changersGroup`;
`InviteDialog.vue`, `ChangersSection.vue`, `RulesSection.vue`; the wiki's [Working together](../wiki/Working-together.md).
