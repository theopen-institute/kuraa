---
status: done
area: people
changes: [1020]
---
# 1048 · Devices left under a beginning by a writer since signed out are brought back

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1057](1057-the-reviews-of-27-december.md) and [1086](1086-the-beginning-the-owner-stands-by.md).
<!-- /made -->

**Status: decided by the owner (2026-12-26: "Mend the split: automatic where nothing was settled, otherwise ask"),
built.** Found by histories of the writer's rules played at random (three in 2,400), and shown by a test: the primary
device begins the log again ([1020](1020-the-log-begun-again-in-place.md)) and some devices follow; another of the
owner's devices, which has not heard, signs it out and is made the primary device under the beginning of before. The
devices that had gone on stayed under a beginning whose maker is out, and the rest under the first: two workspaces,
for good. Each beginning was valid by its own rules.

The rules already bring a device across to a beginning beside its own made by a key that is the owner's now
(`goOnIfBegun`, the third full audit). Nothing made one.

## Decided

**The primary device, holding a beginning that goes on from its own, made by a key that was the owner's and is theirs
no more, and not followed here, begins the log again; the devices under that beginning cross to it.**
(`identity.ts`, `begunBeside`; `checkpointing.ts`, `writeNext`.)

- **By itself where it holds nothing settled under that beginning**: no checkpoint of it that places anything. Nothing
  is undone, and no one is asked.
- **Else as the owner asks.** Something was confirmed there (someone let in, taken out, a role), and beginning again
  here undoes it. On the primary device Health says how many changes, and that Tidy the record of changes in People
  brings the devices back, those changes then to be made again if wanted. Said in place of "this device cannot
  follow" or "does not match", which would send the owner elsewhere. Someone taken out there who is in again is said
  on the devices that knew ([1047](1047-a-removal-undone-by-a-beginning-said.md)).
- **Not where the workspace was handed on by that beginning**: its state names another owner, and the device left
  behind says so as before (`missed`).

No change of protocol or of how the log is read.

What it goes by is what the device holds: a checkpoint under the other beginning that no device has passed on yet is
not seen, and the log is begun again by itself though something was settled there. Then those changes are undone
without the asking; 1047's note still says who is in again.

## Steps

1. The rule, and the count on the primary device's settling. *Built* (`writer-split.test.ts`: the split, which failed
   first; something settled there, asked and tidied; an ordinary tidying, untouched).
2. Health's line. *Built.*

## Not decided

- **A split this does not mend** (a review's replay of the random histories): the primary device ends its term, a
  device already signed out takes it up and begins the log again, and the first follows, letting go of the checkpoint
  that ended its term; the rest wait for it for good. No beginning is held unfollowed there. Proposed, reasoned only:
  a device offering a beginning also offers the chain up to where it goes on from
  ([1039](1039-the-policy-of-protocol-34-reviewed.md), finding 1). *Done in [1086](1086-the-beginning-the-owner-stands-by.md), another way: that was tried and healed none.*

## Later

- A writer put out that began the log again twice: the devices two beginnings down do not cross (`goOnIfBegun` looks
  one beginning back). Reasoned by a review, not run. *Done in [1086](1086-the-beginning-the-owner-stands-by.md).*
- The random histories weighted so that these orders of events come by the dozen, as the acceptance of this mend. *Done in [1086](1086-the-beginning-the-owner-stands-by.md).*
