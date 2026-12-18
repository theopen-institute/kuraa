# The policy: who is in, and who may do what

A shared workspace has no server in charge of it. Who is in it, with which role, and who may read and
change what is its **policy**, and every device works the policy out for itself, from signed changes it
holds ([0066](../decisions/0066-permissions-without-a-centre.md)). The changes go into one order that every
device agrees on, and each change is judged by everything before it in that order; once most of the devices
that settle the order have a part of it, that part is settled and never changes again
([0504](../decisions/0504-the-policy-settled.md)). So every device reaches the same policy, and a change made
late, on a device long offline, can take back nothing that was settled before it. This page explains how. How
the app shows the policy (People, Permissions, invite links) is in [Working together](Working-together.md);
the operations in full are in [Policy in full](Policy-in-full.md), with the code in
`core/host/src/peers/judging.ts` (`evaluateInOrder`) and `core/host/src/peers/who.ts` (`policyInOrder`).

## What the policy says

- **People and roles.** Whoever made the workspace is its **owner**, its one admin who makes and unmakes
  other admins ([0070](../decisions/0070-an-owner.md)). Admins invite people, take them out, and say who
  may change what. Everyone else in it is a member. There is always exactly one owner, so there is always
  an admin.
- **Groups**, named in rules (`group:editors`), each with its own admins and members.
- **Servers** in the workspace ([0099](../decisions/0099-servers.md)): they read everything, change
  nothing, and are in no group. A server someone made one of their devices also signs as that person, with a
  device key of theirs, as their laptop would; its own key still signs as no one
  ([0702](../decisions/0702-one-holder-and-devices.md)).
- **Who may change a file or folder** (a *rule*), and **who reads one** (a folder's readers, or a
  *space*'s audience: files fewer people read are kept in a history of their own, sent only to their
  readers). In a workspace its owner has sealed, whom someone who does not read a space adds to its audience
  reads it only once one of its readers agrees; whom they take out goes at once
  ([0073](../decisions/0073-encrypted-spaces.md), step 2b).
- **Invite links** used, and links that no longer let anyone in.
- **Pages published** from a server, and pages taken down
  ([0268](../decisions/0268-pages-published-from-a-server.md)).

Which **devices** are in follows from it, with no change of its own: a device is in where it signs with
a key that a person in the workspace vouched for, and that key has been neither dropped nor revoked
([0072](../decisions/0072-ranks-devices-and-changes-not-kept.md)). The vouch must be a
*statement*: the identity naming the key as a device of its person's, with that device's box key
([0702](../decisions/0702-one-holder-and-devices.md)), and what it is among their devices where said (a key
name, and the server device it signs in through). The device's `signs` record, its *binding*, says which signing
key it signs with in this workspace, with its name and its log in the base, signed by that key. Each is numbered by
whoever signs it, the statement by the identity and the binding by the device, and of several the higher number
counts (a statement under the identity's latest key first), never the time whoever passed it on wrote on it; one
from before carries none and counts as 0 ([0713](../decisions/0713-a-device-stated-once-and-bound-by-number-server-devices.md),
protocol 24).

## Changes to it: operations

Each change is an **operation**. It is signed with its maker's signing key and names the operations
its maker's device held when it was made (its *parents*), so the operations form a history like git's
commits. Its ID is the hash of what it says, its parents and its signer.

| In the app, or `pnpm host` | The operation |
| --- | --- |
| Making a workspace | `genesis`: its first admin, the owner; and straight after it its `start` (below), which the policy is judged from. Every invite link carries the start, so a device joins only the workspace it was invited to |
| Someone joining by an invite link | `admit`, by the device that let them in, then their own `join` |
| Revoking an invite link | `unlink` |
| Making someone an admin or a member (`role`); adding to a group (`group`) | `grant` |
| Taking someone out (`remove-person`), or leaving | `revoke`, with the commits the remover had (its *cutoff*) |
| Block… a computer; a key lost or stolen | `drop` of its key, for good |
| Make owner… (`owner`) | `owner` |
| Lost their identity key? › Give them the place… on the lost identity's page ([0686](../decisions/0686-a-new-identity-takes-a-lost-ones-place.md), [0752](../decisions/0752-a-new-identity-made-in-place-of-a-lost-one.md)) | `grant`s, `perm`s and `space`s naming the new identity where the old one was, then the old one's `revoke`; and a `continues` record, which only shows it. Spaces the admin may not change are proposed to whoever may, and carried over only as they accept ([0702](../decisions/0702-one-holder-and-devices.md)) |
| Invite back in their place… ([0738](../decisions/0738-a-lost-identity-succeeded.md)) | an ordinary link for one person; its place kept on the admin's device alone, given by the same operations as Give their place… as the join counts |
| Claim ownership… (`POST /api/peers/fork`: a fork, for anyone with a copy, [0753](../decisions/0753-recovery-made-simple.md); before it Found again…, [0689](../decisions/0689-continuity-carried-further.md), [0738](../decisions/0738-a-lost-identity-succeeded.md), [0740](../decisions/0740-lost-identity-tidied.md)) | the claimant's `revoke` of themselves where they are in it, then, in their copy, a new `genesis` and its `start`; a `founded` record in the workspace before, reclaiming the owner's place or contesting it (`contests`), which only says things; a `joined` record from each who joins it, naming it. Both taken only from someone who left by themselves. Places are given back by ordinary `grant`s, as accepted |
| A file's or folder's Permissions… (`rule`) | `rule`, `perm`, `space` |
| Publish, and taking a page down | `publish`, `unpublish` |
| Sealing the workspace, the owner's alone (from the start since [0778](../decisions/0778-every-workspace-sealed-without-asking.md); one made before, by its owner's device as it opens), and a reader agreeing to whom someone who does not read a file added to its readers (`POST /api/audience/agree`) ([0073](../decisions/0073-encrypted-spaces.md)) | `sealed`, once; the agreement a `space` saying its audience again |

