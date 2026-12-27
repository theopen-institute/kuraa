---
status: in progress
area: people
changes: [1013, 1020]
---
# 1021 · The writer is the device its owner says

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1026](1026-the-reports-of-25-december.md), [1044](1044-a-primary-device-left-behind-by-a-sign-in.md), [1050](1050-a-change-of-owner-is-a-new-beginning.md) and [1053](1053-the-primary-device-passed-on-by-itself.md).
<!-- /made -->

**Status: decided by the owner (24 December: "do the explicit writer implementation"). Built in the host and People; tried between devices in tests, not on real devices.**

## What was wrong

Since 1013 one device of the owner's, the writer, confirms the changes to who is in. Which one was whichever took it
up: any device of the owner's made itself the writer at its next change, wherever it read no writer to wait for.
Two that did so apart (each updated alone, or each after a lost writer was signed out) began two chains, and every
audit of 24 December found another case in the rule for who goes first: a device that stood down, one that had met
no one yet, one made the writer while behind, two beginnings of the log.

## The decision

**Which of the owner's devices confirms the changes is the owner's to say.** A device makes itself the writer, where
there is none to wait for (none yet, its term ended, its key cut), only:

1. **where its person says so there**: People › *Confirm changes on this device* (shown on a device of the owner's
   wherever it may; `Settling.canTake`), or a handover made on it;
2. **where it made the pinned genesis** and no chain is read under it yet: the device that founded the workspace,
   or began its log again as the writer (1020), goes on;
3. **where it is the one device of the owner's in the workspace**: an owner with one device never chooses, and when
   a lost writer is signed out and one device is left, that one goes on by itself.

Nothing else changes. No device is made the writer over one whose term stands (1013): a writer that is away is
waited for, one that is lost is signed out first. How a chain is read, and which checkpoint may appoint, are as
they were; only when a device writes one that appoints itself.

### What it costs, said to the owner

- **One more step where the owner has several devices** and the writer is gone or has ended its term: after
  signing a lost writer out, or *Confirm changes on another device…*, the owner chooses *Confirm changes on this
  device* on one of the others. Until then changes wait (they count all the same), and People says so at once on
  the owner's devices; Health after an hour.
- **At the update to protocol 34** the device that founded the workspace goes on by itself. Where that device is no
  longer in and the owner has several, the owner chooses one.

### What goes with it

- The rule of the full audit's finding 1 that a device takes no term before it has compared records with another
  (`met`), and that a device which ended its term takes none by itself: neither is asked any more.
- Kept: the mend for a device made the writer while behind, which the owner can still do by hand; the lesser of
  two beginnings followed (1020), for two devices each told to, apart.

## Steps

1. **The rule** (`checkpointing.ts`, writeNext; `Identity.begunBy`). *Built* (`begun-again.test.ts`,
   `writer-lost.test.ts`, `policy-review-1224.test.ts`, `policy-audit-1224.test.ts`).
2. **Said and chosen** in People: the button wherever the device may, and the line that changes wait for the
   owner to choose; Health's line. *Built.*

## Not decided

- Whether a server of the owner's may be chosen as the writer (1013's open item, as before).
