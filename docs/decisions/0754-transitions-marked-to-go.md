---
status: done
area: process
---
# 0754 · Transitions marked, to go after a version or two

Kuraa is a prototype, used by few, and every device updates within days. Code that only carries what an older version
made, or an older device says, across to how things are now is needed for a version or two, then only weighs on what is
read: a record read in its old form, a key made again, a statement asked for once. Until now such code said so in words
("one from before 0713"), and nothing found it again. The owner wants it easy to drop.

## The marker

Where such code begins, a comment says so:

```ts
// TRANSITION(0753, until 0.32): devices from before 0.30 have their X-Wing keys named at the next act.
```

- the record that made the change it carries devices across;
- the version from which it may go: by default two minor versions after the one it comes in (from 0.30, `until 0.32`);
- what it does, and what goes with it, where that is not the marked function or block alone.

Each place is marked, where a transition is in more than one (both signers, the host and the app). Tests that hold only
a transition's code are marked too, and go with it.

## What finds them

- `node scripts/transitions.mjs` lists every transition by the version it may go in, those due marked;
  `--due`, those due at the app's version.
- `pnpm lint` (lint-made) checks each marker is well formed and names a record there is.
- `pnpm release`, as it drafts a release's notes, names the transitions that may go once that release is out. Dropping
  them is a branch of its own after the release, merged as any: nothing goes by itself, and a transition still needed
  has its `until` moved on.

## Not marked

The code already reading older forms ("from before 0713" and the like, some 130 places) is not marked now: each is
marked as it is next changed, or dropped where it is plainly past. What a transition must keep for good (a workspace's
history as it was signed, which no device makes again) is no transition, and is not marked.
