# The policy: who is in, and who may do what

A shared workspace has no server in charge of it. Who is in it, with which role, and who may read and
change what is its **policy**, and every device works the policy out for itself, from signed changes it
holds ([0066](../decisions/0066-permissions-without-a-centre.md)). Two devices holding the same changes
always reach the same policy, whatever order the changes reached them in. This page explains how. How the
app shows the policy (People, Permissions, invite links) is in [Working together](Working-together.md);
the rules in full, step by step, are in [docs/policy.md](../policy.md), with the code in
`packages/host/src/peers/policy.ts`.

## What the policy says

- **People and roles.** Whoever made the workspace is its **owner**, its one admin who makes and unmakes
  other admins ([0070](../decisions/0070-an-owner.md)). Admins invite people, take them out, and say who
  may change what. Everyone else in it is a member. There is always exactly one owner, so there is always
  an admin.
- **Groups**, named in rules (`group:editors`), each with its own admins and members.
- **Servers** in the workspace ([0099](../decisions/0099-servers.md)): they read everything, change
  nothing, and are in no group.
- **Who may change a file or folder** (a *rule*), and **who reads one** (a folder's readers, or a
  *space*'s audience: files fewer people read are kept in a history of their own, sent only to their
  readers).
- **Invite links** used, and links that no longer let anyone in.
- **Pages published** from a server, and pages taken down
  ([0268](../decisions/0268-pages-published-from-a-server.md)).

Which **devices** are in follows from it, with no change of its own: a device is in where it signs with
a key that a person in the workspace vouched for, and that key has been neither dropped nor revoked
([0072](../decisions/0072-ranks-devices-and-changes-not-kept.md)).

## Changes to it: operations

Each change is an **operation**. It is signed with its maker's signing key and names the operations
its maker's device held when it was made (its *parents*), so the operations form a history like git's
commits. Its ID is the hash of what it says, its parents and its signer.

| In the app, or `pnpm host` | The operation |
| --- | --- |
| Making a workspace | `genesis`: its first admin, the owner. Every invite link carries it, so a device joins only the workspace it was invited to |
| Someone joining by an invite link | `admit`, by the device that let them in, then their own `join` |
| Revoking an invite link | `unlink` |
| Making someone an admin or a member (`role`); adding to a group (`group`) | `grant` |
| Taking someone out (`remove-person`), or leaving | `revoke`, with the commits the remover had (its *cutoff*) |
| Block… a computer; a key lost or stolen | `drop` of its key, for good |
| Make owner… (`owner`) | `owner` |
| A file's or folder's Permissions… (`rule`) | `rule`, `perm`, `space` |
| Publish, and taking a page down | `publish`, `unpublish` |
| The owner moving the workspace to newer rules | `rules` (below) |

