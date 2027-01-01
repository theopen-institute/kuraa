---
status: done
area: people
changes: [0454, 0883, 1057]
---
# 1061 · Out, or back in, without a word: said

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

**Status: done (2026-12-28).** The two items [1057](1057-the-reviews-of-27-december.md) left under *Not decided*,
both a device whose standing changed with nothing said to anyone.

## A device removed before a recovery that kept it

You remove a device on one of yours; you recover your identity on another that has not heard of the removal. The
recovery lists the keys still yours, the removed device's among them, and as the later word it stands
([0453](0453-identity-review-of-2026-12-07.md), H1): the device is in again, and nothing said so. Refusing the
recovery's word would take honest devices away (a recovery made to undo what a stolen key removed,
[0454](0454-one-place-holds-your-identity.md)); asking at the recovery cannot be done, as the device recovering has
not heard.

So it is said once the removal is heard: the device's row in Settings › You, *Your devices*, reads *removed on another
device before your recovery*, and its **Remove…** removes it again, by your identity's key now (which takes: 1057).
Not said on the device where the recovery itself took the key back knowingly (the dialog's choice,
`recovery-undone.json` beside the identity). *Built* (`revocationsPassed`, `keysOf`'s `passed`, `personInfo`'s
`removedBefore`; `removed-before-recovery.test.ts`).

## A join refused after the welcome

A link for one person, its maker's word given to two devices before either join was heard: both are welcomed, and
the policy then counts the first join in the order and refuses the second. That device was neither in nor removed,
and told nothing.

It now asks whether its own join is among those the policy refused, none of its joins counting (`joinRefusedHere`),
and where so is shown as out, with the reason (*its invite link was for one person, and someone else used it
first*), and **Join again…** as a removed device has
([0883](0883-a-device-in-already-let-in-by-a-link.md)). Never offered to begin a workspace of its own: it was never
in. *Built* (`PeersInfo.joinRefused`; `join-refused.test.ts`).

## Later

- A recovery made knowingly over a removal is said on your other devices too, until the device is removed or you
  recover there: the choice is kept only where it was made. *Done in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).*
