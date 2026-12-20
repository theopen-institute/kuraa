---
status: done
area: people
changes: [0170, 0702, 0755, 0779]
---
# 0781 · A server device's own keys

**Status: built.**

> The owner (2026-12-14), of [0779](0779-an-x-wing-key-named-as-each-device-is-added.md)'s *Not decided*:
> *"look into the server device keys"*.

## What was found

A server device ([0170](0170-signing-in-to-a-server-from-a-browser.md)) keeps its keys in its own folder,
`server-devices/<id>/`: its signing key, the box key its person's identity names in its statement
([0702](0702-one-holder-and-devices.md)), and since 0779 its X-Wing key, with the statement naming it. Two things kept
those keys from being used:

- **Its hub read another person's keys.** It was started with no person file of its own, so it, and every workspace's
  node under it, read the box and X-Wing keys of the server process's own person (`~/.kuraa/box.json`, made on first
  use): keys its statement names nowhere, the same for every server device on the server. Its signing key where no
  other was given was the server process's too, and the device carries ([0754](0754-transitions-marked-to-go.md)) ran
  in the server's own folder.
- **It never said its X-Wing key.** A device says the statement naming its X-Wing key in each workspace
  ([0755](0755-sealed-to-devices-against-a-quantum-computer.md)) only where it keeps its person's file; a server device
  is vouched for, and keeps none, so the statement 0779 gave it stayed in its folder. Readers' devices sealed a space's
  key to its box key, a lockbox no carrier keeps.

So a server device read a space only while a reader's device was online to pass it in plain git over their link: with
none online, it had only the sealed packs the server carries, and no key that opened them. Since
[0778](0778-every-workspace-sealed-without-asking.md) every workspace is sealed, so this is the usual case for someone
who uses only their browser on the server. The everyone-space was spared: a server device copies it with the link's key
([0757](0757-the-workspaces-own-history-sealed.md)).

## Decided

1. **A server device's hub is its own folder's person's:** it is started with `server-devices/<id>/person.json` as its
   person file, so that it opens with the box and X-Wing keys its statement names, signs with its own key where its hub
   signs, and its carries run in its own folder. The keys are there already (made with it, sealed in its vault while it
   is not running, 0709): nothing is carried. *Built.*
2. **A device vouched for says its X-Wing key** as its identity named it: the statement kept beside its keys, or a later
   one the workspace has, for its person and the identity key that vouched; never one it makes, as it has no identity.
   Readers' devices then seal to its X-Wing key, which carriers keep, and it opens what a reader sealed while it was
   away. *Built.*

## Not decided

- **The server's own hub** reads the server process's default person file too: a server is no one's device, and holds
  no key a reader seals to, so nothing is known to depend on it. Left as it is.
  *Answered in the item itself: left as it is.*