Who may make which, and when, is the table in [docs/policy.md](../policy.md#operations).

## How it travels between devices

Policy operations are **records**, alongside the other records a workspace keeps about itself: people's
identities and their key changes (`key-event`), which signing key is whose (`vouch`, `revoke-key`,
`signs`), keys a server holds for someone (`held`), invite links (`link`, `revoke-link`), the workspace's
secret (`secret`), and how much of the policy a device holds (`ack`). Each device keeps them in
`.git/kuraa/records.json` and passes them on, so a record reaches every device through any other
([records.ts](../../packages/host/src/peers/records.ts)).

1. **A hello says what a device holds.** As two devices connect, each says in its hello a hash of
   all the records it holds. The same records give the same hash, in any order.
2. **Different hashes: asked for.** A device whose hash differs sends a `want`, listing what it holds; the
   other sends the records it lacks, and asks once in turn for any it lacks itself
   ([gossip.ts](../../packages/host/src/peers/gossip.ts)).
3. **Each record judged as it comes.** A record signed through and through by its maker (a policy
   operation, an identity's event, a vouch) is taken from whoever passed it on: no device can forge one.
   An invite link or a secret is taken only from a device already in. From a stranger, only the records
   that show it is in. A device removed is never sent the workspace's new secret, so it cannot find the
   others again. One message carries only so many records, and a device asking again and again is answered
   in batches: no member can make the others do unbounded work.
4. **Taken, then acted on.** Once the members change, the device connects to those now in, tells and lets go
   of those now out, and says its new hash to the rest. A device that learns it is itself out stops
   syncing.

**Commits name the policy they were made under.** A signed commit carries a `Kuraa-Policy` trailer: the
latest operations its maker's device held. A device bringing those commits in first waits until it
holds that much of the policy, asking the device they came from (an `ops` message) for any operation it
lacks, with everything that operation descends from. So no device judges a commit by less than its maker
knew. An operation the sending device says it does not hold is no one's, and is not waited for.

## How a device works it out

From the operations it holds, every device goes through the same steps
([docs/policy.md](../policy.md#working-it-out) has each in full):

1. **Which count at all.** The signature is good, the key is a person's (or a server's own, for its own
   join), and the operation descends from the workspace's genesis. One whose parents are not all here
   waits, and everything after it with it. A key revoked counts only for what it signed before.
2. **One order.** Parents first, then the lowest ID among those ready, so every device has the same order.
3. **Each judged by its own past.** An operation counts if its maker was allowed to make it in the policy
   its own past makes. Whether it was allowed never depends on what a device happened to hold first.
4. **Restrictive wins** ([0078](../decisions/0078-restrictive-wins.md)). Two operations made at the
   same time, neither in the other's past, may not both be able to count: Ada adds Bo to the editors
   while Chen takes Bo out. Then the one that gives less counts, whoever made it: out beats member beats
   admin; a removal beats what the one removed did meanwhile; a drop beats what its key signed; an unlink
   beats a join by its link. No rank, no seniority. Only the owner, or the person themselves, can override
   a change about someone who was ever an admin.
5. **The narrower.** Two rules for one path made at the same time both count, narrowed together: only
   those both name may change it.
6. **Founded on what counts.** An operation whose maker had their say only through one that lost (a grant
   that a removal beat) loses too, and steps 4 to 6 are done again.
7. **A clash is shown.** Every operation that lost is listed, with what it lost to and why, in Workspace
   settings ("Ada added Bo while Chen took Bo out: Bo is out"). Whoever may can **Make it again**: the
   same change, made now, after both, so it counts.

Nothing in these steps reads a clock: devices whose clocks differ would reach different policies. An invite
link's expiry is checked once, by the device letting its holder in, which says so in its `admit`.

## What the policy is used for

- **Commits coming in** ([gate.ts](../../packages/host/src/peers/gate.ts)). Each new commit is judged by who
  signed it, against the rules. A file changed by someone who may not change it keeps this device's
  version in the merge; the change stays in the history, listed as *not kept*. A commit by someone taken
  out, or by a key revoked, counts only if it is among the commits their removal named. A server's commits
  change nothing. Every device holding the same policy judges the same commits alike.
- **Who is sent what.** A space's history goes only to the devices of the people who read it.
- **Live editing.** A document opens read only for whoever may not change it, and a person's own files
  (their comments, say) take changes only from them.
- **Who is connected.** A device out has its links closed as soon as the others hold its removal: nothing
  that takes away ever waits.

## Versions of the rules

The rules change now and then, and each change applies to the whole history, not only from where it was
made: an operation's maker chooses its parents, so a rule applied only "after" a point could be
dodged by naming older ones. Which version a workspace is judged by is its owner's to say, by a `rules`
operation ([0121](../decisions/0121-server-review.md)); where none says, version 12. The current one is 16:
13 chiefly limits who may override changes about admins, 14 makes keys a server holds for someone change nothing
about the workspace ([0174](../decisions/0174-keys-a-server-holds-change-no-one.md)), 16 adds published
pages. A device that does not know the version a workspace is on says it is to be updated. The version of
the rules is not the version of the protocol devices speak to each other, which each says in its hello.

## What always holds

`packages/host/test/policy-properties.test.ts` checks these over histories made at random, honest and with
adversaries (strangers' keys, people taken out who keep going, operations made on an old view of the
policy, a rival genesis), on every device whatever each holds:

- the same operations, in any order, any repeated, give the same policy everywhere;
- there is exactly one owner, and so always an admin;
- nothing counts from a key that is no one's, from someone never let in, or from a key after its drop;
- of someone out, nothing counts that was not in the past of their removal;
- a removal stands against whatever it beats;
- every change that lost is listed as having lost.

## What it does not bound yet, and what will change that

"At the same time" reaches back without limit. An operation naming old parents, from a device offline for
months or backdated on purpose, is at the same time as everything since, so a removal made that way can
still take back a grant settled long ago, and all that grant let its holder do. For one person and a phone
this does not matter; for a large workspace it does.
[0504](../decisions/0504-the-policy-settled.md) decides to settle the policy instead: policy operations put
in one order by an Autobase whose indexers are the workspace's servers (else the owner's devices), each
judged by all before it in that order, and what the indexers have settled never changing again. It is being
built, and is not in a release yet; this page will say how it works once it is.
