---
status: done
area: people
changes: [0050]
---
# 0677 · A device key of the week

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0970](0970-what-a-device-serves-and-what-it-takes-first.md) and [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md).
<!-- /made -->

> Answers what [0670](0670-the-removals-gaps.md) left in Known limits, and what
> [0674](0674-a-hello-names-its-workspace-only-to-its-own.md) left (keys that do not change); changes how devices meet
> on the DHT ([0050](0050-networking-review.md)'s weekly topics).

**Status: found in a review of the keys (2026-12-12), asked for by the owner ("Do both option B and the weekly
topics"); built, in steps 2 and 3 below; step 1 is 0674, built beside it.**

## Where it stood

A workspace's devices announce themselves on the public DHT under a topic made from its secret, which changes each week
(0050), so the topic says nothing about which workspace it is from one week to the next. But each announces itself under
its own device key, which never changes, and members dial each other by that key. Whoever runs part of the DHT, or
watches it, sees the same keys meet week after week: which devices belong together, from where, and when they are
online. And the first thing a device says on any connection, its hello, names its workspace's ID, to anyone who calls
it.

## What is decided

1. **A device says nothing of its workspace to a device it does not know**: built on its own, as
   [0674](0674-a-hello-names-its-workspace-only-to-its-own.md), and kept as it is there (`workspace: ''` to a device not
   known, filled in by the one hearing it where the hello shows it knows the secret, while joining, or where its
   records say the sender is a member; `merges` still said). Without it, a key of the week would hide nothing: the
   hello would say the ID.
2. **Every connection through the DHT starts by saying whose it is** (step 2). Before anything else, each end sends,
   on a channel of its own (`kuraa-whose`), its device key and that key's signature over the connection's handshake
   hash, which no other connection has. The link is known by that key, not by the key the connection was made with.
   Where they are the same (a server, a device joining, a device of before), nothing needs checking. Meanwhile the
   other end's link, opened as it connected, waits for this end's. One that says
   nothing in a few seconds (an older Kuraa) is known by the key it connected with, as before, so it hears why the two
   do not sync. Connections of this layer's own (the local network, TCP, tunnels) are made with the device key
   already, and say nothing more.
3. **A member's device is on the DHT under a key of the week** (step 3), made from the workspace's secret, its device
   key and the week (`weeklyKeyPair`, topics.ts), the same week as the topics. Every member works out every member's
   key of this week and last, so it can dial them, and so its firewall can tell who a key of the week is (a removed
   device: refused). A key of the week proves nothing by itself (anyone who knows the secret can make anyone's): the
   device proves it is who it says by step 2's signature, and only then is it known as that device, and judged as it
   (refused where it is out); one whose signature does not hold is closed. At a new week, when the secret is made
   anew, and once a device joining has joined, the device goes on under its new key: its swarm is made again (its DHT
   connections close and are made again at once, as after the network changes); a week begun while the app was in the
   background, as it comes back.
   - **Servers keep their device key on the DHT.** Their keys are public anyway (`kuraa-server` lines, links' TCP
     hints, `server pair`), a device joining dials them by it, and a server's whole point is being found.
   - **A device joining** (without the secret yet) stays under its device key, and finds the members by the link's
     topic: they announce it under their keys of the week. It looks the topic up again after 3, 6 and 15 seconds,
     then every minute, until it is let in (it never looked again before: it had no members to miss, and dialled the
     link's maker by its key). The link's list of devices to dial (`through`, its issuer) reaches only its servers
     through the DHT now; its TCP hints are unchanged.
   - **A fork** dials the devices of the workspace it came from under that workspace's keys of the week, and by their
     own keys (that workspace's servers).
   - **A member that missed a new secret** (offline when someone was removed) is under a key from the secret before.
     The others dial the members also by their keys under the secret before the current one, from the records, until
     it catches up; its own dials and topic find no one but servers, TCP and the local network.
   - The local network, TCP and tunnels keep the device key: they are not public, and the first two only reach
     devices told where to look by a member. Relays have keys of their own already. Pairing (`server pair`, the
     pairing words) is unchanged.
4. **Protocol 19, and the oldest synced 19.** A device of before dials members by keys they are no longer under, and
   cannot tell who calls it under a key of the week: the two do not sync, and the newer says so in its hello, as for
   any protocol too old (0121). **Update every device**; a workspace whose devices are all updated syncs as before.

## What each costs

- Step 2: one message each way on each DHT connection, and one signature. A device of before waits a few seconds
  before it is told why the two do not sync.
- Step 3: a DHT lookup for each member's key of this week and of last, where there was one (both, in case clocks
  disagree near the week's end), and the same under the secret before, where there was one: up to four. At each new
  week, every DHT connection made again. Working out the keys is a hash and a key pair for each member, up to four
  times, once a week (and when the members or the secret change).
- Protocol 19: devices on different sides of the update do not sync until both are updated (merit over compatibility).

## What this leaves

- Whoever runs part of the DHT sees a workspace's devices under keys that change each week, and the same addresses:
  it can still guess that a key this week and one last week are one device from its internet address.
- A server is seen under the same key always, and who meets it: as before, its members are those that meet it.
- Near a week's end, a device whose clock is behind dials the others' keys of the week before for a while: the one
  ahead finds it, so they meet all the same.
- A device joining by a link shows the workspace's ID and the link (without its secret half) to whoever announces under
  the link's topic: someone who saw the link, as before (0654: what it shows cannot be used again).
- **A spent link (used or revoked) is announced a while still** (found on 0.28.0's candidate; the owner chose it). Its
  topic had stopped being announced once it was spent, and its holder had dialled the link's maker by its device key
  and been refused with the reason; under keys of the week it found no one, and waited out the join's two minutes.
  The latest 8 spent links' topics are announced until each expires (a week from when it was made, for one that never
  does), so a device trying one is told at once that it was used or revoked. Whoever holds a spent link sees the
  members' keys of the week and addresses meanwhile (in 0.27 they saw their lasting device keys). A join that finds no
  one at all still says the link may have been used or revoked.
- A device that has just joined over a DHT connection is let in once more as it goes on under its key of the week (its
  DHT connections made again); over the local network, not.
