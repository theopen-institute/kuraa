---
status: done
area: people
---
# 0410 · Your identity on a hub with no workspace open

> Fixes what [0386](0386-welcome-signs-you-in-from-another-device.md) assumed, found while building
> [0402](0402-signing-out-of-a-device.md): that the page reaches its host's identity routes from the welcome.

**Status: built.** The owner (2026-12-05), after 0402: *"fix the welcome gap"*.

## What was wrong

The page reaches your identity (`/api/person…`: made, copied from another device, its recovery key) and pairing
(`/api/pair…`: shown as words) through a workspace's host. On a hub with no workspace open, its own address answered
every `/api/` path with *This is a hub*, so the page found no identity there (`hostPerson` takes a 404 as none). The
welcome then left out *I use Kuraa on another device* (0386), and Settings › You had nothing of your identity, on any
device with no workspaces yet: a new install of the desktop app or the phone, or a device signed out (0402). 0386's
tests used a host of one workspace, which answers them.

## What changed

- **The hub answers your identity's routes itself**, at its own address, where it keeps its owner's identity (on
  this computer alone, not a server: as `managePerson` is given to its workspaces' hosts): `/api/person…` and
  `/api/pair…`, with the access code, through the same routes and the same callbacks as each workspace's host
  (`personRequest` in `http.ts`, the hub's `personHost`). Every other `/api/` path still says it is a hub.
- **Nothing changes in the page**: it asks its host's address as before, and now finds the identity there.
- **Tests**: `hub.test.ts` (made empty, copied from another device, offered as words, with no workspace) and
  `hub.spec.ts` (the welcome on a hub with no workspace signs you in from another device).
