---
status: done
area: people
changes: [0723, 0702]
---
# 0727 · Devices of before removed and added again

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0732](0732-this-device-added-before-signs-in-again.md).
<!-- /made -->

> Changes [0723](0723-devices-confirmed-one-by-one-never-removed-by-default.md) and
> [0702](0702-one-holder-and-devices.md) (step 3d, *Devices confirmed*): a device vouched for before statements is no
> longer confirmed in *Settings › You*; it is removed and added again.

**Status: the owner's, 2026-12-13: "yes, remove the confirm flow". Built.**

## Why

0702 had the device keeping your identity confirm each device of yours vouched for before statements (its vouch names
no box key): **Confirm** wrote a statement for it into your settings (`statement:<signing key>`), which the device took
as its vouch the next time it opened them. Since [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md) step 5 a
key is a device of its person's only by a statement, so such a device is a member of none of your workspaces, your
settings among them. It could never take the statement: the row stayed listed, and pressing **Confirm** again did
nothing.

## Decided

- **Confirming is gone**: **Confirm**, **Confirm all as mine**, the route behind them (`/api/person/devices/confirm`),
  the statements it wrote into your settings and a device's taking of them. A statement written before is left in your
  settings, read by nothing.
- **A device of before says so in its row** among your devices: *Added before Kuraa 0.29: remove it, then add it
  again.* Its **Remove…** is the one every device has (it asks, and offers *lost or stolen*); then **Add a device…**
  and the words it shows make it yours again, stated as every device added today is.
- Never this device, nor a server device, as 0723's list had it.

## Built

The host's route and settings code (`http.ts`, `hub-person.ts`, `you.ts`, `youStore.ts`); `YourKeys.vue`,
`yourDevices.ts` (`addedBefore`) and `strings/identity.ts`; the wiki's *Working together*.
