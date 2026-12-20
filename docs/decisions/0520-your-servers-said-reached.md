---
status: done
area: servers
---
# 0520 · Your servers said reached, or not

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0890](0890-a-testers-fifth-round-the-quick-ones.md).
<!-- /made -->

> Asked by the owner (2026-12-08): *"Can you add a status indicator for servers in the "You" settings tab?"*

**Status: built.** It adds to Settings › You › Your servers ([0442](0442-your-servers-take-your-new-workspaces.md),
[0451](0451-a-servers-owner-and-admins.md), [0456](0456-pairing-makes-a-servers-people.md)), which listed each
server with your role there but said nothing of whether it could be reached until something was asked of it.

## What changes

- **A dot beside each server's name.** Pulsing while it is asked, the accent colour where it answered, the warning
  colour where it was not reached. Its words (on hover, and to a screen reader) say which, and why it was not reached.
  A server not reached also shows *not reached · check again* beside its role, which asks it again when clicked,
  saying *checking…* in its place until it answers or gives up (up to 15 seconds), so it does not vanish as it asks.
- **Asked as You opens**, each server at once, and said reached once paired (it has just answered the pairing).
  `GET /hub/api/servers/<key>/status` asks it who its people are (`people`, as People… does), with 15 seconds to answer,
  as every server since 0451 answers that. Reached where it answers or refuses: a refusal is its word. Your role is
  kept as it says, so a server that no longer counts you shows *not paired* there and then.
- **Not asked again within a minute of answering anything.** A server takes ten requests a minute from one address (thirty since [0638](0638-a-servers-settings-from-the-app.md))
  (`serverAdd.ts`); You opened a few times should not spend them before People… or a workspace handed to it. The hub
  keeps, by server, when it last answered a request of any kind, and says it reached meanwhile without asking.

## Not decided

- Whether the server is connected **as a peer** of a workspace (Workspace settings › People's dot) is another
  question: this one says whether it can be asked things, over the DHT, from this device. A server reached here may
  still be out of reach of a workspace's devices on another network, and the other way round.
  *Answered in the item itself.*
- No asking on a timer while You stays open: opening it again, or clicking *not reached*, asks again. *Decided against: opening You again, or clicking not reached, asks again.*
