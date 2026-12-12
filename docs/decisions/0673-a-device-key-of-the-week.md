# 0673 · A device key of the week

> Answers what [0670](0670-the-removals-gaps.md) left in Known limits; changes how devices meet on the DHT
> ([0050](0050-networking-review.md)'s weekly topics, [0136](0136-what-a-review-of-the-whole-application-found.md)'s
> hello).

**Status: found in a review of the keys (2026-12-12), asked for by the owner ("Do both option B and the weekly
topics"); being built, in the steps below.**

## Where it stood

A workspace's devices announce themselves on the public DHT under a topic made from its secret, which changes each week
(0050), so the topic says nothing about which workspace it is from one week to the next. But each announces itself under
its own device key, which never changes, and members dial each other by that key. Whoever runs part of the DHT, or
watches it, sees the same keys meet week after week: which devices belong together, from where, and when they are
online. And the first thing a device says on any connection, its hello, names its workspace's ID, to anyone who calls
it.

## What is decided

1. **A device says nothing of its workspace to a device it does not know** (step 1). Its first hello to a device it is
   not paired with, that has not shown it knows the secret (0136), carries no workspace ID, no `forkedFrom` and no
   `merges`: only the protocol, and the word that shows it knows the secret (`belongs`, which only a device that knows
   it can read, and which differs for each pair of keys). A device whose hello shows it knows the secret is told the
   rest at once, in a hello of its own (with what shows this device is in, if it asked: 0136's `prove`). A hello with
   no workspace but whose `belongs` holds is from the workspace; one where it does not is turned away as not in it.
   A device joining by a link still says its workspace and its link to whomever it reaches (it knows no secret to show,
   and must ask), and waits on a hello that names none for its welcome.
2. **Every connection through the DHT starts by saying whose it is** (step 2). Before anything else, each end sends,
   on a channel of its own (`kuraa-who`), its device key and that key's signature over the connection's handshake
   hash, which no other connection has. The link is known by that key, not by the key the connection was made with.
   Where they are the same (a server, a device joining, a device of before), nothing needs checking. One that says
   nothing in a few seconds (an older Kuraa) is known by the key it connected with, as before, so it hears why the two
   do not sync. Connections of this layer's own (the local network, TCP, tunnels) are made with the device key
   already, and say nothing more.
3. **A member's device is on the DHT under a key of the week** (step 3), made from the workspace's secret, its device
   key and the week (`weeklyKeyPair`, topics.ts), the same week as the topics. Every member works out every member's
   key of this week and last, so it can dial them, and so its firewall can tell who a key of the week is (a removed
   device: refused). A key of the week proves nothing by itself (anyone who knows the secret can make anyone's): the
   device proves it is who it says by step 2's signature, and only then is it known as that device; one that says it
   is another, or whom the key of the week was not made for, is closed. At a new week, and when the secret is made
   anew, the device goes on under its new key: its swarm is made again (its DHT connections close and are made again
   at once, as after the network changes).
   - **Servers keep their device key on the DHT.** Their keys are public anyway (`kuraa-server` lines, links' TCP
     hints, `server pair`), a device joining dials them by it, and a server's whole point is being found.
   - **A device joining** (without the secret yet) stays under its device key, and finds the members by the link's
     topic: they announce it under their keys of the week. The link's list of devices to dial (`through`, its issuer)
     reaches only its servers through the DHT now; its TCP hints are unchanged.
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

- Step 1: nothing a member sees. A device that knows the secret learns the workspace one hello later.
- Step 2: one message each way on each DHT connection, and one signature. A device of before waits a few seconds
  before it is told why the two do not sync.
- Step 3: a DHT lookup for each member's key of this week and of last, where there was one (both, in case clocks
  disagree near the week's end); at each new week, every DHT connection made again. Working out the keys is a hash and
  a key pair for each member, twice, once a week (and when the members or the secret change).
- Step 4: devices on different sides of the update do not sync until both are updated (merit over compatibility).

## What this leaves

- Whoever runs part of the DHT sees a workspace's devices under keys that change each week, and the same addresses:
  it can still guess that a key this week and one last week are one device from its internet address.
- A server is seen under the same key always, and who meets it: as before, its members are those that meet it.
- A device joining by a link shows the workspace's ID and the link (without its secret half) to whoever announces under
  the link's topic: someone who saw the link, as before (0654: what it shows cannot be used again).
