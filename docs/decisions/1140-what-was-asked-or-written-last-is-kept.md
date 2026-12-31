---
status: done
area: sync
changes: [0387, 1132]
---
# 1140 · What was written last goes before you leave, and what was asked for is copied after a stop

> Found by the people sim ([1119](1119-people-simulated.md)). Someone wrote a sentence and left the workspace a second
> later: the sentence stayed in their own copy, and nobody else ever had it. And a phone switched off as it was signed in,
> before its first workspace was copied, came back with "No workspaces yet", the workspace ticked in the welcome forgotten.

**Status: built.**

## What it decides

1. **Leaving a workspace, or taking this device out of it, first writes, commits and gives what was typed here.** What
   counts of someone who is out is what this device had committed as they left, and nothing is taken from it after. What
   was still being typed was committed half a minute later, for no one. Now it is committed first, and given to a device
   connected, any of them, as a device that closes gives its last to a server
   ([1132](1132-what-was-done-last-given-to-a-server-on-closing.md)): five seconds at most, and no wait with none
   connected. *Built.*
2. **Workspaces of yours asked for on this device are asked for until they are here.** Those ticked in the welcome
   ([0387](0387-welcome-offers-your-workspaces.md)), or downloaded from Settings, are kept in the browser until each is
   copied, or said not to be had. An app closed meanwhile copies the rest as it is next opened. Nothing not asked for is
   copied. *Built.*
