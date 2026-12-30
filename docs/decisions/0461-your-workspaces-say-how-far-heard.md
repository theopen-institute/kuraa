---
status: done
area: sync
---
# 0461 · Your workspaces offered where one is added, saying how far this device has heard

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0480](0480-offline-said-by-an-icon.md), [0763](0763-settings-says-your-other-devices-only-with-one-to-copy.md) and [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-07); built.** It extends
[0376](0376-your-workspaces-on-all-your-computers.md) (your workspaces offered on your other computers) and
[0387](0387-welcome-offers-your-workspaces.md).

The owner, on a new computer: *"You can't import a workspace automatically from another computer until you
create a document and add some text to it."* Nothing in the code makes typing a condition. What does decide
it: a workspace is offered on a computer only once (1) the computer that holds it has written it into your
settings store, which it does for a workspace that syncs, as it opens, as the store changes and every five
minutes; and (2) this computer has your settings, brought from another of yours and synced with it since.
Either can take minutes, and nothing said so. Meanwhile, the two places a person on a new computer looks
first, the page shown with no workspace and **Add a workspace**, offered none of them. Asked: *"the 'No
workspaces yet' page and the Add workspace dialog should offer your other computers' workspaces"*, and
*"can we just indicate that some of these things may not have synced yet somehow? That way, people at least
can see/understand what's happening."*

## Decided

### Offered where a workspace is added

The page shown with no workspace open (where workspaces may be added) and the **Add a workspace** dialog
list them too, under *Your workspaces*, each with **Copy here…**, which closes the dialog and asks first, as
the menu's **Open “…” here…** does (`YoursSection.vue`). Settings › You's list is the same component
(`YoursOffered.vue`).

### Said how far this device has heard from your others

`GET /hub/api/yours` answers, beside `workspaces`, `arriving` (your settings are being taken from another
computer of yours now: `YouKeeper.arriving`) and `computers`: your other computers as your settings'
syncing knows them (its `Peers.status()`, this computer and servers left out), each by name, connected
now or not, and when last seen. Where your settings are not kept here but are on their way, it answers an
empty list with `arriving`, not 404.

Under the list, one line (`yoursSyncLine`):

- **Arriving:** *Your settings are still coming from your other device. Your workspaces show here once
  they arrive.*
- **One or more connected:** *Connected to MacBook. A workspace just added there can take a few minutes to
  show here.*
- **None connected:** *Not connected to MacBook (last connected 2 hours ago). A workspace added there since
  shows here once it is on.*
- **No other computer:** nothing.

Settings › You says *Every workspace your devices hold is on this one too* only where this computer is in
touch with your others (or has none). The workspaces' menu adds the line, greyed and not to be chosen,
only while your settings are arriving, wrapped to the width its items give it. (At first also where none of
your others was connected: a phone seldom is, so the menu said it nearly every time, and at its full length
widened the menu. [0480](0480-offline-said-by-an-icon.md) says it by an icon on each workspace offered.)
The tooltip in Settings adds that one opened from a folder and never shared shows once it syncs.

### Asked again while shown

A list that is shown asks the hub again every 10 seconds (`useYoursNow`), so a workspace arriving shows
with nothing to do. The page with no workspace has no change feed to be told by (0204's is a workspace's),
and a request to the hub on this computer is cheap. The menu asks as it opens, as before.

## Not decided

- **Why a workspace is late at its source.** A workspace opened from a folder and never shared does not
  sync, so it is never listed (0376's *Not decided*). Turning syncing on for it where your settings are
  kept, as `Hub.create` does for a new one, would end that case. *Settled by [0588](0588-workspaces-made-before-0376-sync-too.md).*
- **Noting sooner.** The computer holding a workspace notes it as it opens, as your settings change and
  every five minutes. A note on your settings syncing with another of your computers would shorten the
  wait. *Done in [1088](1088-settings-written-as-something-changes.md): a second after a change.*
