---
status: done
area: servers
changes: [0442]
---
# 0647 · Your servers listed as a workspace's people are, each opening a view of its own

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0722](0722-settings-in-parts-under-headings.md).
<!-- /made -->

> Changes how [0442](0442-your-servers-take-your-new-workspaces.md)'s Your servers shows each server, with
> [0451](0451-a-servers-owner-and-admins.md)'s **People…**, [0520](0520-your-servers-said-reached.md)'s *not reached · check
> again* and [0638](0638-a-servers-settings-from-the-app.md)'s **Settings…**; takes [0111](0111-people-first.md)'s
> line and view from Workspace settings' People. Keeps [0645](0645-a-servers-name-follows-the-server.md)'s name as the
> server says it, and the start of its key where two share one.

**Status: accepted; built.** Asked for by the owner (2026-12-11), of Settings › You › Your servers: *"This is too
cluttered. Instead, use the same design for people in a workspace. Put just the basic information in the main settings
panel, but then a second level menu will show all the details and advanced commands just for that server."*

## What it was

Each server was a row of a five-column grid: its dot and name with its tags (your role, its release, *not reached ·
check again*, *look at its people*), then its **New workspaces** box, **People…**, **Settings…** and **Remove…**. People…
and Settings… each opened beneath the list, one at a time, and a long name was cut short to fit the buttons.

## What it is now

**A line as People's.** Each server is a line as Workspace settings' People lists a person or a server (MemberRow,
0111): the dot (reached, not, or asking), its name, your role, its release, *not reached* or *look at its people* where
they apply, and `›`. Nothing on the line changes anything; all of it opens the server's own view. **Pair a server…**
stays beneath the list.

**Its own view, in the card's place.** As MemberView opens in Workspace settings, and Add a device… in your keys, the
server's view takes the card's place with **‹ You** to go back, the rest of You hidden meanwhile (kept, so nothing typed
there is lost). It holds, in order:

- your role, the dot and what it says (*Reached just now*, or why not), and **Check again** where it is not reached
  (saying *Checking…* in its place while it asks, as the tag did);
- **New workspaces**, with what it does beside it;
- **Owner and admins**, asked of the server as the view opens (where you have a role there), with the owner's **Add an
  admin…**, **Make owner…** and **Remove…** on each admin, as People… had them;
- **Settings**: 0638's settings and how it stands, as Settings… showed them;
- and apart at its foot, **Remove…**, with what it does.

A server that no longer counts you shows why, and neither its people nor its settings, as the row showed no People… or
Settings… before.

## Why

The grid put five things on each line, three of them buttons, so the list was hard to read with two servers and cut
long names short; and People… and Settings… opened away from the server they were of. People's design is already the
app's way of listing someone with things to do: a quiet line, and a view where it is done, with removing set apart
at the foot where a click is less easily made by mistake.

## Not decided

- Opening a server's view by a link (0502), as You's other subpanels are not either. *Known limit.*
