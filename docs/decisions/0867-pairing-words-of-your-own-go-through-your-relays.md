---
status: done
area: sync
changes: [0748, 0850]
---
# 0867 · Pairing words of your own go through your relays, and a link with no server says so

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0875](0875-the-invite-and-move-pages-say-less.md).
<!-- /made -->

> Takes up what [0748](0748-pairing-words-found-when-typed.md) left for later, *a relay for pairing words, where two
> computers cannot reach each other directly (a phone on mobile data and a strict router)*, for the words
> [0850](0850-joining-through-the-workspaces-server.md) did not reach. No `PROTOCOL` bump: nothing said between devices
> changes.

**Status: built.**

## What was left

0850 made a workspace's server the way in for a device joining it: an invite link names the server's relay, and so do
the words of a link, so the computer typing them is reached through it where the two cannot connect directly. Every
other kind of pairing words still went direct only:

- **a device asking to be yours** (Settings › You › Add a device…), the words shown on the new device and typed on the
  one holding your identity;
- **a device asking to hold your identity** (Move…);
- **a server's words** (`kuraa server pair`), typed under Your servers › Pair a server….

These are the cases 0748 named: a phone on mobile data, a computer behind a strict router. And where a workspace has no
server, the invite dialog said nothing of why its link or words might not get through.

## What changed

1. **Words typed name a relay as they connect**, at once and not only after a direct try failed, as a joining device
   names its link's (0850). The relays are those your workspaces on this device name in their invite links: their
   servers' relays, and relays named in settings (`keptRelays`, the person's scope, from each workspace's link hints).
   HyperDHT tries the direct way beside it, keeps whichever works first, and leaves the relay once the direct way works.
   This is what reaches a device asking to be yours: it is new, and knows no relay to name itself.
2. **Every offer names those relays in its answer**, as an invite link's offer named the link's (0850), whatever its
   kind: a device of yours asking to hold your identity is in your workspaces already, and knows them.
3. **The words' exchange is unchanged**: OPAQUE between the two computers (0171), and the relay passes on only what it
   cannot read. A relay is named only where one is known: with none, the words go direct as before.
4. **The invite dialog says plainly when no server holds the workspace**: their computer has to reach yours directly,
   which some networks do not allow, and a server, added under Workspace settings › Add a server…, gets them in from
   anywhere. Where a server holds it, the dialog is as 0850 made it.

## Why

A person adding their phone is the one most likely to be on mobile data, and the words for it were the one kind with no
way around a router at all. Their workspaces' servers are machines with a public address they already trust to carry
their work; passing a few kilobytes they cannot read through one costs nothing where the two can connect directly.
Where there is no server there is no such machine, and the honest thing is to say so, and what helps.

## Not decided

- **A relay known to the app** (0850's open item) for someone with no server at all: words of their own, and workspaces
  with none, still go direct only.
