---
status: done
area: people
changes: [0121, 0174, 0504, 0702, 0708, 0711]
---
# 0712 · The break: one set of rules, from a fresh start the owner signs

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0740](0740-lost-identity-tidied.md), [0746](0746-where-the-policy-begins-the-records-say.md), [0747](0747-left-behind-by-the-break-said-and-mended.md), [0750](0750-your-settings-started-late-in-place.md), [0753](0753-recovery-made-simple.md), [0819](0819-a-start-held-whole-by-its-genesis.md), [0898](0898-policy-named-before-a-fresh-start-not-waited-for.md) and [0915](0915-the-genesis-carries-its-state.md).
<!-- /made -->

> Changes [0121](0121-server-review.md), whose `rules` operations made every past version of the rules live in the
> judging code (12 to 22 by now); [0504](0504-the-policy-settled.md), whose base is chosen by the earliest time its
> maker wrote on it; [0174](0174-keys-a-server-holds-change-no-one.md), whose `held` keys are still judged;
> [0702](0702-one-holder-and-devices.md), whose dispute takes every device of a person out; and
> [0708](0708-four-holes-in-the-identity-closed.md) and [0711](0711-only-those-who-may-invite-let-people-in.md), whose
> rules 21 and 22 become the only rules.

**Status: asked for by the owner (2026-12-13), the break of the identity review after 0708: its items 4.1 and 4.2,
with 3.1, 3.3 and the rest of 2.2. Proposed; built in the steps below, each merged on its own.**

## What is there

Every device judges a workspace's whole policy, each operation by the rules in force where it falls: versions 12 to 22
are all live, in about 34 branches across 13 files, with the record kinds, links and keys of older ways kept for them
(`held`, `add`, `remove`, `witness`, unbound links, a second way of telling whose a key is before rules 17). What the
policy starts from (its base, 0504) is the earliest one a device of the owner's or a founder's says it made, by its
own clock. A key no longer its person's is out in six ways (`cut`, `formerly`, `dropped`, `cutoffs`, `takenOut`,
`removedBefore`), with two meanings of a cutoff. An identity in dispute takes every device of its person out of every
workspace until they recover.

## What is decided

The owner chose (2026-12-13) **a fresh start the owner signs**, over judging the old history again by today's rules
(which would have put out anyone let in under looser rules: by a member's device before 0711, by a link with no key of
its own, or a device never confirmed in Settings › You). No one's place changes.

1. **The fresh start (`start`).** The owner's device signs, as one policy operation, the workspace's policy as it
   stands: its owner, groups and roles, permissions, spaces, servers, keys dropped and their cutoffs, links unlinked
   and used, publications, those taken out, and the base its order goes on in (3.1: named by the owner, never chosen by
   a clock). A device checks it once, by the old rules (step 1), and from then on pins it as it pins a genesis: what
   came before is not judged again, and only what comes after is, by one set of rules. Links made before it let no one
   in (their grant names the old genesis); the owner makes new ones.
2. **One set of rules** (4.1): those of 22 (statements only, 0702; revocations by what their revoker saw, 0708; only
   those who may invite let people in, 0711), with no `rules` operation and no version to judge by. What the old ways
   kept goes: `held`, `add`, `remove` and `witness` records, links with no key of their own and those from before 0050,
   the clock's word on the workspace's secret, the identities' `kuraa-id` lines kept for tests, an identity on several
   devices (`only` false), and the server's paths for older keys, sealing and codes.
3. **One record for a key cut off** (4.2): a key out from a point, with the commits that still count as its, for a
   drop, a revocation, a recovery and a person taken out alike; the six sets become one.
