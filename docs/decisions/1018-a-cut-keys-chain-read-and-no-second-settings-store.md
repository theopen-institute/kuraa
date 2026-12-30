---
status: done
area: sync
changes: [0205]
---
# 1018 · A lost device's sealed chain read after a recovery; no second store of your settings where the first copy fails

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), [1089](1089-only-what-is-checked-is-deleted.md), [1092](1092-a-change-the-host-has-not-taken-is-kept.md) and [1093](1093-a-change-to-your-settings-as-its-steps.md).
<!-- /made -->

**Status: two faults the audit of 23 December found, mended. Neither tried on devices.**

## 1. A reader takes the chain of a key cut since

[0868](0868-sealed-packs-on-refs-of-their-own.md), *A key cut since*, says a carrier takes no new commit signed by a cut
key, and a reader may, judging each plain commit inside it by the cut. The pack logs did so (0830: `signerReads`). The
chains did not: taking one asked whose the device is now, and a device whose key a recovery left behind is no one's. So
a recovery on a blank computer, in a workspace on sealed refs (every sealed one since 0914), copied the workspace from
its server and refused the lost device's chain each time: an empty copy, with every byte and key there.

**Decided, as 0868 has it.** Where a device's person does not read the space now, its chain is still taken if all of
these hold (`readOnce`, nodeHistory.ts):

- the device taking it is a person's, not a server's, and its person reads the space;
- the chain's device signs with a key that was once a person's (revoked, or left behind in a recovery: `onceOfKey`);
- that person reads the space now.

A server and any other carrier take nothing more than before. A server's key was never a person's, so a server's chain
is never taken this way; nor is one of somebody who no longer reads the space. The signature is checked as before, and
the write gate judges each commit inside by the cut. *Built.* `recoveryKeyDoor.test.ts` now recovers on sealed refs too;
it timed out before.

## 2. Your settings' store, still to be taken, founds none meanwhile

A device vouched for is handed where your settings are (0454), and copies them in the background. Where the other
device was not reached in the copy's two minutes, or the app stopped first, the new device founded a store of its own:
0205 had "not reached, the store here is put back", and with none here that meant a new one. Where they came from was
held only in memory, so nothing tried again, and the two stores, with different IDs, never met. A server paired from
that device then carried the wrong one as yours.

**Decided: the rule a server device has (0384, "it never founds one of its own") holds for every device while a store
is on its way.**

- Before the copy begins, where it comes from is written beside the store (`you.taking.json`, readable by its owner
  only): whose it is, the workspace and the device to copy from, and where the store that was here is put aside. Not
  the key your settings are sealed with, nor the other device's address on its own loopback.
- While that file is there, opening the store takes it again and founds nothing: as the app starts, as your identity
  changes, and each minute while none is open. Settings › You goes on saying that your workspaces show once your settings arrive.
- A copy that fails leaves nothing of itself; what was here stays aside. Once the copy is whole the file says so, so
  an app stopped then opens it without copying again. The file goes once the store is open and what was put aside is
  filled in. A stop anywhere between is finished at the next start.
- Where this device has another identity by then, the file is dropped and what was put aside is put back.

This changes 0205: not reached, the store that was here is not put back and opened, but kept aside until yours is in.
*Built* (youStore.ts); youStore.test.ts fails a copy, starts again and takes it.

Two mends after a review of this (24 December), *built*:

- A store opened here while such a file was left over (a device of the server's, started again after a try that
  failed) is put aside, `.replaced-<time>`, and filled in from like any other; it was removed, as a copy cut short.
- A try that fails waits longer before the next: twice as long each time, fifteen minutes at most. Vouching again,
  or another identity, starts afresh.

And two after the review of protocol 34 the same day, *built*: with the first copy failed and the device that
vouched gone for good, this device kept no settings and refused every change, however long it waited (0.36 fell back
to a store of its own).

- Each try asks every device the store's records were passed on by (eight at most), not the one that vouched alone.
- Where none is reached, Settings › You says so, with *Go on without them…*: the note is dropped and the store that
  was here put back, or one founded. Yours is taken once this device is added again from one that has it.

And two from the audit of the same day, *built*, both in 0.36 too:

- A store taken whole from another device starts what this one keeps of it afresh (`settings-taken.json`, kept by
  identity, not by store): what it had kept of the store before was laid over the new one, signed by a key no other
  device counts, and the devices read different settings for good.
- Git's locks on the branches, left by a Kuraa killed in the middle of a save, are taken away as a folder is opened,
  where they are older than ten seconds (`clearRefLocks`): git never clears them, and no setting could be changed
  again; a workspace's the same.

## Not decided

- *Settled by the owner, 24 December:* a device that waits says so and offers to go on with settings of its own (above).

## Later

- Each try copies from the one device that vouched (or the server a recovery found). It could ask any device of
  yours, as a workspace's copy does (`also`), once the store's records name them.
  *Done here: up to eight other devices of yours are asked beside it.*
- A try looks for two minutes of every three while none is open. On a phone that may want a longer pause after the
  first few. *Done here: the pause doubles with each try, up to 15 minutes.*