Who may make which is the table in [Policy in full](Policy-in-full.md#operations).

## How it travels between devices

**Gossip delivers; the base orders.** Policy operations are **records**, alongside the other records a
workspace keeps about itself: people's identities and their key changes (`key-event`,
[0454](../decisions/0454-one-place-holds-your-identity.md)), which signing key is whose (`vouch`, `revoke-key`,
`signs`), invite links (`link`, `revoke-link`), the workspace's secret (`secret`) and a mark that one was made
(`rekey`), the workspace's base (`base`), and how much of the policy a device holds (`ack`). Records of kinds no
longer made (`held`, `witness`, `add`, `remove`) are no longer read
([0712](../decisions/0712-the-break-one-set-of-rules-from-a-fresh-start.md)). Each
device keeps them in its workspace's git folder (`kuraa/records.json`; the git folder is beside the workspace's
folder since [0700](../decisions/0700-a-workspaces-history-beside-its-folder.md)) and passes them on, so a record
reaches every device through any other ([records.ts](../../core/host/src/peers/records.ts)).

1. **A hello says what a device holds.** As two devices connect, each says in its hello a hash of
   all the records it holds. The same records give the same hash, in any order.
2. **Different hashes: asked for.** A device whose hash differs sends a `want`, listing what it holds; the
   other sends the records it lacks, and asks once in turn for any it lacks itself
   ([gossip.ts](../../core/host/src/peers/gossip.ts)).
