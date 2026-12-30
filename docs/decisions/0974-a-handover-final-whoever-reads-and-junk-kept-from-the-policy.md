---
status: done
area: people
changes: [0903, 0916, 0942, 0945, 0659]
---
# 0974 · A handover final whoever reads, and junk kept from the policy's records

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0979](0979-a-handover-the-identitys-own-act.md), [1012](1012-the-policy-reviewed-settled-work-judged-once.md), [1013](1013-one-log-read-from-the-top.md) and [1029](1029-a-workspaces-new-secret-from-your-list.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-20) after the security audit of that day; its findings P-1 to P-4 of the
policy's area. The owner chose P-2's rule the same day, for the next release. Built.**

## What the audit found

1. ~~**A junk secret made the one that counts (P-1; medium).** The secret that counts was the last a removal carried
   (0916), and a key's revocation carried one wherever the device passing it on was in. Nothing asked whether the
   revocation counted, whose key it revoked, or whose device passed it on. So any member's device could revoke a key
   of no one's, with its identity's word, carrying a secret of noise: from then on every device joining was refused
   (no welcome could hand that secret), and devices that had not yet opened the last real secret stayed on the one
   before it, which the person taken out knows. A member could do the same by leaving a group (anyone may) with a
   secret on the removal: any group's counted, not only the workspace's.~~ *Built.*
2. ~~**A former owner's chain shown to whoever they invite (P-2; medium).** A handover is final (0942), but only on
   devices that followed it: one that kept no handover read the longer of two branches. A former owner, an admin
   still, could write a longer branch from before their handover (on it their keys write for ever) and invite someone
   by a link that names no handover, which is theirs to leave out: that device then read the whole workspace with them
   as owner, Bo taken out, admins made, spaces changed.~~ *Built.*
3. ~~**Junk checkpoints judged on every device (P-3; medium).** A checkpoint was taken from any device that was
   someone's, and in reading the chain each first checkpoint had the whole policy worked out before its signers were
   looked at. A member writing thousands of them, each naming a made-up claim, made every device (the owner's too)
   work the policy out thousands of times at each read, and settling stopped. Nothing counted them in a share.~~
   *Built.*
4. ~~**Junk links crowding out real ones (P-4; low).** Every device announces the topics of the latest 32 live links of
   all makers together. A link record was taken from any member's device, and dated up to ten minutes ahead: one
   member writing 32 links pushed every admin's out, and someone given a real link while its maker was away found no
   one to let them in.~~ *Built.*

## What is decided

### 1. A handover is final, whoever reads (P-2)

The owner's rule: **between two branches of the chain, one written by the person who gave the workspace away loses
to the one in which their handover is final, whatever their lengths, and whether or not the reading device kept a
handover.** Exactly (`readChain`, `givenAway`):

- **Two branches** are the parts of two chains after the last checkpoint they share.
- **A branch makes a handover final** where a checkpoint of its part places an `owner` operation that counts as the
  policy stands at that checkpoint's end (0942's *final*). **Its giver** is who owned the workspace just before it: the
  owner at the end of the checkpoint before (the first checkpoint: over what it places before the handover); a second
  handover in the same checkpoint, the person the first gave it to.
- **A branch is written by** a person where a checkpoint of its part counts by a key that is, or was, theirs: one they
  had at the fork, or one their identity stated since (a new device of theirs on their own branch keeps it theirs).
- **A branch loses** to another where the other's part makes final a handover its own part does not, and its own part
  is written by that handover's giver; and its own part makes final no handover of someone writing the other's that
  the other lacks. A branch that loses so to any other is not read. Between those left, the order is as before: the
  handover this device kept (0942), then no checkpoint by a revoked key, then the longer, then the least ID.

What it does:

