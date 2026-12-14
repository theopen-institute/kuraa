---
status: in progress
area: process
---
# 0754 · Transitions kept apart, and marked

Kuraa is a prototype, used by few, and every device updates within days. Some code exists only to carry devices from
one version to the next: a record read in its old form, a key made again, a statement asked for once, a workspace begun
again. Until now such code was written where the rest is, and said so in words ("one from before 0713"); nothing found
it again, and nothing said when it applies. The 0.29.0 → 0.29.1 transition showed what that costs
([0731](0731-a-device-on-another-log-is-not-out.md) to [0751](0751-a-device-that-settles-writes-once.md)): what carried devices
across ran once, at the version's change, so a device updated late, or a workspace moved to a device later, was never
carried; and what it wrote, it wrote again at every start. The owner wants such code kept apart, so that it can stay as
long as it is useful, plainly marked for where and when it applies, and be dropped easily.

Two kinds, kept two ways.

## Carries: what moves a device's state forward (proposed)

What makes or changes state so that it is as the new version has it (files, keys, records, statements, a workspace's
base) is a *carry*, in a folder of its own (`packages/host/src/carries/`), one file each, listed in one place. Each says:

- **which record** made the change, and **the version** it came in;
- **where it applies**: on the device as it starts, in each workspace as it opens (those that come later too), in your
  settings, or in the next act on the device holding your identity;
- **whether it is needed, from the state itself**: never from "the version just changed", so a device updated late, a
  workspace moved or copied to it later, or a backup restored, is carried as the first was;
- **what it does**, which may run again at any time and changes nothing where nothing is to change (no record
  written twice: [0745](0745-what-kuraa-writes-by-itself.md)).

A runner calls each where it applies and says what it carried in the log; a workspace's Health
([0744](0744-a-workspaces-health-in-settings-workspace.md)) says what was carried there, and what could not be. A carry stays until it is
dropped by hand (its `until`, where it has one, says when it may be: below); its tests set up the old state, and check
it carried, twice.

## Old forms read: marked where they are read

Code that reads a form older versions made (a record, a file, a message) stays where the reading is, and is marked
where it begins, in a comment:

```ts
// TRANSITION(0753, until 0.32): a lockbox sealed X25519, read until no device seals one.
```

the record that made the change, and the version from which it may go (by default two minor versions after the one it
came in). Each place is marked, where a transition is in more than one (both signers, the host and the app); tests that
hold only a transition's code are marked too, and go with it. A carry is marked the same way where it has an `until`.

## What finds them

- `node scripts/transitions.mjs` lists every marked transition by the version it may go in, those due marked;
  `--due`, those due at the app's version. Built.
- `pnpm lint` (lint-made) checks each marker is well formed and names a record there is. Built.
- `pnpm release`, as it drafts a release's notes, names the transitions that may go once that release is out. Dropping
  them is a branch of its own after the release, merged as any: nothing goes by itself, and a transition still needed
  has its `until` moved on. Built.

## Steps

1. The markers, the list, lint and the release's reminder. *Built.*
2. Carries: the folder, the list, the runner at each place, the log and Health lines; a carry's tests. Then what
   carries devices now, written elsewhere, moved into it as each is next changed.

## Not marked

The code already reading older forms ("from before 0713" and the like, some 130 places) is not marked now: each is
marked as it is next changed, or dropped where it is plainly past. What must be kept for good (a workspace's history as
it was signed, which no device makes again) is no transition, and is not marked.
