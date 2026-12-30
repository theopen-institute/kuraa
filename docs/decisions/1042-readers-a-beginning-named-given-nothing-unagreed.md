---
status: done
area: people
changes: [0073, 1020]
---
# 1042 · Readers a beginning of the log named are given nothing of a sealed space until agreed to here

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1045](1045-mends-to-joining-and-leaving-from-failing-tests.md).
<!-- /made -->

**Status: decided by the owner (2026-12-26: "This is a big problem. How can we fix it?"; "If your findings check out,
make the mend"), built.** Found in the review of [1039](1039-the-policy-of-protocol-34-reviewed.md), finding 1: a
beginning of the log ([1020](1020-the-log-begun-again-in-place.md)) carries the policy's whole state, and with it what
each sealed space's readers agreed to ([0073](0073-encrypted-spaces.md), step 2b). A device behind where the state
stood has only its writer's word for it. So whoever held the writer's device could say that anyone reads any space,
the owner too, agreed to, with no reader asked.

## What was found

Traced in the code, and run.

- A reader's device seals a space's key for whoever the policy says reads it (`spaceKeyring.ts`, `sealFor`:
  `Policy.audienceReaders`), and nothing else is asked. Run on the simulator: Cy's device, away while the writer
  confirmed more, followed a beginning whose state named Ada, the owner, in a space of Bo's and Cy's; to its policy
  she read it, with no one proposed.
- It seals them the **latest** key (`sealToNamed`: "to a reader's key named since that has none of them"), under which
  all since the last change of readers was written, not only what comes after. Run on the keyring: the key opened on
  the newly named person's device.
- It serves them the space's history in the clear too, as to any reader (`access.ts`: the refs shown, the tips said).

A device that holds the log to where the state stood does not follow such a beginning (1020, `differs`): Bo's did not.
It takes one reader's device behind.

## Decided

**What a device gives of a sealed space, it gives to those it knew to read it.** As a device goes on under a
beginning, whoever the new policy names as reading a sealed space (the workspace's own history too, where it is
sealed) that the policy it held until then did not is noted there, on that device alone (`readers-withheld.json`;
`Identity.withheldReaders`). To them it seals no key of the space and serves none of it, whatever the state says was
agreed. They count as readers in every other way: nothing of how the policy is judged changes, and no new key is made
on their account. It ends for someone in one of two ways:

- **A reader this device knew has sealed them the space's latest key**: it holds a lockbox of one of the latest
  epochs, for a key of theirs, made by the key of someone else who reads the space and is not withheld from there.
  So where the beginning was true, and a reader had agreed while this device was away, it learns so from that
  reader's own act, as soon as their lockbox comes. Someone a state alone named has none, and can make none that
  counts: theirs are their own.
- **This device's person agrees**: they are shown as proposed to the space's readers are (*Permissions*), and **Yes**
  ends it for that space (`Identity.agree`), with no record made where the policy has them agreed to already.

A device that holds the log and checks the state notes no one: the state is what it worked out.

No change of protocol: the records are as they were, and every device judges them alike.

## Steps

1. The note made as a device goes on under a beginning (`identity.ts`, `goOnUnder`), and ended by its person's
   agreement. *Built.*
2. No lockbox made for those noted, as the members change or before the next sealing; ended by a reader's lockbox
   (`spaceKeyring.ts`: `notSealedTo`, `shown`). *Built.*
3. None of the space served to their devices (`access.ts`, `readsSpace`: the refs shown, the tips said, the sealed
   chains taken from them). *Built.*
4. Shown to this device's person as proposed (`pathRules.ts`, `proposedIn`). *Built.*

## Not decided

- Whether a beginning should carry the readers' signed agreements themselves, checked by every device, which would
  cover a device that comes to read a space after (a change of protocol; with 1039's finding 1).

## Later

- A space this device first learns of from a beginning: everyone it names is noted, and only this person's **Yes**
  ends it, as the device knew no reader of it. *Known limit.*
- A workspace that is not sealed is as it was: its owner reads everything, so whoever a beginning makes its owner
  does. With the audit of forking (1039, finding 1).
  *Settled by [1050](1050-a-change-of-owner-is-a-new-beginning.md): only its owner begins it.*
- With *Owner can read everything* on, a space made after a beginning names whoever the beginning made owner.
  *Settled by [1050](1050-a-change-of-owner-is-a-new-beginning.md): only its owner begins it.*
- Run on a real host too (`peers-sealed-readers.test.ts`: a sealed workspace, the beginning made by hand on its
  owner's device and handed to a reader's device that was away; no key sealed, no access, no ref shown, no tip said,
  until its person's **Yes**), and with the two devices connected under the beginning: the owner's is sent no ref,
  no key and no file until then, and all three after. That run showed a device noting its own person, named by the
  beginning, and so never taking the space: a device notes no one of its own. And a reader's lockbox ending it,
  between three hosts: the owner added and agreed to by one reader, whose device sealed the key for them, while the
  other reader's device was away; the log then truly begun again; that device, back, held back from the owner under
  the beginning until the first reader's device opened and it took the lockbox, with no **Yes** said on it.
  *Done here.*