- **The giver's branch from before their handover** loses to the one placing it, however long: their keys write it
  (the first checkpoint after a fork is always the owner's at the fork), and it lacks the handover. On a device that
  followed the handover, as before; on one that never did, now too.
- **An admin the giver makes on their branch** writes no checkpoint (only the owner's keys do), so the branch is still
  theirs and still loses. A new device of the giver's, stated on that branch, is theirs too.
- **Two handovers in turn** (Ada to Bo, then Bo to Dee): Ada's branch from before hers loses (she wrote it; it lacks
  hers), Bo's from before his loses (likewise), and between the two, Ada's loses to Bo's, which holds her handover.
- **Two of the owner's devices placing the same handover apart** (a fork of the owner's own): both branches make it
  final, so neither loses for it; the longer is read, as before.
- **A handover on each branch** (the giver hands it to Bo on one, and to someone else on a branch of their own): each
  branch is written by the giver and makes final a handover of theirs that the other lacks. The records of the two are
  alike: the rule cannot tell which was meant, and says nothing (*Not decided*). A device that followed Bo's (every
  device in when it was placed, and anyone joining by a link Bo or an honest admin makes) stays with it (0942); one
  that keeps no handover reads the longer.
- **A handover by a revoked key is no reason for another branch to lose.** A handover counts for this rule only where
  the key that signed it is cut by no revocation of its own person's (`judge.cut`), and the checkpoint making it final
  is not a revoked key's (every key it counts by so cut). Where it is either, the rule says nothing between those two
  branches, and the order is as before 0974: the handover the device kept, then no checkpoint by a revoked key, then
  the longer, then the least ID. So a stolen device of the owner's, revoked, whose holder writes a branch from before
  the revocation handing the workspace to someone of theirs, takes nothing: a device that keeps no handover reads the
  owner's branch, as before. Only a device that followed the thief's handover (one placed before the revocation came,
  and without it: 0942, 0945) keeps it, and the owner takes the workspace back by claiming it (0753), as 0942 said.
- **The limit this leaves: a giver who revokes the key that handed over.** Those records are the stolen device's with
  the names swapped: one branch hands the workspace over by a device key of the giver's, and on the other the giver's
  identity revokes that key and goes on. No rule over the records can tell the two, and one must win; a lost phone
  taking everything from everyone is the worse failure than a former owner misleading only those they invite
  themselves. So a former owner who revokes the key that made their handover and forks from before it is read as
  owner by a device that kept no handover (a newcomer by their link, a device away since before it), as before 0974.
  A device that followed the handover stays with it (0942). The way to close it is under *Not decided*.
- **Claiming a workspace (0753)** begins under a genesis of its own, pinned: its chain is never compared with the old
  workspace's, and nothing here reaches it.
- **The same on every device:** what each branch places, what counts at each checkpoint and whose each key is are the
  records', so every device holding the same records reads the same branch.
- **A device joining does not depend on the link for it.** Holding both branches, it reads the one left. Holding the
  giver's alone, it reads that until the other comes, and keeps no handover from it (that branch makes none final
  after the fork), so it reads the other once it holds it.
- **Part of protocol 33** ([0959](0959-cutoffs-for-spaces-the-remover-cannot-read.md)): the next release syncs with no
  device of 32 already, so every device of it reads the chain so. Nothing is raised further.

This changes [0945](0945-a-handover-placed-with-its-keys-revocation.md)'s step 3 (*no rule prefers a chain that makes a
handover final*): that rule would have preferred any chain making *a* handover final, which the giver's own chain
meets by placing one of its own. This one asks whose handover it is, and who wrote the other branch. *Built.*

### 2. A secret only from a removal that counts (P-1)

