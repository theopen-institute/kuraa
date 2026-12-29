---
status: done
area: people
changes: [0433, 0880, 0916]
---
# 1025 · Your settings met again by a device signed in again, and where each workspace is

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1029](1029-a-workspaces-new-secret-from-your-list.md), [1035](1035-reconnect-answered-before-syncing-starts-again.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), [1080](1080-the-workspace-list-held-to-its-card.md) and [1084](1084-once-each-and-said-plainly.md).
<!-- /made -->

> Changes [0433](0433-your-devices-and-a-device-removed-comes-back.md) (what a device signed in again takes),
> [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md) (what Settings › You says of your workspaces) and
> [0916](0916-the-removal-carries-the-secret.md) (a device retired in one workspace, and your settings).

**Status: done**, not yet tried on devices. Asked for by the owner (2026-12-25): a workspace made on the laptop was
nowhere on the iPhone, and nothing said why.

## What happened

The iPhone was removed on 21 December, by mistake and not as lost, and signed in again that evening
([1004](1004-a-device-listed-once-and-told-it-was-removed.md)). A device removed so may come back: its removal carries
no new secret in the workspace it is asked in. In the person's other workspaces, and in their settings, it carries one
(0916, *Not decided*). The laptop, vouching for the phone, handed it their settings' store with the new secret; the
phone, which held that store already, took nothing (`YouKeeper.joinNow`: *already this store*). It looked for the
others by the old secret, and was turned away for four days, hundreds of times (*not in this workspace*). Its
workspaces synced all the while, so it looked signed in. A workspace made on the laptop since was never listed on it.

## Decided

1. **What is handed with the vouch is taken, by a device that has the store already.** Its records first, then its
   secret, where the last counted removal among them carries it (`PeerNode.handedOn`), as from a device it is connected
   to. Where neither secret is one a counted removal carries and they differ, the store is copied anew and what was
   here filled in, as on a first sign-in (1018). *Built.*
2. **A device is not let in by the secret of before.** It would have mended itself so, but whoever holds a device that
   is lost holds that secret too (0916). The identity's own word, given again, is what brings it the new one.
3. **You says when your settings have lost a device.** Where a workspace here met a device of yours a day or more after
   your settings last did, Settings › You says when they last synced, and that workspaces made since may be missing,
   with **Reconnect…**: this device's words, typed on the device with your identity key (or your sign-in again, where a
   server keeps it). On the device with the key, it says to choose it on the other. A device that is only off says
   nothing: your workspaces have not met it in the last day either. Nor is one said that your settings have met since
   by a new key, as after Reconnect…: the times of its old key stay apart for good. *Built.*
4. **Each workspace says where else it is.** Under its name in Settings › You › Your workspaces: *Also on iPhone and
   kuraa.example.org*, or *Not on your other devices*. As your settings list its holders and servers, and as the
   workspace itself met your devices in the last fortnight. Nothing where neither can tell. *Built.*

A device removed does stop syncing your workspaces, as before: nothing to change there.

## Not decided

- Whether a device removed but not lost should keep its way back in your other workspaces and settings too, their
  secret not made anew (0916 left it open). Signing in again now mends your settings; a workspace whose secret was made
  anew while the device was away is still joined again by a link. *Settled by [1029](1029-a-workspaces-new-secret-from-your-list.md): the secret is made anew as before, and taken
  from your list on signing in again.*

## Later

- Reconnecting makes the device a new signing key, as every sign-in does; the one before stays yours, with no device
  signing by it, until it is removed. *Done in
  [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md).*
