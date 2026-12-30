---
status: done
area: people
changes: [0050, 0136, 0433, 0454, 0473, 0670, 0659, 0899, 0903]
replaces: [0517]
---
# 0916 · The removal carries the secret

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0974](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md), [1025](1025-settings-met-again-and-where-each-workspace-is.md), [1029](1029-a-workspaces-new-secret-from-your-list.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), [1041](1041-a-persons-key-and-three-acts.md) and [1056](1056-a-workspaces-secret-that-stays.md).
<!-- /made -->

> Changes [0050](0050-networking-review.md), whose secret is made anew as a record when a device is removed;
> [0136](0136-what-a-review-of-the-whole-application-found.md), whose latest secret of a device not out counts;
> [0433](0433-a-device-removed-may-come-back.md) and [0454](0454-one-place-holds-your-identity.md), whose lost or
> retired device's revocation is followed by a secret made in each workspace; [0473](0473-the-second-identity-review.md)
> M7, whose check that one was made since; [0670](0670-the-removals-gaps.md), whose first device to hear of a leaving
> makes it anew; [0659](0659-a-link-raced.md), whose device that lost a race makes it anew;
> [0899](0899-what-the-policy-audit-of-18-december-found.md), whose R5 this builds; and
> [0903](0903-the-policy-settled-by-the-owners-checkpoints.md), whose checkpoints place the secrets' marks. Replaces
> [0517](0517-the-secret-by-the-order.md), the secret chosen by the order of its marks.

**Status: 0899's R5, asked for by the owner (2026-12-18); built 2026-12-19, in the same protocol bump as 0903 and
0915 (31).**

## What there was

The workspace's secret is what its devices find each other by (the swarm's topics, the keys of the week, the local
network's key, the `belongs` proof in a hello: topics.ts). It began as 32 random bytes in `kuraa.secret`, handed to a
device joining with its welcome, and was made anew whenever someone was taken out, so that a device removed, which knew
it, could no longer find the others: a `secret` record holding the secret in the clear, withheld from removed devices
by gossip, with a `rekey` mark that the order placed (0517), and the secret that counted was the one named by the last
mark that counted. Because the removal and the secret were two steps, the second could fail to count: made by a
device then out (one leaving, 0670), raced by a link for one person (0659), dated ahead by a stolen device's clock
(0473 M7), or never made in a workspace the remover's computer did not have open (0433). So four runs made it anew
again after the fact, at every refresh, each re-reading the policy and every record: `leftHere`, `racedHere`,
`lostHere`'s secret half and `secretAnewFor` (`members.ts`); a hub ran the last in every workspace of yours
(`secretsAnew`). 0899's B4.

## Decided

**The removal carries the secret.** The operation or record that takes someone out carries the new secret, sealed to
each remaining device, in the same signed text: a `revoke` of the workspace's group (a person or a server taken out,
or leaving), a `drop` (a key out), and a `revoke-key` record (a device of one's own retired, lost or stolen, said in
each workspace by a device of its person's or an admin's: 0454, 0708). The secret is 32 random bytes the remover
draws, sealed `xwing-2` (0802) for the purpose `kuraa-workspace-secret` to the X-Wing key each remaining device's
identity named (0755, who.ts's `xwings`; one that named none is sealed nothing, 0871), each lockbox named by the key's
hash as space keys' are (`lockboxFor`), with the secret's hash (`secretHashOf`, as links carry it) beside them: `secret:
{ hash, to: [[for, sealed], …] }`. Nothing is made anew as a second step, and no record ever holds the secret in the
clear.

**Which secret counts is which removal counts.** In the one order (0903's `recordOrder`: the chain's places, then the
tail, which every device reads alike), the last record carrying a secret that counts: an operation the policy counted
(`Policy.counted`), or a key's revocation made by a device in. Where none is on record (a workspace founded or joined
since, never re-keyed), the secret stays what the config holds (founded, or handed with the welcome). A device opens
the lockbox for its X-Wing key and puts the secret in its config (`applySecret`); the one before stays as
`kuraa.secretbefore`, for the keys of the week the others may still be under (nodeTransport.ts). No clock decides
anything.

**A device in that cannot open it is handed it over its link.** A device sealed nothing (its X-Wing key named after
the removal reached the remover, or never) or one whose lockbox has not come proves an older secret in its hello. A
device in that holds the current secret, meeting a device the records show in whose hello does not prove it, sends it
the secret (`secret` message, over the encrypted link, as the welcome does), and again to every device in connected
to it whenever its own secret changes; the other takes it where its hash is the counted removal's. Never to a device
out, or a stranger.