4. **A dispute keeps what both sides kept** (3.3, the owner's choice): while an identity is in dispute, every device
   either side's change keeps among its person's still counts; nothing either side vouches for or revokes with the
   identity's key counts until a recovery settles it; admins still block a device in their workspace. No lapse, and no
   admin vouching for anyone.
5. **What is left of `held`** (2.2): judging by it, and the data it reads, go with step 2.

## Steps

1. **The fresh start.** *Built.* The `start` operation (start.ts); a device of the owner's makes it once every device
   of the owner's own has its statement, the maker first (below), and before any invite link it makes, so no link is
   made under a genesis about to be left; every device checks it by the rules as they are now (`whyNotFollow`), then
   pins it, the base's order too (`pinIn`); joins, links and the order go on from it, and its owner's and admins count
   as ever admins; the base it names begins the base's chain (3.1). The old judging stays, to check a start and to judge
   a workspace not yet started. Protocol 23, the oldest synced with too, so no device of before carries on from the old
   genesis.
2. **One set of rules from the start.** *Built:* after a start, every operation is judged by this build's rules (22)
   alone, and a `rules` operation changes nothing; from rules 17 on, `held` and `witness` records already count for
   nothing, so a started workspace reads none of the old ways, and a link with no key of its own lets no one in. The
   code of the old ways (the record kinds, links, versions' branches and paths of (2) and (5), roughly 600 to 800
   lines) still judges a workspace not yet started, and checks its start: it goes with step 5.
3. **One record for a key cut off** (4.2). *Built:* a key out and someone out are one record (cuts.ts, a cut): whose
   their past word is, the commits that still count as theirs, the policy operations that do, and how they came out
   (dropped, revoked or left behind at a recovery, taken out, gone by themselves). The policy's drops and those out of
   the workspace (`dropped`, `cutoffs`, `takenOut`) are its `out`; who is who's keys revoked or left behind (`cut`,
   `formerly`) one map of cuts; `cutKeys` gives a key's for judging commits; and cuts.ts alone says whether a commit, or
   an operation, still counts. A start signs what it signed (no change of protocol). Devices removed by the `remove`
   records from before 0072 (`removedBefore`) are an old way's, read by no rule: they go with step 5.
4. **A dispute keeps what both sides kept** (3.3). *Built:* while an identity is in dispute (kel.ts), a device its log
   vouched for before the fork counts where either side's change keeps it; a vouch or revocation since, by any key of
   the identity's, counts for nothing until a recovery settles it.
