---
status: done
area: sync
---
# 0229 · Of three devices, work a merger holds is left to it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0866](0866-a-merger-that-merges-nothing-is-passed-over.md).
<!-- /made -->

> Interprets [0077](0077-one-leader-per-room.md) (one merger for each pair, after
> [0038](0038-equal-peers.md)), as [0099](0099-servers.md) and [0112](0112-server-hardening.md) say who that is.
> No `PROTOCOL` bump: nothing said between devices changes, and a device of an older kuraa among them merges as
> before.

**Status: built.**

## What failed

The test of three devices editing at random (`sessions.test.ts`, seed 77) failed now and then, on CI and on a busy
computer: three devices, the same text in every room and file, but three heads, and one device in a session of its
own. Slowed down (the efficiency cores, at background priority), it failed 2 runs in 8 at main and 1 in 8 at v0.19.1;
at full speed, 0 in 10 and 1 in 10. Not a change since 0.19.1: the same cause in every failure looked at.

Of two devices, one makes the merges (0077: the lower key; a server, 0099). With three, A < B < C, A merges B's and
C's work, B merges C's, and C takes the others' merges as they are. So C holds A's merges as A made them, and B,
bringing C's work in, merged A's merges with its own; A merged B's merge with its newest; C took that; and so on.
While anything moved, each of A and B made a merge the other lacked, every second or so, for as long as the three
were connected: the commits never met, so neither did the sessions (a session gives way once the other holds its last
commit).

## What changed

A device does not merge work that another device connected to it already holds, where that other device makes the
merges between the two of them (its said head, or what was fetched from it, holds the commit). It waits, as it waits
for that device's own work: that device merges this one's work with it, and this one takes its merge. The same for a
space's history. Work no such device holds yet is merged as before, so one that is not connected, or does not have
it, holds up nothing.

The order of who merges whose is the same on every device (servers first, then the lower key), so the device first in
it never waits, and everything reaches it and comes back from it as its merges.

A test: three devices, the middle one apart while it and the lowest each commit; the highest takes the lowest's commit.
Once they meet, the middle one finds the lowest's commit at the highest, and takes the lowest's merge of the two
rather than making one (it merged it, before).
