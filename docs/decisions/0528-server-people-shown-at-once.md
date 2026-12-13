---
status: done
area: servers
changes: [0451]
---
# 0528 · A server's people shown at once

> Asked by the owner (2026-12-08): *"Clicking the "People" button under server management (in "You" settings) is
> extremely slow, often taking 10-15 seconds. Why?"*, then *"do 1 and 2 for now"*.

**Status: built.** It changes how Settings › You › Your servers' **People…** ([0451](0451-a-servers-owner-and-admins.md))
is answered, and keeps the DHT node a while after a server of yours is asked.

## Why it was slow

Each **People…** asked the server afresh over the DHT: the process's DHT node made where nothing else held it (no
workspace's swarm), the server looked up on the DHT by its key, a hole punched to it, and the node destroyed as the
answer came, with what it had learnt of where the server was. The server itself answers at once. And You's dot
([0520](0520-your-servers-said-reached.md)) had asked the same question (`people`) a moment before, keeping only your role.

## What changes

- **Its last answer kept, a minute.** The hub keeps, by server, its owner and admins as it last said them (`people`,
  from **People…**, You's dot, or a recovery's telling, 0454). `GET /hub/api/servers/<key>/people` answers from that
  where it is under a minute old, marked `earlier: true`, and clears the recovery's *look at its people* mark (0473 M9)
  as an answer asked then would: it is the server's word since the recovery. `?fresh=1` always asks.
- **Shown, then asked again.** The page shows a kept answer at once and asks again with `fresh`, without holding the
  buttons, showing the new answer where People… is still open; an error then is said as any other.
- **Forgotten as it may change**: a claim (pairing), an admin taken off, the owner handed on, the server removed, or
  any request failing.
- **The DHT node held two minutes** after each request to a server of yours (`holdDht`, let go of as the hub closes),
  so the next is neither started afresh nor looked up again: the node remembers where it found the server
  (hyperdht's relay addresses, kept by the node).

## Not decided

- **The server's address in its line**, so a cold node could dial it without looking it up: a change to the line read
  by old apps and servers, useful only for a server on a fixed public address, and a stale address costs a lookup;
  left until a cold **People…** is measured with these two in.
