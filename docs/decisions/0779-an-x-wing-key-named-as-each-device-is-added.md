---
status: done
area: people
changes: [0755, 0777, 0702]
---
# 0779 · An X-Wing key named as each device is added

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0780](0780-a-server-devices-own-keys.md).
<!-- /made -->

**Status: built.**

> The owner (2026-12-14), of [0777](0777-a-readers-key-carried-once-its-x-wing-key-is-named.md)'s *Not decided*:
> *"name the X-Wing key as a device is added"*.

## What was left

[0755](0755-sealed-to-devices-against-a-quantum-computer.md) names a new device's X-Wing key in the act that adds it
where the device asks by its words (Settings › You › Add a device…, a phone's pairing words), and the holder's own at
once. Three other ways a device is added named none, so the device waited for the holder's next act, sealed meanwhile
to its box key, a lockbox no carrier keeps:

- **Kuraa Notes made one of your devices** ([0601](0601-a-notes-app-on-kuraas-sync.md)): its request carried no X-Wing
  key, and it kept no statement from the answer.
- **A server made one of your devices from your computer** ([0702](0702-one-holder-and-devices.md): Your servers, or by
  its address): it gave only its signing and box keys.
- **Your server device vouched for by the identity a server keeps** ([0611](0611-server-held-identities.md), a browser
  signing in with an account's passkey): the same.

## Decided

1. **Kuraa Notes asks as any device does:** with its X-Wing key and its word for it, and keeps the statement your
   identity's holder answers with. *Built.*
2. **A server device's X-Wing key is made with its other keys**, before it is made, and given with its key's word for it
   when its key is asked for (`device-key`'s `xwing`, `xwingProof`); whoever vouches for it, your computer in the act
   that makes the server one of your devices or the identity an account keeps, names it in the same act, and the server
   keeps the key beside its box key, sealed in its vault as its other keys are, and the statement beside it
   (`xwing-named.json`). A server from before gives none and a holder from before names none: both are read as before,
   the key named in a later act. Only for a server device not yet made: one made already says its own as before.
   *Built.*

## Not decided

- **A server device's hub reads its keys from its own folder?** Its statement names the box key kept in its folder,
  and now the X-Wing key there too, but its hub is started with no person file of its own, so its node reads the box
  and X-Wing keys of the server process's default (the sealed copy's test names that box key for this reason). Found
  while building this; to be looked at on its own. *Done in [0780](0780-a-server-devices-own-keys.md).*
