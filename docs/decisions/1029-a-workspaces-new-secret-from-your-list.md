---
status: done
area: people
changes: [0376, 0433, 0916, 0974, 1025]
---
# 1029 · A workspace's new secret taken from your list, by a device signed in again

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1030](1030-a-claim-of-yours-stays-in-your-list.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md) and [1041](1041-a-persons-key-and-three-acts.md).
<!-- /made -->

**Status: done**, not yet tried on devices. Asked for by the owner (2026-12-25), after
[1025](1025-settings-met-again-and-where-each-workspace-is.md) left it open.

## What there was

A device removed gives each workspace it was in a new secret (0916), but the one it was removed from where it was not
said to be lost (0433). Signed in again, it was handed your settings with their new secret (1025), and nothing of the
workspaces': it looked for each by the secret of before, was turned away, and had to be joined to each again by a link.

Your list of workspaces, in your settings, says each one's secret (0376), so the device had the new one at hand. It did
worse than not use it: each device writes the entry again where it differs from what it holds, so the one signed in
again wrote the old secret over the new, the others wrote theirs back, and so on without end (85 writes by each in a
minute, in the test). 1025, by which the settings sync again, made that reachable.

And the removal itself stopped counting once the device was back. A key's revocation carried a secret where a device of
the workspace signs with the key (0974); signed in again, the device signs with a new one, and its word for that takes
the place of the one before. So by the records none counted, and the device signed in again could not tell that the
secret in your list is the newer; or, where another device had been removed earlier, that one's secret counted again,
and it took its own, of before, for the current one. Your settings were cut off the same way, 1025 or not.

## Decided

1. **A device takes what your list says before it writes there.** Where an entry has another secret than the workspace
   here, its records and secret are taken as those handed with the vouch are (`PeerNode.handedOn`, 1025): the secret
   only where a removal says it is the one that counts (3). *Built.*
2. **The secret listed is written over only by one known to be newer:** the last counted removal's, or the one that took
   the listed one's place on this device. Else the entry is left as it is, and the device is still said to hold the
   workspace. *Built.*
   A workspace claimed (0753) has the same id and is another since: where the entry is of the other
   (`Identity.sameLog`, by what each genesis goes on from, 1020), nothing is taken from it, and it is written over as
   before this record. *Built.*
3. **A device's removal goes on carrying the secret once the device is back** (`revocationCarries`; 0974's second step).
   That a device signed with the key revoked is told, where none does now, by the X-Wing key its identity named for it
   (0755), which stays on record. A computer keeps its X-Wing key whatever it signs with, so this tells which computer it
   was too: a revocation passed on by that same computer (a thief's, who has its files) carries nothing, as while it was
   out. The rest of 0974's step stands: the key was that person's, the revocation counts by their identity's log, and
   another device of theirs, or an admin's, passed it on. Where the X-Wing keys do not say, it is read as before. *Built.*

What 3 lets a member do that 0974 did not: with one computer, by giving it another X-Wing key, make a removal of a key
of their own that carries a secret of noise. One with two devices could already.

**A device removed as lost or stolen comes back so too, once you sign it in again.** It was to be joined to each
workspace again (0433). Signing it in is your identity's own word, given on the device that keeps it, and hands it your
list, by which it could copy every workspace on it already. Not signed in again, it has neither your settings nor any
new secret: nothing here lets it in by what it knew.

## Not decided

- Two devices of yours, one with a workspace you claimed and one still with the workspace as it was, each write its
  entry in your list by turns, as before this record. *Settled by [1030](1030-a-claim-of-yours-stays-in-your-list.md).*

## Later

- To be tried on devices: a phone removed and signed in again, with a workspace whose secret changed meanwhile.
  *Settled by [1056](1056-a-workspaces-secret-that-stays.md): a removal changes no secret.*
- Beside a device on 0.37.0, not tried: it reads a removal the old way. Where another device had been removed before, it
  goes back to that removal's secret, may write it over the one listed, and may refuse a link made by a device with this,
  until it is updated. By the code the two still meet, each keeping the secret before the one it has.
  *Settled by [1050](1050-a-change-of-owner-is-a-new-beginning.md): 0.37 no longer syncs with it.*
