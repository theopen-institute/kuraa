---
status: done
area: apps
changes: [0291, 0327]
---
# 0360 · Every transport let go of in the background

> Follows the second review of the core (3 December 2026, kept outside the repository): its finding 7, *"on the phone,
> suspending leaves LAN and the TCP listener open"*, and its disagreement with [0249](0249-what-the-audit-leaves-open.md),
> whose internal `Transport` interface was to wait *"until phones need another"*: the review, *"phones need it now, for
> suspend and resume"*. Changes how [0291](0291-kuraa-on-an-iphone-and-in-testflight.md)'s and
> [0327](0327-a-phone-syncs-in-the-background.md)'s suspend and resume let go of the network.

**Status: built.** The owner: *"finish everything that's left"*.

## Why

A phone's app going to the background suspends its host (0291): every link closed, and Hyperswarm's connections, its
discovery and its DHT node suspended. The TCP listener and the socket on the local network were left as they were.
iOS may take back the sockets of an app it suspends (Apple's *Networking and Multitasking*: a listening socket
reclaimed comes back "defunct"), and nothing reopened them on resume: on the app's return this device could be listening
on nothing and saying nothing on the local network, so devices on the same network would no longer find it there until
the app was quit and opened again. The review found it by reading; it was not checked on a device.

## What is built

- **A transport, internal to the host's peers** (`peers/transport.ts`): what devices reach this one by, with
  `suspend`, `resume` and `close`. There are two: **Hyperswarm and its DHT node**, and **TCP with the local network**
  (the share of the process's listener this device takes, and its socket on the local network). What rides on them
  (relayed connections, tunnels, links) stays the node's, as do the handshake, admission and every limit (0249).
- **Suspended**, the node closes its links, then lets go of each transport: the local network left, its share of the
  TCP listener given up (the port closed once no workspace of the process takes it), the DHT suspended as before.
- **Resumed**, each is taken up again, the local network first, as it is back at once: listening again (on a new
  port, where it was any free one), saying so on the local network, then the DHT; then the devices are dialled, as
  before.
- A start that is under way as the device is suspended or closed lets go of what it took.

## Left

- **Dialling through a transport**: the interface 0249 sketched had `dial` too. Dials stay in `connections.ts` (TCP
  and the local network's) and `reaching.ts` (the DHT's), as there is still no third way to reach a device to choose
  among; that is the time to move them. *Known limit.*
- **Tried on the phone**: by the owner, with another device on the same network and the DHT out of reach.