**A device joining takes the secret of the last counted removal.** Its welcome hands it the secret as before (0050);
it is taken where it hashes to the counted removal's among the records the welcome brought, or, where none carries
one, as the link's maker had it (`secretHash`, 0121) from a server, or as given from a person's device.

**What goes.** The `secret` and `rekey` kinds are made no more; `currentSecret` by the marks, `secretAnewSince`,
`secretSince`, `secretMatches` by the clock, `newSecret`, `leftHere`, `racedHere`, `secretAnewFor`, the hub's
`secretsAnew` and the secret half of `lostHere` (which still says the revocation here and closes the links). The
checkpoints place operations and key revocations alone.

**What it gives up, on purpose.** A person leaving (0670) draws the secret their own leave carries, so the device
that made the leave knows it (it keeps the old one in its config, which the others no longer find each other by, but
it drew the new one); their other devices are sealed nothing. A device that lost a race for a link for one person
(0659) was handed the secret by the device that let it in and keeps it until the next removal. Neither can sync
anything (both are out); each could tell, until the next removal, which devices are online and from where. The
owner's design holds that a workspace's members are on the same page, and that nothing here enforces against a
cooperative leaver; a lost or stolen device, which may not be, is taken out by a removal that carries a secret it
never gets.

**A device retired, not lost.** Removing one's own device with *It may be in someone else's hands* unticked (0433,
`secret: false`) retires it: its key's revocation in the asking workspace carries no secret (`Identity.retire`), so it
may come back by signing in again, as before. In the person's other workspaces, which say the revocation as they
next sync their person, it carries the secret by default.

**One protocol bump with 0903 and 0915.** A device of before cannot read a `revoke` or `drop` carrying a secret (its
hash would not match), nor the `secret` message: the floor is 31 already.

`TRANSITION(0916, until 0.36)`: `secret` and `rekey` records from before are read and kept (a checkpoint from before
places marks, and the chain must hold what it places), withheld from a removed device as before, and never counted;
they go with the kinds.

## Steps

1. *Built.* **The operations and records.** `SealedSecret` in policyOps.ts, on `revoke` and `drop` (signed in the operation's
   text) and on `revoke-key` (signed in the record's text); the purpose `kuraa-workspace-secret` opened for the host
   (signerRoles.json, `OpenedFor`). `secret` and `rekey` kinds read, not made (TRANSITION).
2. *Built.* **Making.** `WorkspaceSecret.sealed(outgoing)`: the secret drawn and sealed to every device in but those going out,
   by their X-Wing keys; carried by `Members.removeDevice`, `removePerson`, `removeServer`, `leave`,
   `PolicyMaking.dropKey` and `KeyRecords.revokeKey` (where another device signs with the key, this device does not,
   and the device was not retired). `newSecret` gone; a copy begun again (fork) draws its secret into its config alone
   (`secretAnew`).
3. *Built.* **Which counts.** `currentSecret(order, workspace, policy, devicesIn)` in workspaceSecret.ts; `applySecret` opens and keeps
   it, the one before kept as `kuraa.secretbefore`; `secretMatches` by the hash.
4. *Built.* **Handed over.** The `secret` message (messages.ts, link.ts): sent by hearing.ts to a device in whose hello proves
   an older secret, and by node.ts to every device in connected as its secret changes; taken by inbox.ts where its
   hash is the counted one.
5. *Built.* **The after-the-fact runs gone**: `leftHere`, `racedHere`, `secretAnewFor`, the hub's `secretsAnew` and
   person-scope's; `lostHere` says the revocation (with the secret) and closes links; peers.ts's reactions and the two
   routes that called them.
6. *Built.* **Said anew**: the wiki's Policy, Policy in full, Keys and codes and Working together pages.

## What came after

- A device taking the removal handed the new secret to every device connected that its membership did not yet hold
  out, the removed device among them for a moment: fixed in [0919](0919-the-reactions-in-one-place.md) (`handSecret`
  reads who is out from the records as it hands).

## Not decided

- Whether the leaver's and the raced device's knowledge of the secret (above) is worth a secret made by another device
  after the fact, as 0670 and 0659 had it, or a removal of their key by an admin. None is known to have mattered.
  *Settled by [1056](1056-a-workspaces-secret-that-stays.md): a workspace's secret stays.*
- Whether a retired device's revocation should carry no secret in the person's other workspaces too (it does, by
  default: only the asking workspace knows it was retired). *Settled by [1029](1029-a-workspaces-new-secret-from-your-list.md).*

## Later

- The transition (the `secret` and `rekey` kinds read, the old marks placed) goes at 0.36.
  *Done in [1013](1013-one-log-read-from-the-top.md).*
