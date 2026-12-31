---
status: done
area: people
changes: [0730, 0757, 1040]
---
# 1135 · Back by a new link at once, and an encrypted workspace opened by its link's key without a restart

> Found by the people sim ([1119](1119-people-simulated.md)). Someone who had left was sent a new link, pressed
> *Rejoin…*, and after two minutes was told that the two networks allow no direct connection, while the two computers
> were connected all along. Someone else joined an encrypted workspace by a link with only its servers on, and saw none
> of it until a member came online.
> A third, given a link someone else had used, was told after two minutes that the networks were the cause.

**Status: built.**

**Rejoining.** A device whose key is out of a workspace joins it again under a new key
([0730](0730-join-again-from-people.md)). Since a device has one key for its workspaces
([1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md)), it tried that key first, and took a new one once
it was told that it was removed. But the others say so to a key once, and then turn it away unheard. The copy that was
out had been told as it opened, so the join heard nothing. It went on until Kuraa was started again on the computer that
made the link.

**The link's key.** The key in a link opens the workspace's own history whoever is online
([0757](0757-the-workspaces-own-history-sealed.md)). It was looked for as soon as the workspace's policy came, while the
device was still joining, and the link is kept only as the join ends. So none was found, and it was not looked for again
until Kuraa started again. The tests started a host afresh after the join, where the app goes on from it.

## What is decided

1. **A device notes that its key is out as it reads so itself**, not only when a join is told: the next join there is
   as a new device from the start. Not where it is out only by its own person's word, which comes back under its key
   (0433).
2. **The link's key is looked for once the join is over**, at once, and then as before.
3. **Where the device that made the link was reached and said nothing, the join says that the link may be used or
   expired**, not that the network is the cause. A device does not answer a link that is over (1040's sixth decision),
   which stays; but the one joining knows whom it reached. Another device's silence says nothing of the link, as it may
   not know it.

## Not decided

- The join still waits its two minutes before it says so: the sender's device may be opening the workspace still, and
  answers once it has.
