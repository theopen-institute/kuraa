---
status: done
area: servers
---
# 0649 · A seat keeps your workspaces listed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0879](0879-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md).
<!-- /made -->

> Settles [0467](0467-a-seat-asks-your-computers-for-your-workspaces.md)'s *The list kept across the seat's restarts*;
> words its menu item apart from [0496](0496-yours-offered-by-name.md)'s names.

**Status: asked for by the owner (2026-12-11); built.** A person reported the workspaces' menu in a browser: *"this
'workspaces on your other devices' needs to be formatted to differentiate from the other workspaces"*. The owner asked
why it was there at all, 0496 having put your workspaces elsewhere in the menu by name, greyed; then, told why, chose
both of what was offered: the item set apart, and the list kept so it is seldom needed.

## What was there

On a computer, your workspaces on your other devices are in the menu by name, in grey italics (0496). In a browser
signed in to a server (a seat), the server cannot read that list (0467): it is given it only when your browser opens it
with your passkey (0583) or your computers answer as you confirm. Until then the menu had **Workspaces on your other
devices…**, which opens Add a workspace, where they are asked; drawn as a workspace's name is, among them. And the list
was kept in the seat's memory alone, so each time the seat stopped (as one unused does) the item was back.

## Decided

- **The item is an action**: ↓ in the ✓ column, it and its words in the accent colour, as **＋ Add a workspace…** is
  (0516); `ContextItem.fetches`. Its words stay.
- **The list a seat is given is kept** in a file of its own beside its keys (`yours-listed.json` in the seat's folder,
  `HubOptions.seatListed`), never in your settings, and read as the seat starts again; so the menu shows your workspaces
  by name, greyed, at once, and the item only until it has ever been given one. Each answer or opening replaces it.
  - **What the server learns** is no more than 0467 says: the names it was given and the devices they are on, which it
    saw when given. Now they stay on its disk until replaced, or the seat is removed with its folder.
  - **One listed that is gone since** (deleted on your devices) is offered until the list is given again; copying it
    fails as one no device answers for does. **Ask again…** in Add a workspace brings it up to date; its line now says
    *As your other devices last answered.*
- **Copying one from a kept list** opens the list in your browser first where it can (0583, with your passkey), so the
  seat copies by what the browser opened rather than asking your computers; else they are asked as before (0467).

## Not decided

- Opening the list again on its own once your passkey has been used lately (0174's five minutes), so a kept list
  follows your devices without **Ask again…**.

## Tests

`packages/host/test/seat-yours.test.ts`: asked once, the seat stopped and started again from its folder still lists
*Grant* by name and says `asked`, nothing more confirmed; then copies it.
