---
status: done
area: servers
changes: [0099, 0442]
---
# 0507 · Add a server…: one dialog, your servers and a link

> Asked by the owner (2026-12-08), of Workspace settings' People and Servers: *"Remove buttons like "add kuraa.mateo.lol", and
> instead have the "add a server" button pop up a new dialog that gives both the key and options to add one's own
> servers."*

**Status: asked for by the owner; built.** It changes where [0442](0442-your-servers-take-your-new-workspaces.md)'s
*Add “…”* buttons are, and how [0099](0099-servers.md)'s *Add a server…* shows its link.

## Decided

- **Workspace settings** has one button for servers, **Add a server…**, for the workspace's owner as before (at the
  foot of Servers, or beside *Invite people…* while there is no server yet); no *Add “…”* for each server of yours
  beside it, and no link box opening under the list.
- **Add a server…** opens a dialog of its own, with the two ways in, one above the other:
  - **Your servers** (where the hub is reached): each server paired with you that is not in the workspace yet, with
    **Add**, which hands it the workspace as *Add “…”* did; it then says *Joining…*, and People says it is joining
    until its join reaches the list. **Pair a server…** takes the three words of one not paired yet, as in Settings ›
    You › Your servers, and it is offered there at once. None paired, or all already in, it says so.
  - **Any other server**: an invite link for one server, for a week, made as the dialog opens, with **Copy link**, to
    give to `kuraa-host server join` on it.
- A link made and not used is left to expire, as one made by *Add a server…* before was: opening the dialog to add a
  server of yours makes one too. It is for one server, and only the owner makes it.
