---
status: done
area: people
---
# 0138 · A blocked computer starts afresh

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0433](0433-your-devices-and-a-device-removed-comes-back.md), [0740](0740-lost-identity-tidied.md), [0753](0753-recovery-made-simple.md) and [1002](1002-a-device-listed-once-and-told-it-was-removed.md).
<!-- /made -->

> Follows [0072](0072-ranks-devices-and-changes-not-kept.md) (a computer's key dropped, for good),
> [0111](0111-people-first.md) (**Lost or stolen…** beside each computer) and
> [0121](0121-server-review.md) (the owner says the workspace is judged by policy 13's rules).

**Status: built.** A user's Kuraa used a whole core and 2 GB of memory with two small workspaces
open. Its log said, once a second, *this workspace is judged by the rules of kuraa's policy 13 from
now on*, and Workspace settings said the computer had been removed from its own workspace, with no
one left there to let it back in.

## What happened

The computer held two copies of one workspace: the one it made, and one joined by an invite link
into another folder. Both signed with the computer's one signing key
([0035](0035-identities-and-signing-keys.md)). The second copy's
folder was deleted, and its device stayed listed under its person. Removing that device from the
first copy went to revoke its signing key, which `revokeKey` refused (*That is this computer's
key*), so it dropped the key in the workspace instead (`removeDevice`). That key was the first
copy's own: the computer had blocked itself, for good.

Then 0.13 started, and the owner's device said the workspace is judged by today's rules
(`adoptRules`). It checked that this person is the owner, which they are, but not that the key
signing for them still counts: the record it made was signed by a dropped key, and counted for
nothing (`allowed`). Since it had said so, it told the others (`membersChanged`), which looks at
its topics again (`retopic`), which said so again: a new signed record each time, each one read
back and the whole policy worked out again, for as long as the app ran.

## What changed

- **Nothing signed by a dropped key is made.** `makePolicy` refuses an operation signed by a key
  dropped in the workspace (`BLOCKED_HERE`). `adoptRules` and `unlink` check first and do nothing,
  and `adoptRules` says it adopted the rules only if its record counts, so no caller can loop on
  it again.
- **A device out of its workspace does not start syncing.** `PeerNode.start` stops, as taking the
  record of its removal does, before the DHT, the swarm, the lookups and the dialling: every
  device would turn it away, for as long as it ran.
- **One copy on a computer never removes another.** `removeDevice` refuses a device that signs
  with this computer's key (409, `ANOTHER_COPY_HERE`): another copy here, whose removal would block
  this one too. The status says so (`thisComputer`), and the person's view shows it as *on this
  computer*, without **Block…**. To stop it syncing, it is taken off the list where it is.
- **Block…, not Lost or stolen….** The button beside a computer says what it does. Its question
  says what blocking means: it stops syncing for good, and no invite link brings it back.
  Removing a person is the step that can be undone. *Lost or stolen* named a reason, which
  someone tidying up a leftover copy had no reason to think applied to them, or to take as
  permanent.
- **A blocked copy starts afresh.** A device out of its workspace, whose key is still its
  person's, may start afresh (`mayStartAfresh`, **Start afresh…** under the notice that it was
  removed). Its copy goes on as a workspace of its own, with this person as its owner
  (`Identity.startAfresh`, `Host.startAfresh`, `POST /api/peers/afresh`). Syncing stops, the copy
  is made anew, and syncing starts again. Its files and history are as they were.

## Starting afresh

Starting afresh keeps the workspace's **id**. Private paths are hashed with it, and spaces made
with a nonce have ids made from it (0121), so a new id would leave every permission naming a
path nothing could find. It makes a new **secret**, so the old workspace's devices no longer
find it by its topics. And it makes a new **genesis**, pinned here, naming this person as owner.
Under it, the old policy's permissions and spaces are made again by this person, as founding a
workspace again does (0078: a space made for this person first where it does not hold them).
No one else is in it: whoever was is invited again, as to any workspace. Its old policy, links,
acknowledgements and secrets are let go of. Who signs with which key (signs, vouches, key events)
stays on record.

The old workspace's devices hold this device out (its key dropped there, or its person taken out),
and this one, under its own genesis, has none of their people in it: the two never sync again. This
is also why starting afresh keeps no origin to fetch from, as a fork does (0072): its devices would
turn it away.

Who may: a device out of its workspace, as the person its key is still said to be. A key revoked
by its person (`w.cut`: a computer taken from them) starts nothing. Someone whose computer was
blocked because it was stolen could start the copy afresh on it. That gives them nothing they
did not have: they kept the copy, and could make a new workspace of it by hand.

Not done: starting afresh for a device still in (a fork, `kuraa-host fork`, is that), or bringing
the old workspace's people along. Each would make a second workspace that its people did not ask
for.
