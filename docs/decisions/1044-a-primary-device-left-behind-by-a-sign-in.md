---
status: done
area: people
changes: [1021, 1026]
---
# 1044 · A primary device left behind by its own device signing in again is said, and ended in one step

**Status: decided by the owner (2026-12-26: "now fix the primary device warning"; of three ways put to them, "One
button in People"), built.** Health in the owner's App Testing said changes to who is in it "have been waiting since
Dec 25 for the owner's primary device", and People that it was theirs, to sign out in Settings › You if lost. Neither
of the owner's devices was lost, both were open, and nothing settled.

## What was found

The workspace's primary device ([1021](1021-the-writer-is-the-device-its-owner-says.md): the writer) is named by the
key a device signs with. App Testing's was a key the owner's iPhone signed with on 25 December, when it opened the
workspace first after an update and began its log. The phone then signed in again, several times, in joins that failed
([1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), what there was, 1: "a workspace whose primary
device was the phone settled nothing more after one"); each gave it a new key, and the one before was never signed
out. So:

- the key is the owner's still, by their identity's word, so its term is not vacant and no device may take it (1021);
- no device signs with it: the phone says another key now, so nothing can write under it, or end its term;
- People could not name it (no device says that key), and Settings › You lists several such keys of the phone's (the workspace knows four), as
  "A device of yours (…)" or as "iPhone", with nothing to say which the workspace waits for.

1040 gave a device a key that lasts, so this no longer comes about. What it left is a workspace that waits for good.

## Decided

The rule stays: a term ends by its writer's word, or by the owner's identity signing the writer's key out. Nothing in
how the log is read changes, so no device needs this release to agree with one that has it.

1. **The host says it.** Where the writer's key is the owner's still and no device in the workspace signs with it,
   the owner's own devices are told so, with the key (`settling.writerGone`, `peers/checkpointing.ts`); others are
   not. A writer that is only away is not this: its device signs with that key still. *Built.*
2. **People says it, and ends it in one step.** On the owner's device, at once and not after an hour: "This
   workspace's primary device was one of your devices before it signed in again, so it settles nothing now", and
   **Make this the primary device** signs that earlier sign-in out by their identity (as Settings › You removes a
   device: it asks that it is them) and then makes this device the primary one. Health says the same, and leads to
   People. *Built.*

Considered and not chosen: a term counted vacant by itself where no device signs with its writer's key. It changes how
every device reads the log (a protocol break), and reopens rules audited many times over for one state that no longer
comes about.

## Tests

`core/host/test/begun-again.test.ts`: a primary device whose device signs in again without the key of before signed
out is said to the owner's other device with its key, and to no one else; one only away is not; signed out, the other
device takes its place and what waited is placed. `core/client/test/workspaceHealth.test.ts`: Health's line, at once.
Read against a copy of App Testing's records, the host names the phone's key of 25 December.

## Later

- The other keys such sign-ins left (the workspace knows three more of the phone's) stay listed in Settings › You
  until removed there one by one. Whether a key of yours that no device signs with anywhere is said as that, or
  offered to be removed together, is not decided.