5. **The old judging gone**, once the owner's own workspaces have their start: straight after the release carrying 0712,
   not a release later (the owner, 2026-12-13). The module that checks one removed, with the old ways' code (step 2) and
   what step 3 leaves, and a workspace without a start opened only to be begun again by its owner.
   *Built* (in 0.29.1). The owner chose (2026-12-13) that a workspace not
   started by then is **begun again from nothing**: refounding it by carrying its old policy over was turned down, as
   only the old judging could say what that policy was. What went:
   - **The old judging**: versions 12 to 22 and their branches, the `rules` operation (`rulesVersion`, `KNOWN_RULES`,
     `adoptRules`, and each version's constant), the policy judged from a genesis, and a start checked by judging all
     before it. A policy is worked out only from a start, by one set of rules (22).
   - **The old ways' records and links**: `held`, `add`, `remove` and `witness` records (no longer read: refused as any
     unknown kind), the held keys' marks and their judging; links with no key of their own (and the grants of before
     0050 and 0071 with them): a join counts only by a link of its own key, and a device refuses any other link as made
     by an older kuraa; devices removed before 0072 (`kuraa.removed`, `removedBefore`); the second way of telling whose
     a key is (vouches with no box key): a key is a device of its person's only by a statement.
   - **What a start kept only to convert**: a new workspace has its start straight after its genesis, its owner its
     one admin (`firstState`), so nothing converts one any more.

   **A device pinned to a genesis follows a start** without judging what came before, by the simplest rule that lets
   no one in: only where its own copy says the start is the owner's (start.ts, `whyNotFollow`). It goes on from the
   genesis the device is pinned to; its signer is, by the statements on record, the person that genesis names as owner,
   and the start names them owner and an admin; no `owner` operation is before it (only the old rules could say who the
   owner was then); its key was not dropped by its owner, nor by itself; and every key its owner dropped before it is
   out in it. Drops are taken as they say, by their signer's person (a drop only shuts out). Anything else is not
   followed, and the device is let in again by a link made under the start, as anyone new. Its owner's devices, which
   made the starts in the release before, follow too, as do devices that skipped that release.

   **A workspace never started** is judged no more: its policy waits (`Policy.waiting`), its genesis's owner its one
   admin, the keys its owner dropped still out, nothing else counted. Nothing about who is in it can change; no link is
   made under it, and none lets anyone in. Its owner's device, as its genesis names them, is offered **Begin again…**
   (Workspace settings › Devices; `Identity.startAfresh`, by `mayBeginAgain`): its genesis made again and a start after
   it, the owner its one admin, a new secret; its files, their history and who signs with which key stay, and the others
   come back by a link. Anyone else is told it waits for its owner, or founds it again (0688), from nothing too, as its owner would.
   Where a start of it is on record that this device does not follow, it is not begun again apart from it.

   Left as they were: the base's order named by its owner (3.1), what anyone ever made an admin, and links made before a
   start letting no one in. The clock's word on the workspace's secret where the base has no order yet (0517) is still
   read: it is how a workspace with no base orders its secrets, not an old way of judging. The identities' `kuraa-id`
   lines, an identity on several devices (`only` false) and the server's paths for older keys, sealing and codes were in
   person.ts, holder.ts and the server, being reworked apart (0719), and went after it, below. **Protocol** stays 24, the oldest
   synced with too: the protocol already shut out every device from before starts (23), and nothing said between
   devices changed; a device of 24 that still judges by the old rules reads a policy as this one does, from its start.

   **What step 5 left, gone** once 0719 was merged. *Built:*
   - **The identity's line** (`kuraa-id:`, kept for tests alone since 0702): `exportPerson`, `importPerson`,
     `youOfLine`, `readIdentityLine` and the pairing words' kind `identity`. Tests make another device as the app does,
     vouched for by the holder (`keepVouched`); what a holder hands with its vouch is read by `youOf`. Anything typed
     where a recovery key is taken that is not one is still refused, saying why.
   - **An identity on several devices** (`only`): no longer kept, read or said (`PersonInfo`). The holder keeps it
     alone, and never follows a move from its key it did not make, whatever its file says; *Keep it only here*
     (`/api/person/keep-here`, `keepOnlyHere`) gone, `stopMove` making its own move.
   - **The server's paths for older keys**: a device naming no box key, from before statements, is not vouched for
     (signing in, moving an identity in, an act), told to update, as no such vouch makes a device since this break; a
     browser's present key (0174) no longer signed for; server devices' folder no longer moved from `seats/` (0713),
     which every server since 0.29.0 has moved as it started. Kept, as a server updating from 0.29 may still hold
     their data, each moved only as its person comes back: an account's or server device's keys not yet sealed by a
     passkey (0709) or kept unsealed from before 0702's M2, an account's recovery key from before 0702 (dropped as
     read), settings named for seats, server devices of the kinds before 0702 (not taken), and passkeys joined to an
     account's (also how accounts turned off and on again are joined).

## Decided as it was planned

The owner, 2026-12-13:

- **The start does not wait for devices not yet confirmed** in Settings › You. The owner's device makes it once its own
  devices speak the new protocol; a device not confirmed counts for nothing after the start until its person confirms
  it, and is back then. Waiting could stall for good on a lost device no one confirms. (Step 1 makes the start at rules
  16 too, then.)
- **As built, it waits for the owner's own.** Another person's device not confirmed comes back through its person's
  settings, where its statement is made; but a device of the owner's would be shut out of the owner's settings (a
  workspace like any, its owner its only person) before it could take its statement there. So the owner's device makes
  the start once every device of the owner's own is confirmed: in Settings › You, as before 0712 to raise the rules.
- **A workspace whose owner's device does not come back** before step 5 is founded again by an admin, as since 0688:
  their device begins it again from its copy in the owner's place, and gives the others their places back as they come.
