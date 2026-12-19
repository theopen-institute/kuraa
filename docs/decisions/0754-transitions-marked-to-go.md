---
status: in progress
area: process
---
# 0754 · Transitions kept apart, and marked

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0923](0923-health-said-plainly.md).
<!-- /made -->

Kuraa is a prototype, used by few, and every device updates within days. Some code exists only to carry devices from
one version to the next: a record read in its old form, a key made again, a statement asked for once, a workspace begun
again. Until now such code was written where the rest is, and said so in words ("one from before 0713"); nothing found
it again, and nothing said when it applies. The 0.29.0 → 0.29.1 transition showed what that costs
([0731](0731-a-device-on-another-log-is-not-out.md) to [0751](0751-a-device-that-settles-writes-once.md)): what carried devices
across ran once, at the version's change, so a device updated late, or a workspace moved to a device later, was never
carried; and what it wrote, it wrote again at every start. The owner wants such code kept apart, so that it can stay as
long as it is useful, plainly marked for where and when it applies, and be dropped easily.

Two kinds, kept two ways.

## Carries: what moves a device's state forward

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

As built (step 2): a carry asked again after it carried, and still needed, could not carry, and is said so; one that
throws is said so with what it threw, and the next go on. One run at a time in a place, asked again meanwhile, runs once
more after it. The device's run as each person's hub starts, before their workspaces open; a workspace's as its host has
started (a server's too); your settings' as their store opens where this process keeps it, and again as it changes (a
computer of yours on an older version may have written it); the holder's once in each act, the first time the
identity's key is had in it (`whileIdentityHeld`, where the key store's is read, or in hand from its file), so what they
sign with it must be what any act's words permit (signerActs.ts), as this device's own vouch is. What was carried is
kept in the process, since Kuraa started: Health says it quietly beneath its lines, and what could not be as a delayed
line, tried again as the workspace next opens. `node scripts/transitions.mjs --check` (pnpm lint) holds the list to the
folder: each file listed once, its id its file's name, a record there is, its version and scope, and one with an
`until` marked TRANSITION with the same.

## Old forms read: marked where they are read

Code that reads a form older versions made (a record, a file, a message) stays where the reading is, and is marked
where it begins, in a comment:

```ts
// TRANSITION(0755, until 0.32): a lockbox sealed X25519, read until no device seals one.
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
2. Carries: the folder, the list, the runner at each place, the log and Health lines; a carry's tests. *Built.* Then what
   carries devices now, written elsewhere, moved into it as each is next changed: the first, your settings waiting since
   the 0.29 releases started in place ([0750](0750-your-settings-started-late-in-place.md)), `settings-started-late`.
3. The transitions written before, sorted (2026-12-14: every place saying "from before", "legacy" and the like, read).
   Those that fall due at 0.30 to 0.32 are marked where they are: what carries devices among them (0700's git folders,
   0705's person folders, 0673's settings signed again) is marked, not moved, as each goes within two releases and
   moving it would need runner moments of its own (a workspace before its host starts, the device before any hub).
   *Marked.* Those due already, or dead since 0.29.0 (no device older than protocol 24 syncs), go in branches of their
   own by area: peers below protocol 24, settings keys from before 0454 and 0298, the device's leftovers (an identity
   file from before logs refused, not read as none), browser storage and older hosts, the server's self-update, and the
   release's scripts with a release. What is kept for good is left unmarked (below). *Dropped: peers, settings keys,
   the device's leftovers, browser storage (what older hosts are met with is a word or two each, left), the server's
   leftovers; those due at 0.30 (0655, 0657, 0661 and 0673 in your settings, 0700's git folders; 0698's 404 kept, as a
   server keeping no accounts answers so too); and, as the owner answered that no server runs a release before 0.27 nor
   any project says its kind in `khaani:`, the archive of every platform (0492: neither made nor looked for), Khaani's
   move to `khaani-type:` (0597), and what servers before 0642, 0645 and 0473 W1 were met with; then, as both its servers run 0.30, what servers before
   0.29 were met with too (codes of eight digits before 0694, settings unsaid before 0697 and 0702, workspaces given and
   what is set for people unasked before 0698 and 0699).*

## Not marked

The code already reading older forms ("from before 0713" and the like, some 130 places) is not marked now: each is
marked as it is next changed, or dropped where it is plainly past. What must be kept for good (a workspace's history as
it was signed, which no device makes again) is no transition, and is not marked.
