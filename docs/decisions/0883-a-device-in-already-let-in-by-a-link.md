---
status: done
area: people
changes: [0078, 0099, 0711, 0729]
---
# 0883 · A device in already, let in by a link

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0890](0890-a-testers-fifth-round-the-quick-ones.md) and [1061](1061-out-without-a-word-said.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-18); built.** Changes [0711](0711-only-those-who-may-invite-let-people-in.md)
and [0099](0099-servers.md), whose welcome of a device in already made no admit;
[0729](0729-a-change-link-keeps-its-word.md), whose links into the changers' group it makes usable by someone in
already; and [0078](0078-restrictive-wins.md), whose clashes are now said only while they matter. The policy's rules are
unchanged: no rules version, no `PROTOCOL` change.

## What happened

The owner's App Testing workspace said, in Health: *You joined can-change by an invite link: it did not count, as no
one in the workspace had let them in by the link*, with **Make it again**, which changed nothing however often it was
pressed. The owner, of it: *"This message is confusing"*, and then *"rather than fix the wording, can we figure out why
it happened and prevent it?"*

Its records say what happened. The owner's Mac made an ordinary invite link, for one person, which since 0729 is a link
into the group of the people who may change the workspace (`can-change`). It was used on the owner's iPhone, which was
in the workspace already. The iPhone's hub, holding the workspace, made a second copy of it and joined by the link from
there, as the same device; the Mac, seeing a device in already show a link, welcomed it as 0099 has it (a server whose
join stopped, tried again), without saying in the policy that it let its holder in (`admit`). Since 0711 a join counts
only after an admit by a device that could have made the link; so the join was refused (`notLetIn`), and stayed so
whatever was made again: **Make it again** put the owner in the group once more, where they already were by an earlier
grant, which counted and changed nothing, and the refused join stayed on record, and in Health.

So any device in a workspace that opens an invite link for it, which every ordinary link is, made a second copy whose
join never counted; and a refused change was said for ever, even once what it would have done held.

## What is decided

1. **A device in already is let in by a link as any device is.** A device in the workspace that joins anew by a link
   (showing it and the key its join is signed with, and knowing no secret yet: not a member showing the link it came in
   by) is welcomed only once a device that may let someone in by the link has said so in the policy: this device, the
   link checked as for a stranger (signed, not expired, revoked or used, its holder shown, a link for one person used up),
   where it may (0711); a device that may not turns it away as it would a stranger, and the joining device waits for one
   that may. A device let in by the link before (0099: a server's join tried again) is welcomed as before. Nothing of
   the device itself is let in: it is in. `Admission.again`, `hearing.ts`. *Built.*
2. **A link for a workspace this device holds, and is in, lets its copy in where it is.** The hub joins in place, as a
   copy going on in a claim does (0688): the copy's syncing stopped, the join made by the link in its folder, its join
   recorded, syncing started again; nothing copied, nothing left, no second copy. A copy out of the workspace joins into
   a new folder as before (0730); a claim of ownership goes on as before, asked first; where syncing is off there, the
   join is refused and says so. `Host.joinInPlace`, `hub-joins.ts`. *Built.*
3. **A refused change is said only while what it would have done does not hold.** A join or a grant whose person is in
   the group now (an admin of it, where it made one), a removal whose person is out, a link unlinked, a key dropped:
   on record still (the policy is unchanged), but not in Health, and nothing to make again. `clashWords`. *Built.*

## Why not the wording alone

The sentence was right about what the rules did, and the rules were right: no device had let the holder in by the link.
What was wrong was that no device could, on that path, and that a refused change was said after it had stopped
mattering. The wording of `notLetIn` keeps "them" where it should say "you"; left as it is, as it is now seldom seen.

## Not decided

- Whether a member showing the link it came in by (`joinedProof`, 0136), to a device that has not heard its join,
  should be let in by it there too, as a stranger is. It is welcomed as before: its join counts by the admit of the
  device that let it in, which gossip brings.
  *Settled by [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md): a join carries the word that let
  its holder in.*
