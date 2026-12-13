---
status: done
area: people
changes: [0136]
---
# 0674 · A hello names its workspace only to its own

> Amends [0136](0136-what-a-review-of-the-whole-application-found.md)'s first hello, which already told a device not
> known no more than the workspace; follows [0050](0050-networking-review.md)'s weekly topics, and answers half of what
> [0670](0670-the-removals-gaps.md) left (a device answering anyone with its workspace's ID).

**Status: asked for by the owner (2026-12-12), after a talk of what the keys' review left; built.**

## Where it stood

Two devices that connect each say hello before either has heard the other. Since 0136 that first hello tells a device
it does not know nothing of who it is: no name, release, branches, records or ways to reach it. It still named the
workspace, by its ID, and the workspace it was forked from, with the commit.

Anyone who knows a device's key can connect to it: a member once, a device on the same local network, whoever runs a
node of the DHT the devices announce on. Each learned the workspace's ID, which never changes. Connecting to a few
devices told them which belong together, week after week, whatever 0050's weekly topics hide; and a fork's hello tied
it to the workspace it came from. A device key of its own each week would hide nothing while the hello says the ID.

## What is decided

1. **A hello names the workspace, and the one it was forked from, only where the other may know them**: a device it is
   paired with, one whose hello has shown it knows the workspace's secret (`belongs`, 0136), a device of the workspace
   it was forked from (which meets a fork as such, 0072), and from a device joining (it knows the ID from its link, and
   says it only to devices it reaches by that link). To anyone else it says `workspace: ''` and no `forkedFrom`.
2. **A hello with its workspace unsaid is taken as this workspace's where it shows it knows the secret, or comes from a
   member as this device's records say** (its secret may be newer than this one's: a device let in by one taken out
   since, 0670, must still meet the members, who judge its link), and, while
   joining (no secret to check it by), as the workspace being joined: the welcome's records show whether the device
   sending it is in, as before (0072, 0659). Else it is another workspace's, and turned away as before.
3. **No change to the protocol's number.** A device of a release before takes `''` as another workspace and says bye;
   that happens only between two devices of one workspace that do not know each other yet (each joined while the
   other was away), and they meet once either has the other's records from a member.

## What this leaves

- **The device keys still do not change**, so whoever watches the DHT long enough can still see the same keys announce
  under the same topics each week, and tie them together that way; and a device's address is seen by whoever it
  connects to, as on any network. A device key of its own each week takes that away: built after, as
  [0677](0677-a-device-key-of-the-week.md).
- What a hello still says to anyone: that the device runs Kuraa, the protocols it speaks, how it merges (`merges`) and
  which room protocol it uses. None of it names a workspace or a person.
