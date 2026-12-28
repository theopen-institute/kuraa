---
status: done
area: people
changes: [0435, 0454, 0504, 0702]
---
# 0708 · Four holes in the identity closed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md), [0753](0753-recovery-made-simple.md), [0761](0761-a-recovery-key-of-fixed-length.md), [0801](0801-the-identity-played-on-several-devices.md), [0806](0806-the-recovery-key-opens-and-finds.md), [0918](0918-an-operation-names-its-person.md), [0942](0942-a-handover-is-final.md), [1052](1052-a-persons-devices-are-the-persons-to-say.md) and [1058](1058-what-only-fraud-asked-for-taken-out.md).
<!-- /made -->

> Changes [0702](0702-one-holder-and-devices.md), whose recovery kept every key the workspaces counted but those
> unticked; [0435](0435-one-add-a-device.md), whose dialog sent the keys to drop; [0504](0504-the-policy-settled.md),
> where a revoked key's operations were cut only after the revocation in the order, and settled stayed settled without
> exception; and [0454](0454-one-place-holds-your-identity.md), whose settings key was sealed to the box key each
> device said of itself.

**Status: asked for by the owner (2026-12-13); built, all four.** Asked to step back from past decisions and judge the
identity model by its code alone, the review found it sound in shape but with four holes where a device lost or
stolen, or the identity's key in the wrong hands, could keep or regain what a recovery or a revocation should take
away. The owner asked for the four to be fixed.

## What was there

1. **A recovery kept by a list of what to drop.** Recovering the identity kept every key the workspaces counted as the
   person's, but those the page sent to drop. Whoever had the identity's key before the recovery could have vouched for
   keys of their own; any the person did not recognise and untick stayed theirs. Signing in again with a recovery key,
   where no page asks, dropped nothing at all.
2. **A revocation reached only forward.** A key revoked, lost or stolen, was cut from where its `revoke-key` fell in
   the order. What the thief signed with it before that point, unseen by the person when they revoked it, counted for
   good once settled. The revocation said the commits its maker had seen (`heads`) and the policy heads (`policyHeads`),
   but only the commit gate used the first, and the policy never the second.
3. **A revocation reached only where you have another device.** A device of yours passes a revocation on into each
   workspace it is in. In a workspace where the lost device was your only one, nobody did: the key stayed good there.
   An admin's device, which could, was refused (`revoke-key` taken only from the person's own keys).
4. **The settings key sealed to what a device said of itself.** Each computer put its box key in your settings store,
   signed with its own signing key, and the settings key was sealed to every such box key whose signing key is yours.
   A device's word about its own box key was enough; a stolen device, or one whose signing key was taken, could name a
   box key of the taker's.

## What is decided

1. **A recovery keeps only what it is told to keep.** The recovery is sent the keys to keep (`keep`), never those to
   drop, and keeps no key not among those it offers. Where nothing is sent (signing in again with a recovery key), it
   keeps those it *suggests*: keys that count now and were vouched for by an identity key known to be the person's,
   either along the recovery key's own log or along the log this device followed. A key vouched for only by an identity
   key known from the workspaces alone (a move made by whoever had it, say) is offered, unticked, and said: the dialog's
   first confirm unticks such devices and names them, for the person to tick those that are theirs and confirm again.
   *Built* (`recoveryChoice.ts`, the dialog, `/api/person/recover`).
2. **A revocation by its own person reaches back.** From rules 21, a `revoke-key` wrapped by one of the revoked key's
   own person's keys cuts every policy operation the revoked key made that is not among the policy heads it names, or
   behind them, wherever the revocation falls in the order, and even once settled. Its maker saw those; everything else
   is the thief's or came too late to matter. This is the one exception to *settled stays settled*: the person's own
   word about their own key, which no one else can say. A revocation wrapped by someone else (an admin, below) keeps
   the order's reach, only forward, so one member cannot cut another's past by naming no heads. The commit gate does the
   same: the revoker's own heads where the person wrapped it, the union of the others' where only others did.
   *Built* (`who.ts`, `identity.ts`).
3. **An admin passes a lost key's revocation on.** From rules 21, a `revoke-key` marked lost is taken from an admin's
   device too, not only the person's, and an admin's device that holds one passes it into each workspace of its own
   where a device signs with that key and the revocation is not yet said. It is relayed whole, signed by the person's
   identity as before; the admin only wraps it. *Built* (`members.ts`, `keyRecords.ts`, `records.ts`).
4. **The settings key sealed only to a box key your identity named.** Each statement your identity makes for a device
   (its `vouch`) names the device's box key. The settings key is sealed only to a box key so named for that signing key,
   as the workspaces have your statements; a box key a device puts in your store is used only where your identity's
   statement for it says the same. A device vouched for before statements (0702) gets the key again once confirmed as
   yours in Settings › You, which gives it one. *Built* (`settingsKeys.ts`, `hub-person.ts`).

**Rules 21 and protocol 21.** 2 and 3 change how a device judges the policy, so a device from before would reach
another policy: the workspace's rules go to 21 as its owner's device adopts them, and protocol 21 meets a device from
before (20) only while a workspace's rules are older. Until then, a revocation reaches only forward, as it did, and an
admin's is not taken.

## Known limits

- **The thief's vouches made with the identity's key itself, unmoved, look like the person's.** A key vouched for by
  the very identity key this device knew as the person's is suggested, whoever used it. Recovery still offers every key
  by name for the person to untick; nothing tells the two apart but the person.
- **An admin's relay reaches only forward.** Where no device of the person's is in a workspace, what the thief did
  there before the revocation fell stays, until a device of theirs joins it and passes the revocation on again.
- **A device whose own key the thief holds** is cut by 2 as far as its person knew; what the thief did with it that
  the person's revoking device had seen (and synced) is taken as the person's.