3. **Each record judged as it comes.** A record signed through and through by its maker (a policy
   operation, an identity's event, a vouch) is taken from whoever passed it on: no device can forge one.
   An invite link or a secret is taken only from a device already in. From a stranger, only the records
   that show it is in. A device removed is never sent the workspace's new secret, nor the base's key, so it
   cannot find the others again, nor read what they write. One message carries only so many records, and a
   device asking again and again is answered in batches: no member can make the others do unbounded work.
4. **Taken, then acted on.** Once the members change, the device connects to those now in, tells and lets go
   of those now out, and says its new hash to the rest. A device that learns it is itself out first tells the
   others what it holds that they lack, then stops syncing.

**The base puts them in one order.** Each workspace has one **base**, an
[Autobase](https://github.com/holepunchto/autobase) kept in the git folder's `kuraa/base/` beside the records
([policyBase.ts](../../core/host/src/peers/policyBase.ts),
[baseKeeper.ts](../../core/host/src/peers/baseKeeper.ts)). Each device that writes to it appends to a log
of its own, and Autobase puts all the logs in one order, the same on every device. Into it go the policy's
operations and the records that say who is who as the policy reads them (`key-event`, `vouch`,
`revoke-key`, `signs`), and the marks of secrets made (`rekey`). Invite links, acknowledgements and
the secret itself stay in gossip only: every device ever let in holds the base, one removed later too, so the
secret must never go into it. Which secret counts is the one the last mark in the order names
([0517](../decisions/0517-the-secret-by-the-order.md)).

- **Writers** are the devices in the workspace, as the order so far says, each by the log its `signs` record
  names. A device just let in is not a writer until its join is in the order, so what it makes reaches the
  base through a device that writes: every writer appends whatever records of these kinds it holds that the
  base lacks, as it makes or takes them. A record appended twice counts once.
- **Indexers** are the writers that settle the order: the workspace's servers in the order they came, or
  where it has none, the owner's devices in the order they came. Always an odd number: one while there are
  one or two to choose from (the owner's laptop and phone: whichever made the workspace), three from three
  on. Never admins as such, who are many and often away. Who writes and who settles follows from the order
  itself, never from a setting ([policyOrder.ts](../../core/host/src/peers/policyOrder.ts)).
- **Settled** is what most of the indexers have signed. It never changes again: no later change, however old
  its parents, is put before it.
- **Settling is not deciding.** Indexers make no change and judge none: every device still judges each one
  by the rules (0066: no role makes a server an authority). They only fix an order, so that every device
  comes to the same one.
- **The base's key.** A `base` record, made by a device of the owner's, says which base the workspace has and
  the key it is encrypted with, a key of its own for the base's life (the secret is made anew whenever a
  device is removed). It is carried as the secret is, never to a removed device. The base is carried over the
  links devices already have, beside their own messages. Each device works the whole order out itself,
  never taking a settled view from its peers.
- **A workspace from before** moves into a base when its owner's device next opens it: that device makes the
  base and appends the records it holds in the order the policy was judged in before, so what counted
  counts. A new workspace makes its base with its genesis. A device still joining has no base yet.

**Commits name the policy they were made under.** A signed commit carries a `Kuraa-Policy` trailer: the
latest operations its maker's device held. A device bringing those commits in first waits until it
holds that much of the policy, asking the device they came from (an `ops` message) for any operation it
lacks, with everything that operation descends from. So no device judges a commit by less than its maker
knew. An operation the sending device says it does not hold is no one's, and is not waited for.

## How a device works it out

The order a device judges by is the base's, and after it whatever has come here that is not in it yet
(placed parents first, then by ID), so that a change takes effect as it arrives and takes its place once it
is in the order. Going through it, every device does the same:

1. **Which count at all.** The signature is good, the key is a person's as the records before it in the
   order say (or a server's own, for its own join), and the operation descends from the start the device is
   pinned to. An operation that reaches the order before one of its parents waits until right after the last
   of them, the same on every device; one whose parents never come is left out. A key revoked cuts off only
   what comes after that in the order; a dropped key's operations after its drop count for nothing. A key
   revoked by its own person (lost or stolen) is cut wherever its revocation
   falls: whatever the key made that the revoking device (another of the person's, never the revoked key's own) had
   not seen counts for nothing, before the revocation in the order too, settled or not
   ([0708](../decisions/0708-four-holes-in-the-identity-closed.md), [0801](../decisions/0801-the-identity-played-on-several-devices.md)).
2. **Each judged by all before it.** An operation counts if its maker may make it in the policy that
   everything before it in the order makes ([the table](Policy-in-full.md#operations)). Not by its own past, and
   not by what was made at the same time: nothing is "at the same time" in one order. What anyone was ever
   made an admin of (and those its start names) and the spaces made are as far as the order has come, never
   what comes after. A change about someone who was ever an admin (or the owner) counts only from the owner
   or that person themselves.
3. **Two changes made apart are simply ordered.** Ada, an admin, adds Bo to the editors while the owner,
   offline, takes Ada out: the base puts one before the other, the same on every device, by no merit. If the
   removal comes first, Ada is no longer in when her change falls, and it is refused; if Ada's comes first,
   Bo is an editor and Ada is then out. A late removal is an ordinary removal from where it falls: it takes back nothing
   that came before it. Of two rules for one path, the later in the order says.
4. **A refused change is shown.** One not allowed where it falls is on record as a clash (`refused`), with
   why (its maker was no longer an admin, the person it took out was already out, the link was revoked or
   used, …), and listed in Workspace settings' **Health**, for its owner and admins
   ([0876](../decisions/0876-the-invite-and-move-pages-say-less.md)), which says it: "You took
   Bo out: it did not count, as they were already out". Whoever may can **Make it again**: the same change,
   made now, so it falls after both and counts. Not said at all once what it would have done holds (someone
   taken out who is out now, a join or grant whose person is in the group now, a link unlinked, a key dropped):
   on record still, but nothing to say, nor to make again
   ([0883](../decisions/0883-a-device-in-already-let-in-by-a-link.md)).
5. **Taking effect, then taking its place.** A change counts on a device as soon as it arrives there, so
   someone let in can work at once, and a removal closes links at once. Until it is settled, a change made
   elsewhere at the same time may still be put before it, and what it did may then change (a grant refused
   after all). Once settled, nothing ever changes how it was judged.

Nothing in these steps reads a clock: devices whose clocks differ would reach different policies. An invite
link's expiry is checked once, by the device letting its holder in, which says so in its `admit`; so a `join` counts
only where that device's person could have made the link (an admin of its group, the owner for one that makes admins
or one for a server), or it is a server's, by a link for one person
([0711](../decisions/0711-only-those-who-may-invite-let-people-in.md)).

**Counted per person** ([0702](../decisions/0702-one-holder-and-devices.md)). A policy is worked out from at most
20 000 operations. Of people neither the owner nor an admin, at most 10 000 count, and at most 1 000 from any one of
them: past that, theirs are passed over, so a member flooding the policy freezes nothing an admin does, their own
removal included. Links follow their makers too: a join by a link whose maker's key was dropped before it counts for
nothing; someone taken out by another comes back only by a link for them alone or an admin's adding them, not by a
link for anyone (someone who left by themselves, by any); and a group admin's link puts in its group only someone
already in the workspace.

**Where there is no base yet** (a workspace whose owner's device has not opened it since it was updated, or
a device still joining), the device works the policy out the same way, over everything it holds placed as
what has come after the base's order is: parents first, then by ID
([0616](../decisions/0616-one-evaluator-where-there-is-no-base.md); before it, by 0078's rules, where of two
made at the same time the one giving less counted). Once it holds the base's order, it uses that.

## What the policy is used for

- **Commits coming in** ([gate.ts](../../core/host/src/peers/gate.ts)). Each new commit is judged by who
  signed it, against the rules. A file changed by someone who may not change it keeps this device's
  version in the merge; the change stays in the history, listed as *not kept*. A commit by someone taken
  out, or by a key revoked, counts only if it is among the commits their removal named. A server's commits
  change nothing. Every device holding the same policy judges the same commits alike.
- **Who is sent what.** A space's history goes only to the devices of the people who read it.
- **Live editing.** A document opens read only for whoever may not change it, and a person's own files
  (their comments, say) take changes only from them.
- **Who is connected.** A device out has its links closed as soon as the others hold its removal: nothing
  that takes away ever waits.

## One set of rules, from a start

Every workspace is judged from its **start** ([0712](../decisions/0712-the-break-one-set-of-rules-from-a-fresh-start.md)),
by one set of rules: those above, with no version to judge by. A start is a policy operation its owner signs: the
policy as it stands (owner, groups, permissions, spaces, servers, keys dropped and their cutoffs, those taken out,
publications, and the base its order goes on in). A device pins it as it pins a genesis: what came before is not judged
again, and only what comes after is. A new workspace has one straight after its genesis, its owner its one admin.

Workspaces from before had theirs made by their owner's device in the release that brought starts, which judged their
whole history by the rules of its time, versions 12 to 22, once. Those rules are gone since
([0712](../decisions/0712-the-break-one-set-of-rules-from-a-fresh-start.md), step 5), so a device pinned to a genesis
judges nothing before a start, and follows one only where its own copy says, without judging, that it is the owner's:
it goes on from the genesis the device is pinned to, is signed by a key the records say is the person that genesis names
as owner, who keeps the place in it; no `owner` operation could have changed the owner before it; its key was neither
dropped by its owner nor by itself; and every key the owner dropped before it is still out in it. Otherwise the device
is let in again by a link made under the start, as anyone new. Of two starts, every device pins the one of the lower
ID. Invite links made before a start let no one in.

**A workspace never started** (its owner's device never ran that release) waits for its owner: nothing under its
genesis is judged, and nothing about who is in it can change. Its owner's device offers **Claim ownership…** in Workspace
settings › People ([0753](../decisions/0753-recovery-made-simple.md)): the workspace begun again from nothing, its genesis made again and a start after it, its owner its
one admin, and a new secret; its files, their history and who signs with which key stay, and the others come back by a
link. Anyone else is told it waits for its owner, or claims it
([0688](../decisions/0688-a-workspace-founded-again.md)), from nothing too.

The version of the protocol devices speak to each other, which each says in its hello, is another thing.

## What always holds

`core/host/test/policy-properties.test.ts` checks these over histories made at random, honest and with
adversaries (strangers' keys, people taken out who keep going, operations made on an old view of the policy,
parents no one holds, a rival genesis). For the policy in one order, it checks them on every device whatever
each holds, in any order Autobase might settle on (parents first):

- there is exactly one owner, and so always an admin; the owner reads every space;
- nothing counts from a key that is no one's, from someone never let in, or naming a parent no one holds;
- of someone out of the workspace, nothing counts after their removal in the order (but their leaving);
  nothing signed with a dropped key counts after the drop; no join counts after its link was unlinked, nor
  without someone letting its maker in before it;
- a server is in no group, may change no file and reads every space; one taken out is back only by a join
  of its own after;
- every change judged that did not count is on record as refused, and none on record as refused counted;
- **nothing that comes later changes how one before it was judged**: settled stays settled; but for a key's
  revocation by its own person, which takes back what the key made that its revoker had not seen (0708);
- the same order, with any operation repeated, gives the same policy.

The same file checks the order used where there is no base yet (parents first, then by ID): the same
operations, in whatever order they came, give the same policy, and it keeps the rules above as they read in
that order.

## How settling stops, and begins again

Settling needs most of the indexers. While they are away, changes go on taking effect on every device,
unsettled, and settle once they are back.

- **Most of them taken out for good** (the workspace's only server, taken out by the owner, is cut off before
  it can sign its own removal): nothing could ever settle there, so the owner's device **begins settling
  again** at once, by itself.
- **Not moved for an hour** (the indexers only away, or lost without being taken out): Workspace settings
  says so. The owner may **Begin settling again…** (`POST /api/peers/settle-again`, refused to anyone else);
  everyone else is told only that settling has not moved.

Beginning again makes a new base: the owner's device makes it, says so in a `base` record naming the one
before (`previous`), and appends the old order to it whole, settled and not, before anything else. Every other
device follows the owner's word, closes the old base and takes its store away, and writes to the new one; its
indexers are again the servers, else the owner's devices, as the order says. Starting afresh
([0138](../decisions/0138-a-blocked-computer-starts-afresh.md)) begins the policy again in a base of its own
too.

What remains:

- **Unsettled is not yet fixed.** Until the indexers have a change, one made elsewhere at the same time may
  still come before it. With one indexer (a single server, or the owner's laptop where the owner has a
  laptop and a phone), nothing settles while that device is away.
- **Indexers are trusted to settle, not to decide.** They cannot make or alter a change, nor make a device
  judge one otherwise. As 0504 reads Autobase (not tried), they could settle early, stop settling, or never
  take in one device's changes, which then count unsettled; two different orders signed by them are found
  as soon as devices holding them meet, and settling then stops for the owner to begin again. The indexers
  being the owner's devices and the workspace's servers, this is accepted.
- **Until the owner's device has moved a workspace**, it has no base, and nothing bounds how far back "at the
  same time" reaches there: an operation falls right after the ones it names as its parents, among those made
  since by its ID, which its maker chooses (0616). Someone who names old parents may so be judged before what
  was made after; once the base orders it, it falls where it came. A device not yet updated knows nothing of
  the base and works the policy out the old way until it is.
