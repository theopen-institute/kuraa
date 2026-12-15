---
status: done
area: people
changes: [0702]
---
# 0723 · Devices confirmed one by one, never removed by default

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0727](0727-devices-of-before-removed-and-added-again.md) and [0821](0821-deletions-made-outside-asked.md).
<!-- /made -->

> Changes [0702](0702-one-holder-and-devices.md), whose *Devices confirmed* listed your devices of before statements
> each to tick, and removed every one left unticked when you pressed **Confirm**.

**Status: the owner's, 2026-12-13, on meeting it: "There's a button that says confirm, but if the tick mark isn't checked
it actually removes the device. That's terrible." Built.**

## What was there

*Settings › You*, on the device keeping your identity, listed your devices vouched for before statements, each with a
tick box, and one button: **Confirm**, or **Confirm, and remove n** (in red) while any was unticked. Pressing it confirmed
the ticked and removed the rest, with no question asked. A list of tick boxes reads as "tick what you want to act on",
so leaving one alone looked like doing nothing to it; and the button said *confirm*. The owner met it confirming their devices, their phone among them.

## Decided

- **Each device has its own buttons**: **Confirm**, which confirms that one at once, and **Remove…**, which opens the
  same dialog as **Remove…** in the list of devices (it asks, and offers *lost or stolen*). No tick boxes.
- **Confirm all as mine**, where there are several, confirms every one listed. It removes none.
- **Nothing is removed by being left.** A device not confirmed stays listed, and keeps syncing as a device of before,
  until it is confirmed or removed. The route (`/api/person/devices/confirm`) still takes `remove`, for nothing in the
  app now: the page sends it empty.

## Built

`YourKeys.vue` (the list and its buttons) and `strings/identity.ts`; the wiki's *Working together*.
