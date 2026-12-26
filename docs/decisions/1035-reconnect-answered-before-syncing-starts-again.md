---
status: done
area: sync
changes: [0454, 0837, 1025]
---
# 1035 · A device reconnected by its words says so before its syncing starts again

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1037](1037-joining-leaving-and-coming-back-on-one-set-of-rules.md).
<!-- /made -->

> Changes 0454 (a device's request answered by the one holding your identity), 0837 (a code made ready ahead) and 1025
> (Reconnect… where your settings have lost a device).

**Status: done**, not yet tried on devices. Reported by the owner (2026-12-25), from an iPhone and a Mac on 0.37.1.

## What there was

Reconnect… on the iPhone showed its words; typed on the laptop and confirmed there, the laptop said "The other device did
not finish" within seconds, at each try, and Reconnect… was gone from the phone until the app was opened again. Its log
had a new signing key kept at each try, and never that it was vouched for:

- The phone kept the vouch, then started every workspace's syncing again under its new key, and only then answered.
- The card with the words shows while a workspace here meets a device your settings do not. With syncing stopped nothing
  is met, so the card went, its words with it, and words no longer shown are called off: the laptop was cut off.
- Your settings' syncing never came back from being closed, so what follows the restart (your settings' new secret taken)
  never ran. What it waited for is not known: nothing said so, and a test on one computer does not show it.

## Decided

1. **Answered once kept.** The vouch and the settings key kept, the device answers; its syncing starts again after, then
   takes your settings.
2. **An answer under way is not called off.** Words cancelled or expired meanwhile end once the answer is done, and
   where it was, the other device is told.
3. **Words shown stay until they are taken or put away**, with the card they are in, whatever becomes of its reason.
4. **Closing waits 40 s at most for each of its steps**, and says in the log which it went on without.
5. **The words are made ready as the card shows** (0837's `ahead`): the phone took 13 to 20 s to be found by them.
6. An answer the device does not take is said in its log.

## Not decided

- What your settings' syncing waited for as it closed on the iPhone: its log says, the next time (4).
