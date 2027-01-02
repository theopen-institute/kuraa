---
status: done
area: sync
changes: [0868]
---
# 1162 · A removed device's work, held by a whole pack at once

> Found by the people sim ([1119](1119-people-simulated.md)), 2027-01-02: someone removed their tablet, and then paired a
> server on their computer. Their phone, off all the while, never heard of the server, though the server passed it
> everything it had: an ask to be friends, left with that server, could not come.

**Status: built.**

## What happened

Your settings, and each sealed space, pass through a server as each device's chain of sealed packs
([0868](0868-sealed-packs-on-refs-of-their-own.md)). A pack holds what its device added, and builds on what it had read
of the others' chains. A device taken out has its chain taken by no server any more, as nothing should be taken that is
signed by a key no one answers for. So the packs the computer had built on the tablet's reached the phone, and could not
be read there: what they build on had no way to come. Everything the computer wrote after waited behind them.

0868 had foreseen it (item 7: a whole pack "sooner, where a chain it names as a parent has been let go of"), and it was
not built: the next whole pack came once the packs since came to 4 MiB, which for settings is years. The two met
directly, it would have come in; a phone and a computer seldom on at once may not meet for long.

## What it decides

1. **A chain of a device no longer in, or of someone who reads the space no more, that no whole pack holds yet, makes one
   due**, however little was written since the last. Any device that has read all of that chain, and has its work in
   its history, may make it: after a moment at random, as ever, so that mostly one does. *Built.*
2. **Once for each.** A whole pack says whose chains it holds, and how far; so none is made again for the same one. One
   whose work is not all in its maker's history makes none due, as a whole pack would not hold it. *Built.*

It costs one whole copy of the space for each device taken out that wrote in it since the last, as item 7 counted on.
A device stuck behind such packs reads on as soon as the whole pack reaches it: nothing is to be done on it.
