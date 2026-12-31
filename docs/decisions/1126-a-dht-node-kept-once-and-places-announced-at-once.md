---
status: done
area: sync
changes: [0828, 0921]
---
# 1126 · A DHT node kept once, and a meeting place announced as someone comes

**Status: found by the people sim (1119), 2026-12-31; built.**

## What went wrong

- **A server asked to join a workspace just made stood for some 100 seconds, about every other time.** A server names
  its DHT node in every hello (0099), and each time the device hearing it gave it to its own DHT node (`addNode`),
  which keeps the same address again each time. With eight entries HyperDHT takes its table for a full one: to learn how
  its router treats it, it leaves out the five latest and asks others. All of them were that one server, so it had one
  answer where it needs three, did not know its router, and refused each connection that had to be opened through it,
  until the copies were dropped. A device with a server in a workspace already is the one it happened to. In the
  public DHT, with many other nodes, it is hidden most of the time.
- **A recovery by a link (0828) found no one, though a device of the workspace was on.** A device announced the places
  of its workspaces' people as it looked at them, once a minute, and a server every ten. Someone let in and gone again
  before that had only their lost device's own announcement, and the new device asked that one alone.
  And places that could not be announced, on a network that stops UDP, were taken for announced: for up to ten minutes
  after the device came home, no one was waited for.
- **Then, about one time in five, it still did not find the device it knew of.** Between a hotspot and a home a
  connection is opened by chance among the ports, which HyperDHT tries for some 35 s; what asks gave up at 20 s,
  a limit meant for the exchange once connected.

## What is decided

- **A DHT node another device names is added only where it is not known** (`startFromToo`), and the nodes kept
  between runs are each kept once as they are read.
- **A meeting place is announced as the workspace's people change**, by a device and by a server, gathered over a
  second. Then only what is new is announced, and what is gone taken back; what could not be announced is tried at the
  next look. All of them are announced again every ten minutes, as before, and the look each minute stays for what was
  not told.
- **A device asked is given as long to be reached as HyperDHT tries** (the look 40 s in all, not 30), and 20 s
  to answer once connected.
- **The network sim asks both**: *second-workspace-server*, *recover-on-hotspot* and *recover-on-hotspot-server*.
