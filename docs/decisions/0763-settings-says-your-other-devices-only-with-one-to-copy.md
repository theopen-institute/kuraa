---
status: done
area: sync
changes: [0461]
---
# 0763 · Settings says your other devices' workspaces only with one to copy

**Status: asked for by the owner (2026-12-14); built.**

Settings › You showed *On your other devices* whatever it held: with nothing to copy, only a line of how far this
device had heard from your others (*Not connected to iPhone (last connected 7 seconds ago). A workspace added there
since shows here once it is on.*), or *Every workspace your devices hold is on this one too.* The owner: *"Can we show
this section only if there are other workspaces? It seems unnecessary if there aren't. Also, it doesn't need to be a
live tracker of connections to other devices."* A phone is seldom connected, so the line changed every few seconds
and said nearly always that it was not.

## Decided

- **Shown only with one to copy.** Settings › You shows *On your other devices* only while one of your other devices
  or backups holds a workspace this one does not, or, in a browser signed in to a server
  ([0467](0467-a-seat-asks-your-computers-for-your-workspaces.md)), while there are your other devices to ask: the server
  cannot see the list, and Ask is how it is had. *Every workspace your devices hold is on this one too* is gone.
- **No line of how far this device has heard** ([0461](0461-your-workspaces-say-how-far-heard.md)) in Settings, nor
  of your settings still arriving: the tooltip says when one shows. The list is still asked again every few seconds
  while You is open, so one that arrives appears with nothing to do.
- **Where a workspace is added**, the page with no workspace and Add a workspace, the line stays as 0461 has it:
  there it says why a new computer offers none yet.