The secret that counts (`currentSecret`) is the last carried by one of: a removal from the workspace (`revoke` of the
workspace's group, not of another) or a `drop`, either counted by the policy; or a key's revocation, passed on by a
device in, that may carry one (`revocationCarries`), as an honest device makes it (keyRecords.ts, `revokeKey`):

- it counts by its identity's log (`revocationsCounting`);
- the key it revokes is, or was, that identity's, and a device of the workspace signed with it;
- it is passed on by another device of that person's, or by an admin's.

A device joining checks its welcome's secret by the same (`secretMatches`), and a device is handed a secret by it.
*Built.*

### 3. Junk checkpoints passed over (P-3)

- **Who could write one.** The people who could own the workspace at all (`possibleOwners`): the genesis's owner, and
  whoever a handover on record names that a key of one of them signed, whether it counted or not. A handover by anyone
  else names no one.
- **Read.** A checkpoint none of whose keys could be theirs is passed over before anything is judged for it
  (`ChainJudge.mayWrite`). The exact check follows as before. A first checkpoint's policy is worked out once for each
  set of records it places (and of claims another identity contests), however many checkpoints say them.
- **Taken.** A checkpoint is taken only from a device of someone who could own the workspace (records.ts, `judge`);
  from anyone else's it waits.
- **Counted.** Checkpoints count in a share of their signing key's (`CHECKPOINTS_MOST`, 100,000: far past what a chain
  places, each placing at least one of the order's records), those of the chain read here kept first, the rest by ID.

A member's 2,000 first checkpoints add no policy worked out; an owner's 500 saying the same places, one. *Built.*

### 4. Each maker's links announced (P-4)

What every device announces is each person's latest 8 live links (spent ones alike) before the cap of 32, those of
people who may make links (an admin of the workspace or of a group) first, then the latest. A link dated ahead of this
device's clock counts as made now. A link record is taken only from a device of someone who may make one; from anyone
else's it waits. *Built.*

## Not decided

- **A handover signed as the identity's own act**, by the identity's key, asked for with the person there, as a key's
  revocation is, and not by a device's key alone. A stolen device could then hand nothing over, and the rule could
  put a handover above a later revocation of the key that made it: the limit above would close, and with it the
  giver's way back by revoking. Not built: it changes how a handover is made, and what devices of protocol 33 read.
  *Settled by [0979](0979-a-handover-the-identitys-own-act.md): built so; a handover by a device's key alone read as
  here until 0.37.*

- **A giver who hands the workspace over on two branches** (to Bo on one, and on a branch of their own to someone
  else, an accomplice or an identity of their own making): the two branches are alike in the records, and no rule over
  them tells which handover was meant. A device that followed Bo's stays with it; one that keeps no handover (a
  newcomer by the giver's link, a device away since before it) reads the longer, which the giver can always make
  theirs. The two handovers are on record, signed by the same key, so the case can be seen. Recommended: where a
  device holds two such branches, read neither past the fork, and have Health say that the workspace was handed over
  twice, by whom and to whom, with the way out (joining again by a link of the owner the person trusts). That is a new
  word in the app, for the owner to decide.
  *Settled by [1057](1057-the-reviews-of-27-december.md): the two are said to the people in it.*

## Later

- **The plain reference proves nothing about the rules yet.** `test/policyPlain.ts` calls the same `evaluateInOrder`
  (judging.ts) as the code it is compared with, so `policy-plain.test.ts` compares only who is who, never the rules
  themselves: a rule wrong in judging.ts is wrong in both. It proves something about the rules only once the plain
  reference judges each operation by itself (the audit's note).
  *Settled by [1013](1013-one-log-read-from-the-top.md): the reader it was compared with is gone.*
- **A member can still make a junk secret by removing a device of their own** with a secret of noise: the revocation
  counts, the key was theirs, and only they hold the device. It costs them the device. The audit's way to close it: a
  device joining also takes a secret matching the last counted removal operation's where the latest carrier is a key's
  revocation. *Settled by [1056](1056-a-workspaces-secret-that-stays.md): no removal makes a secret.*
- **Someone who could own the workspace** (a former owner, an admin still) can still write checkpoints of their own:
  each placing another set of records held is judged once, up to 100,000 a key. And comparing branches costs the
  square of those that each make a handover final: many forks, each handing the workspace to someone, are theirs to
  make. *Settled by [1050](1050-a-change-of-owner-is-a-new-beginning.md): one owner to a log.*
- **Which checkpoints a device keeps past a key's share** depends on the chain it reads, so on the handover it follows:
  two devices following different ones may keep different checkpoints of a key that wrote too many.
  *Settled by [1050](1050-a-change-of-owner-is-a-new-beginning.md): one owner to a log.*
