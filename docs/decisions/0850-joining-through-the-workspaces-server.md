---
status: done
area: sync
changes: [0053, 0112, 0171, 0515]
---
# 0850 · Joining through the workspace's server

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0867](0867-pairing-words-of-your-own-go-through-your-relays.md) and [0876](0876-the-invite-and-move-pages-say-less.md).
<!-- /made -->

> Asked by the owner (2026-12-16): *"The process of joining a workspace by a link or words has proven to be very
> unreliable. Once it's in place, syncing has been better, but it's hard to get started. Can something facilitate that
> initial meeting?"* They had been surprised by how bad it was, since the person sharing had a server set up.

## What was there

Once a device is in a workspace, it has several ways to reach the others: through another member's device (tunnels,
0053), through relays members offer it, over TCP to the workspace's server, and over the local network. It also
remembers addresses for next time. A device that is joining has none of these. It has to get through two connections
in a row, and each one needs a direct connection punched through both routers:

- **The words** (0171) go over the DHT only: the offer is found by its nameplate, then the two computers connect
  directly. There is no relay and no server. 0171 left *"a mailbox on a kuraa-server … as a second meeting place"* for
  later.
- **The link** is used by finding the workspace's topic on the DHT and connecting to a device that may let its holder
  in (0711). The link names the workspace's servers that take TCP (0053), and a server lets in by a link for one person
  (0112). But a server refuses a link for anyone, and does not help a joining device reach someone who can let it in:
  - a server's relay, like every device's, had a key made anew each time it started, and was told only to members
    (0112);
  - a link names only relays someone named in their settings.

When both computers are behind routers that change the port for each connection (phone hotspots, campus and carrier
networks), no direct connection can be made, and a step fails with no way around it. The owner's log on 2026-12-16 shows
two codes in a row ending *"no computer reached it"*.

## What is decided

HyperDHT lets the side that is found name a relay in its answer to a connection's first message (`relayThrough`): the
side that came then goes through that relay too, without knowing it beforehand. HyperDHT tries the direct way at the
same time, keeps whichever works first, and moves a relayed connection to the direct way once that works, closing its
connection to the relay. So a relay named in an answer costs the relay only the moment before a direct connection is
made, and the whole connection only where none can be.

1. **A server's relay keeps its key** (in its data folder, `relay.json`, as `kuraa relay`'s does). It says it among the
   relays it names in its hello, so its members remember it as they remember relays named in settings (0053). Every
   invite link a member makes then names it. *Built.*
2. **The device that is found names a kept relay in its answer**: a server's, or one named in settings, and never this
   device's own. This applies to every device of the workspace when it is behind a router, whoever came; Hyperswarm
   asks for a relay without saying who comes, so it cannot be kept to joining devices alone. A member's own relay,
   whose key is told only to members, is still not named to whoever comes (0112). *Built.*
3. **A joining device names one from its link too**, at once and not only after a direct try failed. This way an
   answering device of an older release is reached through it as well. *Built.*
4. **The words' offer names the link's relays in its answer.** The computer typing the words then reaches the offer
   through the workspace's server where they cannot connect directly. The words and their exchange stay end-to-end
   between the two computers (OPAQUE, 0171), and the server only passes on a few kilobytes it cannot read. *Built.*
5. **The invite dialog recommends the link where it goes through a server** (it names a server that takes TCP): *Send
   them this link* first, saying it goes through the workspace's server and is the surer way, now or later. The words
   are still offered, behind **Show the words**, no longer made at once (0515). Where there is no server, the dialog is
   as it was. *Built.*

## Why

The first meeting was the one connection made with no help at all, and it is the one a person sees fail. A workspace
that has a server already has a machine with a public address that its members trust to carry their work. Passing a
joining device's first connection through it needs no service run by the project, and it costs nothing where the two
computers can connect directly.

## What it costs

- **A server's relay is named in links**, so anyone holding a link can pair through it. It passes on only what it
  cannot read, and takes at most 128 relayed connections at once (0112). Most of those last only until the direct way
  works.
- **Members' connections go through the server's relay for a moment as they connect**, where the answering device is
  behind a router. This is a few kilobytes each, and the relay connection is closed once the direct way works.
- **A server that is offline costs nothing**: the relay try fails after 15 seconds, and the direct try goes on as
  before.
- **Nothing changes on a network that blocks UDP.** Relays are reached over the DHT; a pasted link still reaches the
  server over TCP (0053).

## Not decided

- A relay known to the app (the owner's servers, named by default), for workspaces with no server and for the words of
  a workspace with none. Its cost was weighed: little CPU, and the bandwidth of the first copies where they go through
  it. *Settled: said in [0867](0867-pairing-words-of-your-own-go-through-your-relays.md) too, and kept there.*
- A waiting room: a joining device leaves its request at the workspace's server, and an admin's device lets it in the
  next time it is online, so that the two need not be online at once.

## Later

- The relay's limit of 128 connections at once, for a server with many members, once it is seen to be reached.
