---
status: done
area: people
changes: [0755, 0073]
---
# 0777 · A reader's key carried once its X-Wing key is named, and a key long awaited said

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0779](0779-an-x-wing-key-named-as-each-device-is-added.md) and [0871](0871-nothing-sealed-to-a-box-key.md).
<!-- /made -->

**Status: built.**

> The owner (2026-12-14), of the stall the sealed-pack tests met after v0.31.0 (a reader back from being away that never
> took in what was sealed meanwhile): asked what was recommended, *"yes, do both in a worktree"*.

## What was wrong

[0755](0755-sealed-to-devices-against-a-quantum-computer.md) lets carriers (servers, computers of full history) keep a
space's lockboxes sealed `xwing-1`, so a reader away when the space's key changed takes the new one from any of them.
A device whose X-Wing key its identity has not named yet is sealed to its box key (X25519), and those lockboxes go among
readers' devices alone. The naming comes after the device: at once on a device holding its identity, else at the
holder's next act, which may be days away. A lockbox made in that time stays X25519 for good: 0755 seals a device named
later under a new epoch at the next sealing, but leaves the epochs before it as they were. So a reader whose key changed
while it was away (another reader joining two heads in a new epoch, say, or someone leaving the space) waited for
another reader's device to be online with it, and nothing said so: its sealed pack logs stopped at the first block of
that epoch (`NoKey`, read again whenever keys came, never said).

## Decided

1. **Sealed anew to the X-Wing key once named.** As the members change (records came, among them maybe an X-Wing key
   named), a reader's device seals each epoch it opens, of each space its person reads, `xwing-1` to each device whose
   lockbox of that epoch is to its box key and whose X-Wing key is named now, where its person still reads the space
   (`SpaceKeyring.sealToNamed`). Carriers keep those, so the device takes the key from any carrier as it comes back.
   Nothing more is opened to anyone: the device opened that epoch with its box key already. *Built.*
2. **A key long awaited is said.** A device notes since when each sealed pack log of others has stopped for want of
   its epoch's key (`SealedPacks.keyAwaitedSince`), of the spaces its person reads now (a space read no more is rightly
   sealed to none of its devices), and says it with how it syncs (`keyAwaitedSince`, `kuraa.sync-state` 1.1). After
   ten minutes the sync light says, delayed (yellow): *Some work shared with you has not opened on this device yet: its
   key comes from the device of another person it is shared with. It opens once one of them is online.* Not kept across
   a restart: the wait is counted again from it. *Built.*
3. **Said:** the wiki's Keys and codes, *Sealed spaces*. *Built.*

## Not decided

- **A device's X-Wing key named with the device.** 0755 names a new device's key in the act that adds it, and the
  holder's own at once where its identity's key is in hand; other devices of a person wait for the holder's next act.
  Naming them sooner (an act of its own, or at the holder's next start) would leave step 1 less to do. *Done in
  [0779](0779-an-x-wing-key-named-as-each-device-is-added.md), for each way a device is added.*
