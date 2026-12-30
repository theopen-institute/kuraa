---
status: done
area: people
changes: [0504, 0702, 0708, 0713, 0899, 0903]
---
# 0918 · An operation names its person

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0929](0929-the-policy-read-checked.md), [0939](0939-a-keys-first-claim-stands.md), [0958](0958-left-behind-and-the-statement-named-as-judging-reads-them.md), [1013](1013-one-log-read-from-the-top.md) and [1067](1067-a-change-names-its-person-alone.md).
<!-- /made -->

> Changes [0504](0504-the-policy-settled.md), whose order judged each operation with who is who as the records before
> it said; [0702](0702-one-holder-and-devices.md) and [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md),
> whose statements an operation now names; [0708](0708-four-holes-in-the-identity-closed.md), whose revocation
> reaching back stays; [0899](0899-what-the-policy-audit-of-18-december-found.md), whose R7 this builds; and
> [0903](0903-the-policy-settled-by-the-owners-checkpoints.md), whose one order this reads in one pass.

**Status: 0899's R7, asked for by the owner (2026-12-18); built 2026-12-19, in the same protocol bump as 0903, 0915
and 0916 (31).**

## What there was

An operation was signed by a device's signing key, and whose the key was, the policy worked out from the records
before it in the one order: a statement by the person's identity for the key as a device (0702, 0713). So
`policyInOrder` worked who is who out again at every identity record in the order, each time from the whole prefix
(`contextOf(before.slice(0, n))`): with *k* identity records among *n*, *k·n* (0899's B6). A key's cut, where its
revocation came before the operation, was read from the same prefix, and where it came after, from the whole order
(0708).

## Decided

**An operation names its person.** Each operation carries its maker's identity ID and the number of the statement by
which the signing key is theirs (0713), both signed in the operation's text with its parents and signer (`person`,
`n`, in the record as in the entry; `i:` and `n:` after the signer in `policyMessage`). Judging counts it as that
person's where a statement of that person's for the key is on record, numbered as the operation says or higher, made
by a key ever that identity's (not disputed), and the key is theirs as the whole order says. Not the number alone: a
later statement of the same key by the same person replaces the earlier in every store (0713, `saidLater`), as when
two copies on one computer each state the computer's key, so the one named may be gone, and a higher number than any
held is a statement not yet here. Where none that high is on record yet, the operation waits, as it did for the vouch.
A device names the highest-numbered statement its workspace holds for its key; one whose key is stated with no number
(from before 0713) names none.

**One naming none is its key's person's as the whole order says.** Operations from before this record carry no
statement, and stay on record for good: no re-founding. Each is attributed as the whole order has who is who
(`personOfKey`): the same as before wherever who is who came first in the order, which `recordOrder` has it do.

**The cuts stay the order's, in one pass.** Who is who is worked out once, for the whole order. Walking the order once
gives each operation its place, each counting revocation its place, and each change of an identity's that leaves a
key behind (a recovery, a move listing fewer: 0702) its place, by the identity's log as far as that change. A key cut
before an operation (its revocation or that change earlier in the order; or never stated as a device, a vouch from
before 0702 alone) counts for nothing from there on; cut after it, it counts where its revoker had seen it (0708's
`ops`), or everywhere where no device of its person said. A
revocation from before 0903, which said no `policyHeads`, falls last and cuts nothing, as before. `contextOf`,
`contextAt` and `WHO_KINDS` go; `evaluateInOrder` takes one context, which is given each operation it is asked about.

**What settling means now.** Nothing later changes how an operation before it was judged, for the records the order
places: operations, revocations and identity changes. A statement that comes later makes an operation naming it count
where it did not: as a vouch coming first in the order did before, and as a device joining has always had it (its
records come together).

**One protocol bump with 0903, 0915 and 0916.** A device of before would hash an operation naming its person without
the name and refuse it: the floor is 31 already.

## Steps

1. *Built.* **The entry.** `PolicyEntry.person` and `n` (policyOps.ts, `MakerStatement`), signed in `policyMessage`
   and `opHash`, checked by `entrySigned` (both or neither); the policy record carries them (records.ts, signed in the
   record's text as every record's `person` and `n` are). The genesis a claim foresees (`genesisOf`, founding.ts) names
   the claimant's statement too, as `forkUnder` makes it (members.ts, `Identity.makerStatement`).
2. *Built.* **Making.** `PolicyMaking.makePolicy` names the highest-numbered statement for this device's key
   (`statementFor`); `makeOp` takes `by`.
3. *Built.* **Judging in one pass.** `policyInOrder` (who.ts) as above; `PolicyContext.personOf` and `cutKey` take the
   operation; `evaluateInOrder`'s `at` gone.
   *Mended in 0.34.1* (2026-12-19, a copy of App Testing on the owner's phone, from its server): a key's word ended at
   the first change of its identity's under which no statement for it counted, and so, for a key stated by a key further
   on in the identity's log (the owner's, rotated after it began), at the log's first event, before anything it signed.
   A key of theirs revoked since then lost everything it had ever signed, as its end fell before all of it: App Testing's
   first admits, by a device of the owner's retired later, so the people they let in (Mateo, and one more) were no
   one, on every device on 0.34.0. Their work waited on each new copy for a join that had happened, and would have been
   refused once they updated. Now a key's word ends at such a change only where a statement for it counted before it.
4. *Built.* **Said anew**: the wiki's Policy in full, step 1.

## Not decided

- Whether an operation by a key stated with no number should refuse to be made until the statement is numbered (every
  device since 0713 numbers its statement as it syncs its person; none unnumbered is known).
  *Settled by [1067](1067-a-change-names-its-person-alone.md).*

## Later

- 0899's R8: the reactions in one place. *Done in [0919](0919-the-reactions-in-one-place.md).*
