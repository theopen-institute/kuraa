---
status: in progress
area: sync
changes: [0921]
---
# 0996 · A join through a server alone opens at once, and a join says what it tried

Settles two of [0921](0921-a-network-sim.md)'s Later items: why a join through the server alone took 6.4 s, and a
*join report*.

## The 6.4 s was not a wait before the server

The sim's *no-udp-server* (the joiner on a network letting no UDP out, the workspace with a server reached over TCP)
joined in 6.4–6.8 s, steady to a tenth of a second. The joiner did not wait to turn to the server: it dials the
server's TCP address from the link as it starts, and was let in and had its copy in under a second. The rest was after
the join, as the app opened the workspace: its folder is called by its name (0847), and the node that joined is let go
of first. Letting it go waited 5.7 s, all of it in Hyperswarm taking its topics back.

Once let in, the joining node knows the workspace's secret and announces its topics, as a member does. An announced topic
waits for the swarm's server to listen; the server listens once the DHT has given its first answers; and where the DHT
cannot be reached, it gives up on them some 6 s after it started. Hyperswarm, closing, lets go of its topics first and
closes its server after, so the topic's wait held the close until the DHT gave up.

**Decided:** a device's swarm closes its server beside letting go of its topics, not after
(nodeTransport.ts). Closing the server ends its listening at once, and so the topic's wait; the notices taken back are
the same. Every device closing on such a network gains, not only a join: a workspace closed a moment after it opened
offline waited as long. *Built*, with a test of a device closed on a network where the DHT answers nothing
(node-close-unreached.test.ts); the sim's *no-udp-server* joins in 0.7 s since (6.8 s before).

## Steps

1. The swarm's server closed beside its topics. *Built.*
2. A join report: each way a join tried to reach a device of the workspace, when, and how each ended, said in the log
   as one block when a join fails or gets in only by a way it fell back on, and kept for a report of what went wrong
   (0936).
