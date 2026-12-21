---
status: done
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
2. A join report, below. *Built.*

## A join report

A joining device keeps, for the one join, each way it tried to reach a device of the workspace: through the DHT (with
the relay Hyperswarm gave it to fall back on, where it had one), on the local network, and to a server's TCP address
(the link's, or one it was told; one it would not dial is said with why). Each with when it began, from the join's
start, and how it ended: connected (through the DHT, at what address), or failed and why (HyperDHT's reason in plain
words, as Details says it, or TCP's: refused, timed out), or still trying as the join ended. Between them, what the
devices reached did: connected, and by what way; turned it away, and why; let it in.

It is written in the log as one block, `join report: …`, its first line how the join ended and after how long, its
last how this computer stands on the network (as Details says it), when the join:

- **failed**, but for Kuraa closing: kept too, the last five in the process, and put in a report of what went wrong
  (0936) as its `joins`, which `kuraa server reports <id>` writes out under *Joins that failed*. A server on an older
  release drops the field; the log, which the report carries, still has each;
- **got in by a way it fell back on**: a try failed before it got in, or it got in over TCP, a server's address being
  where a network that does not reach the DHT goes.

A join in by the first way it tried says nothing more than it did. Nothing is shown in the app: the sentence a failed
join gives the person, and its Details, are as 0921 made them. The aim is a failure in the field saying which of the
sim's scenarios it is, or which to add. *Built*: joinReport.ts, with a test of the trace (join-report.test.ts) and one
of a join that fails (peers-invites.test.ts).
