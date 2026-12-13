---
status: done
area: people
changes: [0479]
---
# 0554 · The Accounts menu, and its Sign Out signs out

> Revises [0479](0479-several-people-signed-in-at-once.md)'s menu in the menu bar: named **Accounts**, not *People*;
> **Someone New…** marked as an action; **Sign Out** signs the window's person out at once rather than opening
> Settings › You.

**Status: asked for by the owner (2026-12-09); built.** The owner, of the menu's **New Window As › Someone New…**:
*"this line looks like a user named 'Someone new'"*; then *"Change the 'People' menu to 'Accounts' as well"*, and
*"clicking 'Sign out' should actually sign the user out, not just take them to the settings menu."*

## What was there

0479 named the desktop app's menu **People**: everyone signed in, **New Window As** (those kept here, then
**Someone New…**), and **Sign Out…**, which opened Settings › You (0484) in the window in front, where the Sign out…
dialog (0402) asks whether to remove your workspaces and your keys too. *Someone New…* sat alone in its submenu where no
one else was kept here, in the same plain words as the names around it.

## What is decided

- **The menu is named Accounts.** *People* is also Workspace settings' list of a workspace's people; the menu is
  about who is signed in on this computer.
- **Someone New… carries the system's add mark** (+, `NSImageNameAddTemplate`; GTK's `list-add`), so it reads as
  something to do, not someone. Not in the accent colour, as the page's add-a-workspace row is: a Mac's menu keeps a
  coloured title's colour on the highlighted row, itself in the accent colour, where the template image turns white
  with the words. The page's own menus are unchanged.
- **Sign Out signs out at once** the person of the window in front, with nothing removed: their workspaces and keys
  stay, as the Sign out… dialog's default does, so nothing need be asked (no ellipsis), and they sign back in by
  choosing their name on *Who is using Kuraa?*. Someone beside the others has their hub closed and their window with
  it (`DeviceHub.signOutAlso`, which someone new who has not said who they are already went through); the window's
  person is switched out (`DeviceHub.switchTo(null)`), as the dialog does, and the main window shows the app's page
  again, for whoever uses the computer next. Removing workspaces or keys as you go stays Settings › You's **Sign out…**.
