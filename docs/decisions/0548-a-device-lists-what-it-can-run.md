---
status: done
area: run
changes: [0369, 0417]
---
# 0548 · Settings › Host lists only what the device can run

> Revises [0369](0369-what-the-platform-offers.md) (a feature needing a service the device lacks says why in its row)
> for Settings › Host's device features ([0417](0417-feature-5-shell-and-surfaces.md) §10); Settings › Components
> keeps saying it.

**Status: asked for by the owner (2026-12-08); built.** The owner, shown Settings › Host in a browser with System menu
bar, System pop-up menus and Haptics each ticked under an orange "Needs …, which this device does not offer: not used
here.": *"hide the rows that aren't available"*.

## What was there

Settings › Host listed every device feature (`"scope": "device"`), and under one needing a platform service this
device does not offer (the app's menu bar, the system's menus, touch feedback in a browser) said so in warning colour,
with its box still there to tick. The box did nothing: the feature is never started where its service is missing.

## What is decided

**Settings › Host leaves out a device feature that needs what this device does not offer.** Its choice is kept as it
was (on or off for this device), so nothing changes if the device later offers the service. Where none is left,
the list says there is no feature here for this device to switch.

- **Settings › Components still lists it**, under Host, with why it is not used here: that list is every feature, and
  says where each is switched.
- **What the shell refused of a device feature** (0417 §2) is still said in its row: that one runs.
- A workspace's or your features needing what this device lacks are not hidden: they are on for others too, and
  their rows say why they do nothing here (0369).
