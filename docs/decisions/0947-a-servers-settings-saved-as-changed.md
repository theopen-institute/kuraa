---
status: done
area: servers
changes: [0638, 0699, 0722]
---
# 0947 · A server's settings saved as they are changed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0950](0950-who-uses-a-server-from-a-browser.md) and [0951](0951-a-newer-server-said-and-taken-from-the-app.md).
<!-- /made -->

> Changes [0638](0638-a-servers-settings-from-the-app.md) (its settings saved together, by Save and Revert),
> [0699](0699-what-a-server-sets-for-its-people.md) (what it sets for its people, by a Save of its own) and
> [0722](0722-settings-in-parts-under-headings.md) (Save beneath the settings' cards, at the window's foot while there
> were changes).

**Status: asked for by the owner (2026-12-20)**, of the Save and Revert under the Mail card: *"Why is this in the middle
of the settings section? Do we need manual revert/save? Can't it all just save on change?"* Built.

## Decision

A server's view in Settings › You › Your servers saves each setting as it is changed, as the rest of Settings does. No
Save, no Revert.

- **A box** is saved as it is ticked; **a field** (its name, the days kept, the memory, the addresses allowed) as it is
  left, or as Enter is pressed. Each card saves only its own; saves go one after another, and a field changed while one
  is on its way is kept as typed, to be saved next.
- **The Mail card is saved as a whole**, as focus leaves it: its sender, server, port, user, password and TLS go
  together, and a server saved part-typed would be one that does not work. **Send a test mail** saves it first, then
  tries it, so it no longer waits for a Save; it is offered once a server and a sender are typed.
- **Accounts** are offered once Mail is saved, with *Set up Mail below first.* beneath the box until then, rather than
  refused as they are saved.
- **Said in the card**: *Saved.*, or *Saved. It takes effect when the server restarts.*; refused, why, and a box put back,
  as it is not so. What is waiting for a restart is said in **a banner at the top of the server's view that never
  scrolls out of it** (the owner, 2026-12-20: *"there should be a banner to that effect that never scrolls out of
  view"*), with **Restart…** in it, which saves what is on its way first; restarting, it says so there until the server
  is back. Closing the view saves what
  was typed.
- **What it sets for its people** (0699): each component's choice saved as it is chosen, a limit as it is left.
- **The server's list of changes** makes one person's changes within ten minutes one line, their settings together, as
  saving each would otherwise fill its twenty lines in a sitting.

## Why

Save sat where the form ended, between the Mail card and People with accounts, and read as Mail's alone; the rest of
Settings saves as it is changed. What 0638 saved together for, a restart taking several changes at once, does not need
it: changes still wait for the restart, said in the banner, and one Restart… takes them all. Its other reasons are met
card by card: Mail's parts saved together, accounts offered once there is mail.

## Not decided

- **A restart offered in the card saved**, where the top is scrolled out of view: for later, if it is missed. *Settled
  by the banner, kept in view.*
