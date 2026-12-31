---
status: done
area: sync
changes: [0376, 0757]
---
# 1128 · A server joins a sealed workspace at once, and the welcome keeps asking for your workspaces

> Found as the people sim ([1119](1119-people-simulated.md)) was made larger: a sealed workspace with two servers, and
> a second device for someone in a workspace already.

**Status: built.**

## What is decided

1. **A server let into a sealed workspace looks for no copy of its history.** None of it is ever given to a server in
   the clear, by anyone. It asked each device all the same, then each again, and joined after 11 to 24 seconds in place
   of three. It has what it is to hold as it is let in, and the packs come as it syncs.
2. **The welcome asks for your workspaces for as long as it is shown.** It asked once, as your name arrived from your
   other device. Their list is sealed, and the key to it may come a moment later, so the list was read as empty and
   never asked for again: a new device was offered nothing to copy. A workspace another device lists meanwhile now shows
   too.
