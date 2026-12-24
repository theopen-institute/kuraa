---
status: in progress
area: people
changes: [0903, 0918, 0942, 0945, 0974, 1012]
---
# 1013 · One log, read from the top

**Status: decided by the owner (2026-12-22); steps 1 to 4 and 6 built, 5 in part; what the reviews of 23 December
found built too, and after them one writer at a time and a simpler order of what is not placed; the owner's review
and the release left (2026-12-24). The rules as built are in the next section; the sections after it are how they
were come to, in the order it happened, and several state rules since replaced.** The owner, after the
review of [1012](1012-the-policy-reviewed-settled-work-judged-once.md): *"I think what I want should be extremely simple:
an ongoing log of membership policy changes. It should be possible for everyone to build them from scratch, producing a
common understanding of the status quo. If we need a single authority to determine sequencing, that's fine. If it's
useful to have snapshots to protect against erratic behavior in the case of future bugs, that's also fine."* And: an
admin's change does not wait for the owner; old policy histories may be begun again, as this is a prototype; nothing
of the reader of before is kept; a full review by the owner before the release.

## The rules as they stand (24 December)

One page of what is built. Where a later section says otherwise, it is the older.

**The log.** Everything who is in the workspace, and what they may do, is worked out from: the policy's operations,
each person's changes of their identity, their claims on their devices' keys, their revocations of those keys. Each
entry is judged once, at its place, by the log before it: it counts if its maker might make it as things stood just
before. Nothing after an entry is asked about it. Undoing is a new entry.

**The chain.** Checkpoints fix the order. Each names the one before it and places what came since, in order (500 at
most). What a checkpoint on the chain read has placed stays placed. Each also says a hash of the state the log makes
up to it; a device that works out another says so (Health, as failing) and follows all the same. Every device reads
the log from its first entry; no state is taken at another's word.

**One writer.** One device writes the checkpoints at a time, a device of the owner's.

- The writer changes by an *appointment*: a checkpoint by another key that says "this key is the chain's n-th
  writer". It counts where n is one more than the chain has had, and the key is a device's of the owner's as the
  policy stands at the end of the checkpoint before it, not revoked, left behind or dropped as the log stands with
  the checkpoint's own places.
- A writer's term ends where a handover that counts is placed, and where its own key is placed as cut (revoked, left
  behind by a recovery, dropped). After that only an appointment goes on.
- A device of the owner's that is not the writer appoints itself in two cases. By itself, where there is no writer
  to wait for (no checkpoint yet; the term ended; the writer's key no longer the owner's) and the chain waits for no
  record. And where its person asks: People offers *Confirm them on this device* once changes have waited an hour,
  counted from the records' own dates.

**Several branches.** Read: the one with the most writers appointed, then the longest, then the least ID. The same
on every device holding the same records. Two with as many writers and the same owner are nothing to say: two of the
owner's devices each became the writer while apart, one is read, what the other placed is placed again. Two with as
many that end with two owners are a *dispute*: Health says so, and the people settle it.

**What is not placed yet** counts at once, in an order every device works out alike. Each entry comes after what it
rests on: an operation after those its maker had seen and the claim on its key; a claim after the change of the
identity that brought in its key; a change of an identity after the one before it; a revocation after the operations
its maker had seen. Of those free to go: identities that begin, claims and operations first; then what cuts a key
(a revocation, a recovery, a move); last a handover. So nothing is taken away from what was made beside a cut, and a
handover beside a cut of its key counts for nothing. Once a cut is placed, nothing its key makes after counts.

**A signing key** is the first identity's that claims it (0939).

**What is refused** is derived from the log, the same on every device, with its place and the entry that made it
so, and shown in Health to the owner and the admins. Its maker, if neither, is not told (not built; under *Later*).

**What the rules do not do.** They keep order among people who trust each other (the owner, 23 December). A former
owner, or whoever holds a device of the owner's since revoked, can with a changed app write a branch that is read; a
recovery does not beat such a branch; someone removed, with a changed app, can add until the writer places the
removal. The answer to each is the workspace claimed again, and what should not have been done undone by hand.

**Of before.** Records and operations of older forms stay read. Chains of before 0.37 are not: each workspace's
chain begins again from how its log stands.

## What was wrong

Until 0.33 everything who is in a workspace was worked out from lay in one order, and each operation was judged by who
was who before it. [0903](0903-the-policy-settled-by-checkpoints.md) had the checkpoints place operations and
revocations alone, who is who read "first"; [0918](0918-an-operation-names-its-person.md) then worked who is who out
once, from all the records, and estimated where each key's word had ended. So what an identity did later changed what
had counted before (0.34.0's loss of a member; a handover undone by its giver's move), and each such case was mended by
a rule of its own (0939, 0942, 0945, 0974, 0979, 1011, 1012).

## Decided

1. **One log.** Everything who is in the workspace, and what they may do, is worked out from has a place in it: the
   policy's operations, each person's changes of their identity, their claims on their devices' keys, their
   revocations of those keys.
2. **Read from the top, once.** An entry counts if its maker might make it as the log stood just before it: the policy
   all before it makes, who was who as the entries before it say. Nothing after an entry is asked about it. So the same
   log, with more after it, judges it the same; and undoing is a new entry. This holds for the order as it is: what a
   checkpoint has placed is in it for good, while what is not placed yet may still be put in another order by a
   revocation or a recovery that comes later (the rules below), and is judged by the order it then has.
3. **The owner's checkpoints fix the order, and say the result.** Each places what came since the one before, and says
   the state after it (who is in, as what, with which keys). Any device works that state out from the log; one that
   reads another says so (it did not follow the checkpoint at first; since the review of 23 December, late, it
   does: the state is a check, not a gate). What no checkpoint places yet counts at once, in an order
   every device works out alike.
4. **Nothing of before is read.** Each workspace's log begins again in 0.37 from how it stands; the reader of before
   (who.ts's `policyInOrder`, policyOrder.ts's `arrange`, the handovers made final, what a device followed, the
   transitions) is deleted.

## The rules where two things were done apart (as first decided, 22 December; replaced, see *The rules as they stand*)

Kept few, and each for a reason that can be said in a line:

- **Placed stays placed, on the chain read.** A checkpoint's order is the order. Where the owner's devices wrote two
  chains apart, the longer is read and what the other placed is placed again after it; a chain written by a key the
  other has cut is never read beside it (the audit of 22 December, 2 and 3).
- **Not placed yet: each entry after what it rests on.** An operation after those its maker had seen and after the
  claim on its key; a claim or a revocation after the change of the identity that brought in the key that signed it; a
  revocation after the operations its maker had seen. Of those free to go: revocations first, then operations by ID,
  then claims, then the identities' changes.
- **A revocation takes effect where its maker stood.** What the key signed that its own person's revocation had not
  seen comes after the revocation, and counts for nothing; where the revocation names an operation not held yet, what
  the key signed waits with it. This is only an order for what is not placed: nothing placed is judged again.
- **A change of an identity comes as late as it can**, so what a device did before its person recovered their identity
  without it stands; it is the revocation, saying what it had seen, that cuts. (First written here as "who someone is
  first", which refused all a lost device had done since the last checkpoint: an admin letting people in while the
  owner is away, then losing their phone.)
- **A handover comes after every recovery of its giver's identity not placed**, and so counts for nothing beside one:
  it is for good, and whoever took the identity's key could have made it. Placed first, it stands (1012).
- **A signing key is the first identity's that claims it** (0939).
- **Of two checkpoints after one, the longer chain, then the least ID** (0903). What a handover adds to this (0974) is
  looked at again in step 3.

Not adopted: an order by rank (the owner's first, then admins'), and removals before all else. Neither is needed for
what is above; each is a rule more.

## Where two things clash, the careful one

The owner (2026-12-22): *"In cases of conflict, we should fall back to the more conservative case. Requiring an action
to be repeated is not a huge deal, especially if the UI can indicate it coherently and clearly. Likewise, we don't need
to automatically undo actions done with stolen keys. They can be undone as new records if it makes things simpler."* So
where a rule would have to choose, the entry is refused, said plainly to whoever made it, and made again; no rule is
kept only to save someone that. (As built, it is said to the owner and the admins, in Health; a member whose own
change was refused is told nowhere: found by the audit of 23 December, under *Later*.)

## What is refused is shown, and where

The owner (2026-12-22): *"If there's a conflict or if some action is undone, it's very important that the UI display
this to owners and admins"*; *"the log should also show where the conflict happened, so it can be interpreted and
understood"*, *"or it should be derivable in a fixed way from the log"*. Derived, not kept: as each entry is judged
once, at its place, every device reading the log has the same list of what was refused, each with its place in the log,
who made it and what it would have done, why it was refused, and the entry before it that made it so (the removal, the
revocation, the link's ending: the last entry that touched the person, key or link the refusal turns on). The owner and
the admins are shown that list, not its maker alone; what undoes something earlier is an entry like any other, shown
with what it undid.

## What it gives up

- **A revocation reaches back no more into what is placed** (0708): what a stolen device did that a checkpoint placed
  before its key's revocation stands until someone undoes it, by a new entry. The app can offer that as the key is
  revoked (what the key did since a date); the log does not do it by itself. What is not placed yet is put in order
  with the revocation first (above), so there it still counts for nothing.
- **Of two identities' claims on one signing key, neither placed, the first by key is the one** (before: the key was
  no one's until the owner's device placed them as they came to it). Only who holds the key can make such a claim, and
  it undoes at most what that key did since the last checkpoint.
- **A handover made final by a chain of before 1013 is read as not placed, once**, as each log begins again: where its
  giver has since recovered their identity, it counts for nothing (the rule above), and the workspace is its giver's
  again until handed over anew. None of the owner's workspaces has both (the review of 22 December, 2).
- **No state said in full** (23 December, evening: built that morning, taken out after two reviews, below). A
  checkpoint says the hash of the state the log makes up to it (`state`, `kuraa-log-state-3`: the judging's state,
  and what each entry said of who is who, with no name, box key or signature), which every device works out from the
  top and compares. Nothing is taken at another device's word, and nothing of the log can be let go: the records of
  before, and the forms of before 0915, stay read.
- **A statement counts from its place in the log on**: what a key signed before its claim counts for nothing (the tail
  has the claim first; a checkpoint that placed them the other way round would be the owner's doing).

## What the log holds, looked at again

The owner: *make sure the record keeps track of everything that is important, that the rules for resolving
contradictions are as simple and clear as possible, and audit the kinds of records, as 1003 turned out to need no rule
of the policy at all (1010).* Read against the code (2026-12-22, two readings of where each kind is made and read; no test run for it). Each row is
the owner's to decide.

**In the log** (who is in, as what, depends on them):

| Kind | Found | Proposed |
| --- | --- | --- |
| `genesis`, `grant`, `revoke`, `owner`, `perm`, `space` | each decides a place, a role or who reads and changes what | keep |
| `key-event`, statement (`vouch`), `revoke-key` | who someone is, and their devices | keep. One form of statement (a box key and a number, always); the forms of before (`held`, `seat`, none of either) go. A revocation's `policyHeads` is its place, nothing more |
| `join` + `admit` + the link's grant | most of what a join is refused for is there only because the one let in, not who lets them in, writes the entry | **one entry by whoever lets them in**, naming the link; one form for a server letting in, with the link's grant and proof. To carry over: the joiner says who they are before they are let in; the link named (a handover by link reads it); the workspace's place with a group's |
| `unlink` and `revoke-link` | said twice; the record lets any member end any link, which `unlink` would not | **`unlink` alone**; a one-person link "used" is said by the entry that used it |
| `rule` | made by one command (`kuraa rule`) alone; the same as a `perm`'s `write` | **gone**; the command writes a `perm` |
| `sealed`, `owner-reads`, `sealed-refs`, `private-sealed` | one rule for all four (the owner, where it changes something); *Seal…* makes two today and may stop between | **one `settings` entry** |
| `drop` | a person's own device (a `revoke-key` does it), another's device by an admin (*Block…*, weak: the person states a new key), a server's key | **gone**: a person revokes their own key; an admin takes the person out and lets them in again; a server is taken out by `revoke`, and may take itself out |
| `publish`, `unpublish` | no one's place depends on them, but they widen who reads, by the file's own rule, and a server that cannot read the workspace must see them | keep: a file in the workspace would need a rule of its own for spaces, and "for good" would be a merge's to keep |
| `cutoff`, and `open` on a removal | which of a removed person's work counts in a space the remover cannot read: commits, not places | keep for now: without them such a space cannot be brought by a new reader (0959) |

**Beside the log** (no rule of judging reads them):

| Kind | Found | Proposed |
| --- | --- | --- |
| `signs` | which key a device signs with; decides which devices sync, no one's place. Its `writer` is read by nothing | keep; `writer` and the forms of before go |
| `xwing` | apart from the statement only so devices of before would not refuse it (0755) | **a field of the statement** (both signers change) |
| `backup-xwing` | the recovery key's, not a device's | keep |
| `link` | how devices find each other by an invite link | keep |
| `secret`, `rekey` | made by nothing | **gone**, with every transition due (23 marked, all due by 0.37) |
| `ack`, `continues`, `goes-on`, `founded` | marks for people and for sync | keep |
| `joined` | who went on in which claim of ownership | **to decide**: the least needed |

**Rules of judging:**

- *Once an admin, only the owner changes their place* (`everAdmins`): from when a maker's choice of parents decided
  which of two won. That is gone, and the rule is applied to a `grant` and not to a `join`. **Gone.**
- *Someone taken out comes back only by a link for them alone:* kept, checked by whoever lets them in.
- *A share of operations for each person* (against a flood): kept.
- *A space's readers agree to who else reads it* (`agreed`, sealed workspaces): kept, as sealing's promise. To decide
  later, by the careful rule: one who does not read a space widens it never, and a reader makes the change (`agreed`,
  what is proposed and declining it would go).
- The rules written four times (`refusal`, `adminOp`, `mayRedo`, `refuseGrant`): one `refuses(op, by)`.

**Found beside this, to mend apart** (by reading, not shown by a test): a one-person link used through a server is
marked used only on that server, so an admin's device may let a second holder of it in, with the workspace's secret and
records, before their join is refused.

## Protocol 34: what it breaks

One raise of the protocol for all of it (`PROTOCOL` and `MIN_PROTOCOL`, [link.ts](../../core/host/src/peers/link.ts)):
a device of before would read another policy from the same records, so it is told a newer Kuraa is out and does not
sync. The next release is 0.37, and no release goes out between. What rides on it, each said in full where it was decided:

- **This record.** The log read once from the top, each entry by what is before it; checkpoints that place the
  identities' changes too, and (step 2) say the state after them; the order of what is not placed; each workspace's
  log begun again (step 4); the kinds made fewer (step 5).
- **[1000](1000-what-the-review-of-21-december-found.md)**, the items marked *built for protocol 34*: a removal that
  says the spaces' commits apart from the workspace's own (A1), and the others so marked there.
- **[1011](1011-three-weaknesses-in-the-policys-reading.md)** and
  **[1012](1012-the-policy-reviewed-settled-work-judged-once.md)**: the mends to how the policy is read, as far as
  this record leaves them standing (a handover standing after its giver's identity moves; a link granted by a revoked
  key).
- **[1010](1010-an-identity-retired-without-a-new-rule.md)** needs no protocol of its own, and is released with it.

## What the review of 22 December found

A second chat read the branch at `f9bf88332` (steps 1 to 4 and the first of 5 built), at the owner's asking: is this a
coherent model of records; what is missing, said twice, or more complicated than it need be; does it fail safely. The
first two and the cost were shown by running them (scripts over `log.test.ts`'s helpers, not kept: each is to be a
test); the rest by reading. Nothing here is decided: each is the owner's, and struck as it is done.

**The log.**

1. **A statement has no place of its own, so what is placed still changes.** A checkpoint places a claim (the identity
   and the signing key), and every statement held for it is read at the claim's place (`log.ts`, `put`). After any
   change of an identity each device states its key again under the identity's new key (`keyRecords.ts`, `vouch`: it
   looks only for a statement by the key now), and the store keeps it beside the first (`saidKey` has the identity's
   key in it). That statement is never placed, and counts from the old place. Shown: Bo, an admin, recovers his
   identity without his phone; the phone's key then lets Di in, refused; all of it placed. A statement of the same key
   under Bo's new identity key then comes: with the same places, `stateAt` gives another state, and Di's admission
   counts. So (a) *more after it changes nothing before* does not hold for what is placed; (b) the state a checkpoint
   says is not the chain's alone, and a device that holds the statement after the owner's wrote the checkpoint reads
   another for good, the owner's own among them; (c) what a device agreed with is kept in memory (`Identity.agreed`),
   so it shows only after a restart; (d) a device holding an operation and not yet the later statement it names
   (`n`) disagrees until it comes, and Health says so as failing. Not traced: whether the app states a key left behind
   again in use. *Proposed:* a statement that could change whose a key is (the first under each of the identity's
   keys) is an entry, placed by a key of its own; in the placed part only placed statements are read.
   *Done (22 December):* a claim is the identity, the signing key and the identity's key that states it
   (`records.ts`, `claimKey`), so a statement under another of the identity's keys has a place of its own and counts
   from there; what a key signs comes after every claim on it not placed. And the number of the statement an
   operation names (0918) is no longer read in the log: a later statement of the same claim replaces the one held, and
   would have made an operation placed before it count where it had not (d). A statement is an entry before the
   operation, or the key is not its maker's yet. Left: a vouch from before 0702 (no box key) replaced in the store by
   a statement of the same three is still read at the vouch's place; no device makes such a vouch since.
2. **A handover is undone as the log begins again.** With nothing placed a handover comes after every recovery of its
   giver's identity and is refused (`log.ts`, the `owner` case; the rule above), and step 4 lets go of the chain that
   made it final and of the handover each device followed. Shown: Ada hands the workspace to Bo, Bo makes Cy an admin,
   Ada later recovers her identity; read with nothing placed, Ada owns it again and Cy is no admin. Ada's device then
   writes the first checkpoint, for good. The replay of the owner's 27 workspaces shows it only if one has that past.
   *Proposed:* the carry keeps which handovers the chain of before made final, read as placed first; or the first
   checkpoint is written only by whoever that chain says owns the workspace.
   *Agreed, and given up (22 December):* of the owner's 23 workspaces on this Mac, two hold a handover and none a
   recovery of an identity, so none reads otherwise as its log begins again; a workspace elsewhere with both is
   handed over again by whoever the log then says owns it. Said under *What it gives up*. The second proposal does not
   work as written: the others judge the first checkpoint's writer by the log with nothing placed too.
3. **A disagreement has no way out.** The owner's device writes nothing while any checkpoint held disagrees
   (`checkpointing.ts`, `writeNow`), and no record is let go of: one such checkpoint ends settling for good. Safe, as
   every device then reads the same order with nothing placed after the last agreed; not graceful, as Health says
   "Update Kuraa on both" for good, which mends nothing where the cause is 1. *Proposed:* the owner's device writes
   beside it, from the last checkpoint it agrees with (the longer chain wins already), after a wait or when asked;
   Health says what differs.
   *Done (22 December):* the owner's device writes from the last checkpoint it agrees with, after its usual wait
   (`checkpointing.ts`, `writeNow`), and a checkpoint the chain has gone on beside is no longer said to disagree
   (`readChain`): Health says it only on a device whose chain ends before one it reads otherwise. What differs is not
   said: the state is a hash (4).
4. **The state is a hash: it tells, and mends nothing.** A device that reads another state learns that it does, not
   what the owner's is; a new device still reads the whole history; the forms of before must still be read (the first
   item under *Not decided*). Said in full, a state would serve all three. It would then hold what `logState` leaves
   out today, each of which later judging reads: whom each link let in and who let them in (`admitted`, `admitters`),
   who was taken out (`takenOut`), links ended for one group (`unlinkedIn`), the spaces a removal left open and their
   readers' cutoffs (`opens`, `spaceCuts`), keys once servers' (`wasServer`).
   *Answered (22 December):* as a hash it lacks nothing by leaving these out. Each is made by the operations that
   counted, in their order, and nothing else: the order is in the checkpoint's ID and which counted is in the state, so
   two devices that agree on both hold the same of each. They matter only to a state said in full, which stays under
   *Not decided*.
5. **Every checkpoint's state is worked out again at each start**, and the owner's device writes one a second or two
   after each change. Measured on the owner's Mac, the first reading after a start: 101 checkpoints (20 people) 0.2 s,
   201 0.5 s, 401 (40 people) 2.5 s: faster than the square of the chain; read again with what was agreed kept,
   0.4 s for the last, which grows too (`judgeFor`, `is`, works who is who out for each checkpoint). A phone is slower.
   *Proposed:* what was agreed kept on disk, once 1 is mended (till then it would hide 1 for good).
   *Done (22 December):* the last checkpoint of the chain agreed with is kept in the device's settings
   (`kuraa.agreed`), and it and those before it are not worked out again at the next start; let go of with the chain.
   What grows with the chain in reading the last (`judgeFor`, `is`) is left.
6. *(Left for the owner's review, step 7: nothing changed.)* **How one chain is chosen of two is as before** (`readChain`: a branch by a key since revoked, a handover taken up,
   given away, by an identity's act or a device's key), where *Decided* 4 says it goes; step 3 kept it for the owner.
   Most of it defends a handover from its giver: one rule in its place is to be looked for before step 6 shows
   anything by it.
7. **Left over:** `PolicyContext.final` is read by the judging and given by nothing (`policyByLog` passes none);
   `TRANSITION(0979, until 0.37)` is read still in `judging.ts` and `checkpoints.ts`, and 0915's forms are past due.
   *Done in part (22 December):* `final` is gone. 0979's transition stays, marked until 0.39: both handovers in the
   owner's workspaces are of the form it reads (a device's key alone), and without it their owner would be the one of
   before. It and 0915's forms go when each log starts afresh (*Not decided*).
8. **The order of what is not placed is the most intricate part** (`logOrder`: five ranks, operations kept back for a
   revocation, the least of two revocations that each name what the other's key did, and what is stuck waiting for
   whichever wait is first in a map). The same on every device; where the next surprise will come from. And *nothing
   after changes what is before* is true of what is placed alone: while the owner is away, a late revocation or
   recovery still puts what the admins did in another order. To say so where the record promises it.
   *Done (22 December):* said in *Decided* 2. The order itself is as it was.

**Beside this record, on the same branch** (each read by an agent; the line each turns on read again by the reviewer;
none run).

9. **[1010](1010-an-identity-retired-without-a-new-rule.md): the identity retired leaves before its successor holds
   the work.** `hub-retire.ts`, `goOn`: it leaves, and then signs out, once a device of the successor's is on record
   (`introduce` puts it there in the act) and any other device holds this one's work, the retiring person's own phone
   too, which the leaving puts out. *Proposed:* leave only once a device of the successor's has said it holds this
   device's tips.
   *Done (22 December), otherwise than proposed:* it leaves once a device of anyone who stays holds its work (the
   successor's, another member's, a server's: `Peers.onlyHere(but)`), not one of its own person's, nor one not in the
   workspace. The successor's alone could wait for ever on a space the successor does not read yet.
10. **1010: Retire run again strands it.** The file's `settled` is made again from the plan, so a workspace left
    already is in neither list, `since()` says it waits for ever, and the sign-out never runs. `retiring.json` says
    again most of what the policy says: worked out at each look, only `to`, `folder` and a folder on its way need
    keeping.
    *Done (22 December):* every workspace listed as the identity is retired is settled unless it is passed on; only
    one that comes after counts as new. The file is as it was: not all it holds is the policy's to say.
11. **1010: nothing says who goes on as whom where the successor has the place already** (`members.ts`, `goOnAs`: no
    `goes-on`, no `continues`), so the name beside theirs never shows.
    *Done (22 December):* the leaving person's device says `continues` there, as the owner's path does.
12. **[1000](1000-what-the-review-of-21-december-found.md) A1: the wait ends in the refusal it was to prevent.** A
    commit waiting for a tip a cutoff names that is not here is cut once the hour is over (`gate.ts`: `under.is`
    still `'waits'`, so `cut`), and a merge then takes the person's work out for everyone; the hour is kept in memory
    (`bringing.ts`, `commitWaitedFor`), so on a device that starts often it never ends instead. *Proposed:* no refusal
    written that rests on a commit not here; or the cutoff names, for each tip, the newest before it another device
    holds.
    *Done (22 December), the first:* the commit waits for as long as the tip is not here (`bringing.ts`: the hour and
    its memory gone), and nothing is refused by it. The cost: work resting on a tip that never comes (a branch its
    remover let go of) waits for good, with what is built on it from that device. A space's cutoff waited for
    (0959, `waitForCutoff`) ended after an hour kept in memory, the same shape: *done (23 December)*, waited for with no limit too, as every
    device that holds the space says its cutoff as it takes the removal in.
13. **1000 A1: a removal made on a copy still arriving cuts all the person did** (`members.ts` asks `cutoffFor` with no
    `holdsWorkspace()`, as `self.ts` has for a revocation).
    *Done (22 December):* `cutoffFor` (`node.ts`) refuses while this copy is still arriving ("Try again once it is
    here"), for every removal that asks it.
14. **1000 A1: one thing said three ways**: the remover's tips (`cutoff`, `inSpaces`), the spaces left open with their
    readers' `cutoff`s, and the genesis's one list (`founding.ts`). One way would do, every space the person read left
    open and the remover's device saying its cutoff as a reader; it names the tips by space, which the owner declined
    on 22 December.
    *Left:* as the owner declined it.

## What the audit of 22 December found

A third chat read the branch at `7f6233c80`, at the owner's asking: is it overly complicated, is it insecure, what
could be better. Read: this record, `log.ts`, `checkpoints.ts`, `checkpointing.ts`, `policyOrder.ts`, `who.ts`,
`judging.ts`, and how `records.ts` takes a record. Not read: the gate, the sealed spaces, 1010's retiring, 1000's
cutoffs. The first two were shown by running them (a scratch test over `policy-holes.test.ts`'s helpers, not kept in
the repository: each is to be a test); the rest by reading. Nothing here is decided or mended: each is the owner's,
and struck as it is done.

**Holes.**

1. **An admin keeps the owner's changes from ever settling** *(shown)*. A revocation's proof is its `personKey`'s
   signature over the key revoked alone (`records.ts`, `revokeKeyMessage(subject)`): not the person it names, nor
   `policyHeads`. `readRecord` asks no more, and `judge` takes a revocation from any admin's device (`managers`). So an
   admin's device makes one that names the owner as `person` and the owner's signing key as `subject`, signed by the
   admin's own identity's key, with a `policyHeads` no one holds. It counts for nothing in `whoOf`
   (`revocationsCounting`), but `logOrder` keeps operations back for it all the same (`cutting`: only
   `claimant.get(r.subject) === r.person` is asked, not whether the revocation counts, nor whose device passed it
   on): as it waits for good on the operation not held, all the owner's key signs from then on is kept back for
   good, last in the tail and never placed. Shown: Ada makes Bo an admin, all placed; Bo's device makes that
   revocation; Ada takes Bo out, and the removal is never placed (`settles` 0, waiting for the made-up operation);
   Bo, not naming the removal, lets Cy in, and that is placed and counts, for good. So an admin taken out stays one
   in effect for as long as they like, and the owner's device is silent until it signs with another key.
   *Proposed:* operations are kept back only for a revocation that counts by its identity's log as the log stands
   (`revocationCounts`) and was passed on by a device of the key's own person (`ownWrapped`), as `who.ts` asks for a
   cutoff already; and the identity's signature covers the person and what it says it had seen, so no one wraps
   another's word.
   *Done (23 December), the first half:* operations are kept back only for a revocation that counts and was passed on
   by a device of the key's own person (`log.ts`, `itsPersonsWord`); the case shown is a test (`policy-holes.test.ts`).
   Not done: what the identity's signature covers, which changes the form of every revocation.
2. **A lost device of the owner's writes a longer chain from before, and it is read** *(shown)*. Of two branches the
   one with a checkpoint by a key since cut loses (`readChain`, `compare`, `revoked`), asked of the part of each after
   where they part, by all the records held (`judge.cut`). Where the owner had one device, the honest chain's own
   past was written by the key now cut, so from an early checkpoint on both branches are a cut key's, and the longer
   wins. Shown: Ada's laptop writes four checkpoints and is lost; her new device revokes its key and places the
   revocation (five); the laptop's key, from the first checkpoint, places six operations of its own, lets Mal in and
   hands the workspace to Mal, a checkpoint each: every reader takes that chain (nine), Mal owns the workspace, and
   the handover is final. The handover is one by a device's key alone, read still (`TRANSITION(0979, until 0.39)`);
   without it the lost key cannot hand over, but still writes over what the owner's device places for as long as it
   likes, each time from before its revocation.
   *Done (23 December; the owner: yes to both):* a handover by a device's key alone counts for nothing (`judging.ts`),
   and 0979's transition is gone; and of two branches, the one with a checkpoint written by keys the *other* branch
   has cut by its end loses, however long (`checkpoints.ts`, `compare`; `ChainJudge.cutAt`), where before it was asked
   of all the records held and so of both. The lost key's branch never places its own revocation, so it loses to the
   one that does on every device that holds both. Left: until the owner's new device has placed the revocation, the
   lost key's longer branch is read, and what it placed by then stands until undone by a new entry (*What it gives
   up*); it cannot hand the workspace on.
3. **What is placed is not placed for good** *(read)*. A device keeps only the handover it followed (`Identity`,
   `followed`); what it agreed with (`kuraa.agreed`) spares it work and holds it to nothing. So a longer branch from
   before takes the place of what it read: in 2; where two devices of the owner's write at once (the wait of a second
   or two at random makes it seldom, not never), and the loser's places go back to the tail, to be placed again in
   what order the tail then has; and where the owner's device writes beside a checkpoint it reads otherwise (the
   review's 3). *Decided* 2 and the first rule ("placed stays placed") say more than this.
   *Answered (23 December), and kept so:* the audit's proposal, a device never leaving a checkpoint it followed, was
   first recommended and then not built: two of the owner's devices that each wrote while apart would stay apart for
   good, with no entry that brings them together, where today the shorter's places go back to the tail and are
   placed again. What made leaving a chain dangerous is 2, mended there. The first rule now says what holds: placed
   stays placed on the chain a device reads, and a device leaves that chain only for a longer one of the owner's
   whose writers its own has not cut.
4. **The state as a hash makes a mend to the judging a break** *(read)*. A later release that judges any entry of
   before otherwise (a bug mended) works out another state for the checkpoints that placed it. A device that kept
   `kuraa.agreed` does not ask again and goes on; a new device, or one whose settings are gone, asks of each from the
   first, never agrees, and follows no chain from there on, with the others holding it for good. The owner asked for
   snapshots "to protect against erratic behavior in the case of future bugs"; this does the other thing. It speaks
   for the item under *Not decided*, a state said in full.

**More complicated than the model.** About 5,200 lines read the policy (`log.ts`, `checkpoints.ts`,
`checkpointing.ts`, `policyOrder.ts`, `who.ts`, `judging.ts`, `policy.ts`, `policyOps.ts`, `kel.ts`, `records.ts` and
what they lean on), 29 transitions marked, 19 kinds of operation. The rules above are few; three parts carry the
weight:

5. **Read once from the top is not how it runs.** `policyByLog` works who is who out again from a slice of the log at
   each change (`thenAt`: `identitiesOf` and `whoOf`, made for all the records at once), and a checkpoint's state is
   the whole log read again (`stateAt`), once for each checkpoint (the review's 5: 2.5 s for 401). That nothing after
   changes what is before is so a property tested for, not how the reader is built.
6. **The order of what is not placed** (the review's 8): 1 is in it.
7. **Which of two chains is read** (the review's 6): some 200 lines (`compare`, `takenUp`, `givenAway`, 0979's
   transition, the handover followed), and 2 passes through them.

**Proposed**, each the owner's:

- 1 mended now: a few lines, and a test.
- *(Not built: see 3 above.)* **A device does not leave a checkpoint it has followed.** It keeps the last (as `kuraa.agreed` does, now holding
  it); a new device takes the chain's end from the link it joins by, as it takes the handover; two checkpoints of
  the owner's after one are said as a conflict (Health, and to the owner and admins), not chosen between. It mends
  2 and 3 and lets most of 7 go. Its cost: devices that followed two branches stay apart until someone acts.
- *(Begun 23 December: the judging is one step, `judging.ts`'s `judgingFrom`, `judgeNext`, `policyNow`, with all the
  next entry is judged by in one state; the owner's workspaces read as before it. Who is who is still worked out from
  the log's slices, `log.ts`.)* **The reader as one step**, from a state and an entry to a state, who is who with the policy: 5 by how it is
  built, and a checkpoint asked of for what it places alone.
- *(Built 23 December, the owner having said yes. A checkpoint may carry `full`, the whole state the judging holds
  at its last place (`judging.ts`'s `stateSaid`: who is in and as what, what each may do, the links, the keys and
  people out, what each entry rested on, the operations counted), in its ID with the rest. The owner's device says
  it in a workspace's first checkpoint and after every 200 entries placed (`FULL_EVERY`). A device reads the log from
  the last such checkpoint of its chain that it agrees with (`evaluateFrom`), not from the genesis: a checkpoint
  after it is asked of for what was placed since alone. `state`, the hash, is now of that state in full, with whose
  each key is and which are out (`kuraa-log-state-2`), so two devices that agree on a checkpoint hold the same of
  all the next entry is judged by. One that says a state in full this device works out otherwise is not followed,
  as before; one this device agreed with before (`kuraa.agreed`) is taken at its word and not worked out again, so
  a release that mends the judging of an old entry leaves the devices there on their chain. An invite link names
  the last such checkpoint its maker read (`from`, signed with the rest), and the device joining by it takes that
  one at its word: it reads the same as its inviter from there on. What it costs is under* What it gives up.*)*
  **The state said in full, now and then**, as the genesis says one (0915), a new device beginning from the last:
  4, the cost of reading, the forms of before, and 0979's transition. Its cost: a new device takes the owner's
  device's word for it; those there already still work it out and say where they read otherwise.
- **No handover by a device's key alone from 0.37**: the two workspaces that hold one handed over again by their
  owner's identity's act. *Done (23 December).* The replay of the owner's workspaces against 0.36.3
  shows no owner changed by it: in the two that hold such a handover, the genesis each is pinned to names its owner
  already, and the handover is history from before it. Nothing to hand over again.

## What the review of 23 December found

Asked for by the owner once the state said in full was built: one more reading of the code for what is more
complicated than it need be, by two readers apart from whoever built it (one on the log's order and the chain, one on
the judging and who is who), each finding checked against the code before anything was changed.

**A fault, mended.** Asking the policy whether a change naming a key would be refused now (a computer removed: what
Health asks of each refused change, to offer it again) threw, as who was who was kept only for the log's own entries.
It is now asked as at the log's end, with a test.

**Removed, nothing read otherwise:**

- The judging's context asked one question three ways (`cutKey`, `ended`, `whose` beside `personOf`); it asks whose a
  key was at an entry, whether its word had ended, and whether a key is an identity's, once each.
- `keyUntilRecovered`, `statementsOn`'s list of statements, `Policy.usedLinks`, the join kept with each link used, a
  checkpoint step's depth, `placeKey`, `PLACED_KINDS`: read by nothing, or by tests alone.
- `admitted`, which was the keys of `admitters`: one field of the state fewer.
- The two loops that judge an order (from a genesis, from a state) are one, with one limit on how many operations a
  policy holds, counted across a state.
- The log's tail is no longer made where only what is placed is asked for (each checkpoint's state).
- The state's hash is of the state in full, the workspace and its genesis, and nothing beside (it held who is who a
  second time, worked out from what the state already says).
- Comments that told of code since gone.

**Left, each the owner's** (they change what is read, or the form protocol 34 fixes):

1. **The handover followed, and `givenAway`**, do nearly one job: a giver's longer chain from before a handover loses
   by either. The first (`kuraa.handover`, the link's `handover`, `lacksHandover`, some 100 lines) alone decides a
   workspace handed to two people on two branches, each device keeping the one it followed; the second (45 lines)
   alone decides a device new to the workspace holding both branches. One could go.
2. **Operations kept back for a revocation in the tail** (`logOrder`, some 45 lines, and where the audit's first hole
   was): by the owner's rule on conflicts it could go, a revoked key's unplaced changes then counting until undone.
3. **`takenUp`** (14 lines): decides only a former owner placing the same handover again at the end of a longer chain.
4. **The `UNSEEING` rank**, for revocations of before that name no operations seen: no device makes one now.
5. **`applied` and `counted`** differ only for the workspace sealed twice; were that refused as done already, one of
   the two would go from the state, with some eight guards.
6. **"The first claim on a key stands"** is written three times (`logOrder`, `standing`, the chain's judge).
7. **`parentsFirst`** moves an operation a checkpoint placed before its parent; the judging would pass it over.
8. **The statement's number in an operation** (0918) is written and read by nothing in the judging.
9. **Refusal reasons that say one thing** (`alreadyOut` and `alreadyDone`; `other` for a dozen causes).
10. Exports only tests use: `policyOf`, `movingOrder` and `stateSaid` moved beside the tests since
    (`test/policyOrderOf.ts`); `NO_STATE` and the judge given to `recordOrder` left.

Since, also removed: a clash's `won` and `why`, which said `null` and `refused` of every one (from the route's answer
too; the page read neither).

## What the audit of 23 December found

The second audit, asked for by the owner of a chat apart from the one building, once the state said in full and the
review above were in (at `d7d42f439`): the new chain rule, the state said in full and what a joining or returning
device takes at its word, the judging as one step. One case run as a test that prints (not kept in the repository);
the rest read. The judging itself was not read again line by line: its property tests (taken up from a state reads
the same as from the top) were relied on. Not looked at, as before: the gate, sealed spaces, 1010's retiring, 1000's
cutoffs, and `clashes.ts`.

**Mended, as the first audit asked** (by reading and by the tests added; not run again here): the made-up revocation
(its 1: only a revocation that is its person's word keeps operations back, `itsPersonsWord`); the lost device key
alone (its 2: it hands nothing over, and its branch loses to the one that places its revocation, `cutAt`). The window
until the revocation is placed stays, as said under *What it gives up*.

**One case, run: the identity's key of before takes the workspace after the recovery, with a shorter chain.** Ada has
a laptop, which holds her identity's key and wrote the first checkpoint, and a phone. The laptop is lost; Ada recovers
on the phone (`rotate`, keeping the phone's key), and the phone places everything: 5 checkpoints, owner Ada, nothing
left in the tail. Whoever holds the laptop then forks from the first checkpoint: a revocation of the phone's key
signed by the identity's key of before, someone let in, the workspace handed to them by the identity's act. Every
reader takes that branch, owner changed, no disagreement said: with 10 checkpoints, and with 4, shorter than Ada's 5.
By reading, why: each branch counts the other's writers as cut (`cutAt`), so that rule decides nothing, and
`givenAway` then makes Ada's branch lose whatever the lengths, as it was written by the giver.

How it stands beside the owner's decision of 23 December (under *Not decided*: a handover made on a stolen device,
from before its key's revocation, left as it is): that text speaks of a branch from before the *device* key's
revocation. Here the identity itself was recovered and the recovery placed before the fork was made, and the fork
need not be longer, so recovering closes nothing: the key of before can do this at any later time, and the way out
stays the workspace claimed again. Whether the decision was meant to reach this is the owner's to say. If not, the
mend has the shape of the rule just built: a branch whose handover was made by an identity's key that the other
branch has since replaced (a `rotate` placed there) loses to it. Its cost is the one said there already: a giver who
recovers their identity after handing over could then take the handover back, until the receiver's device has written
on after it.

**Read, and found to hold:**

- **The state said in full.** Devices there already still work it out, and pass over one they read otherwise. A
  checkpoint's ID covers what it says in full (`checkpointId`), so the text cannot be changed under it. A device
  joining takes the checkpoint its link names (`from`) at its maker's word: an admin who lies there misleads only
  whom they invite, who would have had the admin's word for the workspace anyway.
- **A mend to the judging in a later release** leaves devices on the chain they agreed with (`kuraa.agreed`), and new
  ones begin from the link's state. A device that loses its settings and does not join again by a link works the
  chain out from the genesis (the first checkpoint always is), and may then read otherwise than the rest; joining
  again by a link mends it.

**Not finished, nothing wrong by it:**

- The one step covers the judging alone. Who is who is still worked out from slices of the log (`thenAt` in
  `policyByLog`), and whose device wrote each checkpoint from the top (`whoAt` in `judgeFor`), so the cost of reading
  still grows with the chain, and a state said in full is two things side by side (the judging's state, and who is
  who as records with no signature, `factRecords`).
- A revocation's proof still covers the key alone, not whose it is nor what its maker had seen (the first audit's 1,
  the part answered *Not built*).
- `judgingAt` takes a state's text with no check of its shape beyond `readFull`; it is the owner's device's word
  either way, and a device there already compares what it works out.
- In `logOrder`, what an entry waits for is named by the map's order (`waits`): shown only, never read by the judging.

**Simpler, still:** the ten items the review of 23 December left are agreed with; its 1 to 3 (the handover followed
and `givenAway`, operations kept back for a revocation in the tail, `takenUp`) take the most away, and its 1 is the
rule the case above turns on, so the two are best decided together. Beside them: who is who made part of the one
step, so a state said in full is one thing.

## What the owner decided of both, and what was built (23 December, later)

The owner, shown the audit's case and the review's ten items: *"yes, mend it, and do all of your other
recommendations. Logs can start afresh if that will be cleaner."* Built, each with the real workspaces read again
(`dev/scripts/policy-replay.ts`) and the tests of what it changes restated:

- **An owner who recovers their identity has the workspace** (the audit's case, mended; `checkpoints.ts`,
  `recoveredSince`). Of two branches, nothing one says of a person's keys (a revocation that makes the other's
  writer a cut key's) or by their identity (a handover the other's writer gave) counts against the branch where that
  identity has been recovered since: more rotations of it placed, each made by the recovery key alone, which no
  device holds. One rule, asked in the two places a branch loses by another's word (`compare`, `givenAway`). The
  audit's case is a test, the fork longer and shorter (`policy-holes.test.ts`). **Its cost**, as the audit said: a
  giver who recovers their identity after handing over, and writes a branch from before, has the workspace back; the
  records cannot tell that from the lost device. And nothing bounds it now, as the next item took away what did.
- **No device keeps a handover it followed** (the review's 1). `kuraa.handover`, the invite link's `handover`,
  `lacksHandover` and its line in Health and Devices, the chains filtered by it: gone. It was the one place a
  device's own past decided which chain it read, so two devices holding the same records could part for good (one
  that followed a lost device's handover before the honest branch came would never have left it). Kept: `givenAway`,
  which every device works out alike. What it alone decided is given up: a workspace handed to two people on two
  branches is read by the rest of the order (the longer), on every device.
- **A handover placed again at a longer chain's end** (`takenUp`, the review's 3): gone. A former owner's longer
  chain from before their handover, with the same handover at its end, is read: the workspace is the new owner's on
  it too, whom the former owner let in there is in until the new owner takes them out, and the new owner's device
  writes on from it.
- **A revocation holds nothing back** (the review's 2): the operations kept behind a revocation in the tail, and
  `itsPersonsWord` with them, gone from `logOrder` (43 lines). A revocation goes first of what is free, after what
  its maker had seen; what its key made beside it counts or not by where the two fall, and is undone by a new entry.
  **One thing kept, found on the way:** a handover is the one entry nothing undoes, so it comes after every
  revocation, not placed, of the key that made it (one line, beside the same rule for a recovery). Where that
  revocation names a change not held, it has no place yet and holds nothing back: the handover is placed
  (`policy-holes.test.ts` says so).
- **The rank of a revocation that says nothing of what it had seen** (the review's 4): gone; it goes as any
  revocation. No real workspace reads otherwise.
- **The workspace sealed twice** (the review's 5) is refused as done already, and the judging's state keeps one list
  of the operations that counted (`applied`; `counted` is that list as a set). Four real workspaces hold such a
  second sealing: it no longer counts, changes nothing, and is said nowhere, as the workspace is sealed (`holdsNow`).
  The guards in `effect` are left: no test and no real workspace reaches one, which is not a proof none can.

**Not done, with why:**

- *"The first claim on a key stands", written three times* (6): the three answer different questions (the tail's
  order, who is who over a whole list, whose a key was for one person), and making them one is a change to who is
  who with no line fewer in the judging. Left for the day who is who joins the one step.
- *The statement's number in an operation* (8): it is under each operation's signature, so the operations there are
  could not be checked without it. It goes when the forms of before go.
- *Refusal reasons that say one thing* (9): `alreadyOut` and `alreadyDone` have words of their own in Health; `other`
  is a matter of what is said to people, not of the reading.
- *`parentsFirst`* (7) and the exports only tests use (10): as they were.

**Whether logs start afresh: not built, and asked of the owner again**, as looked at closely it is not cleaner in
0.37 by any way that keeps the workspaces there are:

1. *As the checkpoints already allow.* A state said in full stands for all before it, so "afresh" could be reading
   from the last one agreed with and nothing before. But the chain is chosen among branches from the first
   checkpoint on, by what the records before say; to read nothing before a state, a device must hold to the
   checkpoint it agreed with, which is the device's own past deciding its reading again (what was just taken out
   with the handover followed, and under *Not decided* since the first audit).
2. *A new first entry by the owner* (as 0915's fresh start, which 20 of the 23 real workspaces still begin with): the
   owner's device states the workspace as it stands, every device moves its pin to it by a rule, and what was before
   is let go. Clean in what it leaves, but 0.37 must still read every form of before to work that state out and to
   check the entry, so the forms go only two releases later, and meanwhile there is one more mechanism, at the root
   of trust. To be safe it should be the owner's identity's own act, like a handover (one place holds that key, so
   two devices cannot each write one): asked of the owner, with them there, for each workspace.
3. *No carrying at all*: 0.37 reads only the new forms, and each workspace there is is claimed again by its owner
   (Claim ownership…) on 0.36 or begun anew, everyone invited again by a link. The only way that makes the code
   simpler now: the forms of before, `start`, the two carries and the rest of step 5's old kinds go at once. Its
   price is the owner's and everyone's hands on each of the workspaces there are, their servers too.

The rest of step 5 (the join as one entry, one `settings` entry, `drop` gone, `xwing` in the statement) is far
smaller to build after 3 than beside the forms of before, so it waits on the answer.

**The owner's answer (23 December):** *"We don't need to clear out the past record log. I only offered that if it
simplifies things."* So no log starts afresh: the workspaces there are keep their logs, and the forms of before stay
read. The rest of step 5 is then left too: beside the forms of before, each of its new entries is one more form to
read, not one fewer. It is taken up again only if the forms of before are ever let go.

## What two more reviews found, and what was built of them (23 December, evening)

Two other chats each reviewed the branch as it stood after the section above, on their own, with tests and scripts
of their own. They agreed on most of it. The owner was shown one list of six and said yes to all. What was built of
each, and where it is not what the list said:

1. **The part of the log not placed yet settles.** *Built, but not as listed.* The list said: who-is-who entries
   first, then changes, the rule this record began with. Tried against the real workspaces before building, it read
   5 of 23 differently, with people out who are in: none of those logs has anything placed yet, so every statement
   and revocation made since someone joined would come before all they did. So the order stays causal, each entry
   after what it rests on, and only what was wrong in it is mended: a revocation waits for nothing (one naming a
   change not held here waited for good: 16 of 28 logs on the owner's Mac could never settle to the end; now 3, each
   for a change whose parent is not on this Mac); a handover and the revocation of its key no longer wait on each
   other where the revocation had seen the handover (retiring an identity made exactly that); claims go before
   operations, so a first checkpoint over many old entries places a key's statement before what the key made. The
   replay now says what cannot settle (`CANNOT SETTLE`). **What is left of the list's reasons:** recovering an
   identity and then revoking a device's key lets that device's changes not yet placed count, where the revocation
   alone refuses them. Known, and undone by a new change where it matters.
2. **Which branch is read: one rule over all the branches held** (`checkpoints.ts`, `readChain`). *Built.* The
   branches were sorted by a comparison that was no order (a cut key's branch lost to the one cutting it, then the
   longer won), so with three branches the chain read depended on how the records came: a test shows it, each of
   three chains read for two of the six orders. Now each branch is asked beside each other, and a branch that loses
   to one it does not also beat is out; where all would be, none is; then the longest, then the least ID. **Not as
   listed in one thing:** the list made a handover and a key's revocation one reason. As one reason, a former owner
   who revokes the key that handed the workspace over, and writes a longer branch from before, has it back (each
   branch puts the other's writer out, so the longer is read). So a handover is asked first, of every branch, and a
   key cut then, of those left: 0979 holds as it did, and a stolen device's handover from before its key's
   revocation still takes the workspace, as the owner left it. The recovery clause is the same for both.
3. **No state said in full.** *Built.* `full`, `FULL_EVERY`, the link's `from`, `kuraa.agreed` and what read them
   are gone (about 250 lines and five tests). The first reviewer showed they did not protect settled history as
   built (who may write a checkpoint is asked before whether its state is agreed with), a link's `from` was never
   read by what it was for, and the largest real log is a hundred entries, read in about 3 ms. A checkpoint still
   says the hash of the state (`state`), and a device that works out another does not follow it and says so: a
   check, not a place to begin from. Every device reads the log from the top. `judgingAt` stays for one test: that
   the state holds all the next entry is judged by, which is what two devices saying the same hash agree on.
4. **The two cutoff faults.** *The first built, the second in part.*
   - Work resting on a cutoff's commit not here waited with no limit since the review of 22 December; one tip no
     device connected would ever bring (the remover's, of a space this device does not read) held back everything
     brought with it. An hour again, as on `main`, then judged by what is here.
   - Someone taken out reads nothing as the policy stands now, so a device bringing their work in for the first time
     after refused their own notes (`@<id>` beside a document), though made while they were in. Now theirs, within
     what their cutoff keeps (`gate.ts`). **Not built:** a file limited to a group they were in is still refused to a
     device that judges it after. The same is so on `main`, and for anyone taken out of a group, and for a rule
     made after the work: the gate asks its rules as they stand now, of work whenever made. Mending it for one case
     would mean keeping, for each person out, the groups they were in. It belongs with *removal at the door*, below.
5. **Retiring an identity (1010) is not offered in 0.37.** *Built as its button not shown* (`SettingsWindow.vue`,
   `RETIRE_OFFERED`); the code, its tests and its record stay, and its browser test is skipped. It reaches some
   fifty files and the signer, so taking it out of the branch would have been the larger risk. Before it is offered:
   `retiring.json` was removed only on Stop (since the last review it goes with the keys, where they are deleted;
   signing out alone leaves it, as it leaves all else of theirs, to go on when they sign in again) (found by reading,
   not run).
6. **Two small mends.** *Built.* Checkpoints are written one at a time (the timer's write and `placeAll`'s each
   read before writing, and could write two after the same one); and a place is passed on (`goOnAs`) only where its
   handover was placed here, said to the retiring flow as not passed on, to try again.

Checked after each: typecheck, lint of what changed, the host's unit tests, the real workspaces read as the commit
before reads them, and the tests of what changed; at the end the whole integration suite.

**Left by these reviews, not built:** reading the chain is quadratic in its length (each checkpoint's state worked
out from the top; unnoticed at a hundred entries); a link for one person used through a server; `SettledRecords.final`
has no reader; *removal at the door* (the second reviewer's D: someone taken out refused as their work arrives,
not by a cutoff worked out after), for the owner's review.

## What the last review found, and what was built of it (23 December, night)

The owner asked for one more review of all the policy's code, then for what it recommended to be done, the simpler
way wherever there were two. Two reviewers read the branch on their own, one the log and the judging, one the chain,
the checkpoints and the gate, each with tests of its own. What was mended:

1. **A drop comes after the claims on the key it drops.** Where neither was placed yet, the drop could fall first,
   and the key's claim after it read as a key no one's.
2. **A ring in the part not placed is broken, not left.** Entries that each wait for another (made so on purpose)
   used to stay out for good; now the least of them, by kind then key, goes first, the same on every device.
3. **A statement naming no box key is no entry.** The old vouches of before the box key were entries that gave no
   fact; they are not in the log now. On the real workspaces this changes only how many entries wait, never who is
   in or what counts.
4. **A checkpoint that waits for a record no one has, by a key not the owner's, is passed over**, not waited for:
   anyone could have held a chain back with one.
5. **The gate judges a change under the key's cut and the person's cut both**, and asks one question of a commit
   and of a merge (`mayChangeCounted`): they could disagree before.
6. **A wait counts only the time spent asking.** A device asleep for a day no longer comes back to find its hour
   spent.
7. **Of several branches**, where only branches that merely wait are left, all are read again by length; and the
   last tie is broken by what is waited for, so two devices never read two.
8. Leftovers: comments that still spoke of the base and of the order by hash; three tests saying a thing twice or
   naming a device "that followed the handover", which no device does now; the forms of before
   ([0915](0915-one-genesis-and-the-rules-in-one-place.md)) marked to be read until 0.39, as the owner decided they
   stay; what a device or a link of before 0.37 said of a handover followed, marked to go at 0.39.

9. **Someone let in by a device since lost stays in when its owner recovers** (found by the whole integration
   suite, run after the above: `recoveryByLink` failed one time in three here, never on `main`). The join and the
   recovery were both free to go in the part not placed, and which went first was by which of two keys was the
   lesser; with the recovery first, the join read as let in by a dropped key, and the one let in, the only holder of
   the workspace, was out. An identity's change that leaves keys behind now goes last of what is free to go.
   `server-device-copy`'s sealed case failed twice beside other tests and never alone, on the branch or on `main`
   (eight runs each): taken as the load's, not looked into further.

**Looked at and left.** `effect()`'s nine "nothing to change" branches are reached by no test and by none of the
real workspaces (tried by making each throw): they are the second check behind `refusal`, and stay as that.
`Chain.final` is read only by tests and the replay; kept, as they say by it which handovers are final.

**Left to the owner** (also under *Not decided*): a second identity with a lesser ID taking a key's unplaced past;
a first checkpoint over more than 500 unplaced entries after a recovery; where a revocation falls in the part not
placed being said by whoever passes it on; a removed person's late changes to files limited to a group.

Checked: typecheck, lint, the host's unit tests, the gate's tests, and the real workspaces read as before but for
the count of entries waiting.

## One writer at a time (proposed 23 December, night; decided by the owner and built the same night)

The owner asked why there are several chains at all, and whether two chains are not simply a fork: *"this is a system
designed for people who trust each other broadly… it's unusual that somebody will be actively trying to subvert
ownership. If that trust breaks (due to changes in opinion or outright theft), forking is often the valid answer."*

**Why there are several today.** Any device of the owner's may write the next checkpoint, so two can follow the same
one: two honest devices of the owner's writing apart; the old and the new owner's after a handover; a new device and
a lost one after a recovery; or someone in bad faith writing from before. The rule that chooses (`readChain`'s end:
who gave the workspace away, whose key is cut, who has recovered since, then the longest) is there to tell the last
three apart from the records alone, and the first makes it run in ordinary use.

**What the owner's workspaces say** (28 on this Mac, counted from their records; checkpoints of the form before, which
protocol 34 reads none of): 10 hold checkpoints; in 8 of those more than one device wrote them, up to five; the only
two forks are each between two devices, in workspaces with no handover. Two workspaces hold a handover, neither a
checkpoint. So every fork there has ever been is of the first, honest kind, and that kind is the one a single writer
does away with.

**Proposed.**

1. **One device writes the checkpoints**: the writer, a signing key. Whoever made the workspace is its first.
2. **The writer changes by an appointment**: the next checkpoint, by another key, carrying *"writer n+1 is this
   key"* signed by the identity key of the owner as the chain stands with that checkpoint's own places. A recovery
   (the new identity key placed in that same checkpoint), a handover (the new owner's device) and the owner moving
   it to another device are all this one thing. A handover placed ends its writer's term: only an appointment goes
   on after it.
3. **Of several branches: the most appointments, then the longest, then the least ID.** Nothing else is asked: not
   who gave the workspace away, not which key is cut, not who recovered.
4. **Two branches with as many appointments are a dispute**: every device reads the same one by rule 3, Health says
   the workspace has two histories, and the people settle it, by claiming the workspace again if need be.

**What goes.** In `readChain`: `givenAway`, `cut`, `recoveredSince`, the two passes and their fallback, `final`
and `givers`, the waiting checkpoint's "could it count", several signers of one checkpoint; of `ChainJudge`: `is`,
`cutAt`, `recoveries`, `mayWrite` (and `possibleOwners` behind it). The policy is judged for the chain only at an
appointment, not at each handover and drop. About 120 of `checkpoints.ts`'s 375 lines, and most of
`policy-holes.test.ts`'s cases of handovers, which test the rule that goes. What a device asks before writing
(`checkpointing.ts`) becomes "am I the writer".

**What stays.** The checkpoint's state as a check (a disagreement is still said). The order of what is not placed
(`logOrder`), with its rule that a handover comes after a revocation of the key that made it: that is about the
part not placed, and a single writer does not touch it. (Said otherwise in the chat at first; checked, it stays.)

**What it costs.**

- **A handover is not final by rule** (reverses [0942](0942-a-handover-is-final.md) and 0974). A former owner who
  still holds an identity key the chain once took as the owner's can appoint a writer on a branch from before, and
  with as many appointments or more theirs is read. It takes a changed app (ours offers nothing from before), and it
  is the dispute of rule 4: claim again, tell the others.
- **A recovery no longer beats a thief who writes.** Today the branch with the recovery wins over anything a lost
  device writes. Here a lost device that is only used, in our app, can do nothing once the recovery is placed; one
  whose holder builds a branch from before it, with appointments of their own, can win. The same answer.
- **Nothing is placed while the writer is away**, until the owner moves the writer (Settings, on a device of
  theirs). Changes count meanwhile as they do now, from the part not placed; they are only not fixed in their place.
- **Two devices appointing at once** (the new owner's laptop and phone, each on seeing the handover): rule 3 picks
  one, the other sees it is not the writer and stops; what it placed is placed again. Kept rare by appointing only
  where the person acts (the device that accepts, recovers, or is told "keep the log here"). (Not as built: a
  device also appoints itself where there is no writer to wait for, so this is not rare, least of all at the update
  to 0.37; it is harmless, and since 24 December no dispute.)
- **The protocol**: a checkpoint's form changes, within protocol 34, not released; no chain of before is read
  already, so nothing is carried.

**Open in it.** Whether an appointment made with the recovery key should outrank one made without (it would keep
today's protection of a recovery, for one more rule); whether the owner may appoint a server's key (always on; the
appointment names a key, not a person, so nothing stands against it); where the writer is shown and moved.

**Size.** `checkpoints.ts` and `checkpointing.ts`, the record's form, a line and a button in Settings, the tests of
the chain restated: some two days with the checks, before the owner's review.

**Decided and built.** The owner: *"These rules are meant to provide order among people who trust each other. If
there's actual fraud, forking and rewinding changes manually is valid."* And, asked whether to build it with the
rule for what is not placed (below): yes. Built as proposed, but for this:

- **An appointment is the device's own word, not a signature of the identity's key.** A checkpoint says *the
  chain's n-th writer is the key I am said with*, and counts where that key is a device's of the owner's as the
  chain stands there (the test a checkpoint's writer had to pass before). A device seldom has its identity's key
  in hand, and reading it from the key store for each new workspace would have asked the person each time; a
  stolen device holds the identity's key as well as its own, so the signature would have kept out no one this
  does not.
- **Who becomes the writer by itself**: a device of the owner's, where there is no writer to wait for: no
  checkpoint yet (so every workspace's chain begins again here, as protocol 34 reads none of before), a handover
  placed, or the writer's key no longer the owner's (revoked, or left behind by a recovery). Else only where its
  person asks: People, on a device of the owner's that is not the writer, says when changes have waited an hour
  for another of their devices and offers *Confirm them on this device*; and a handover's giver's device, to place
  it. A writer cannot appoint itself again.
- **An appointing checkpoint may place nothing.**
- **Kept**: the guard that a checkpoint by no key of someone who could own the workspace is passed over before
  anything is judged for it (`mayWrite`, `possibleOwners`: the audit of 20 December's P-3). `Chain.final` stays,
  as what ends a writer's term.
- **Gone**: `givenAway`, `cut`, `recoveredSince`, the two passes and their fallback, `givers`,
  `ChainJudge.cutAt` and `.recoveries`, several signers of one checkpoint counting, the owner's device writing
  beside a checkpoint it disagrees with (the owner makes that device the writer instead).

Only 3 of the host's 1,575 unit tests read otherwise, each a device forking from before its cut and now
appointing itself: restated as the dispute they are. A former owner's longer chain beside the new owner's is now
not read at all (the new owner's device is the next writer). The real workspaces read as before (none holds a
checkpoint protocol 34 reads).

## What is not placed yet: nothing taken away from what was made beside it (23 December, night; decided and built)

The owner asked the same of the other hard part, the order of what is not placed. It was five ranks and a set of
rules of their own (a revocation first, after what its maker had seen; a handover after every recovery and every
revocation that had not seen it; rings of these broken), nearly all to say, of a cut and something made beside it,
which came first.

**The fault that showed it** (the whole integration suite, run that night: `recoveryByLink` failed one time in
three on the branch, never on `main`): someone let in by the owner's laptop, the laptop then lost, the owner
recovering on a new device before any checkpoint placed the join. The recovery and the joiner's identity were both
free to go, and which went first was by which of two keys was the lesser. With the recovery first the join read as
let in by a dropped key, and the only other holder of the workspace was out of it.

**The rule.** Each entry after what it rests on, as before: an operation after its parents and the claim on its
key (a join after its granter's claims, a drop after the claims on the key it drops), a claim after the identity's
change that brought in the key stating it, a revocation after the operations its maker says it had seen. Of those
free to go: the claims, the operations, the identities that begin; then what cuts a key (a revocation; a recovery
or a move, which says nothing of what its maker had seen, so everything held goes before it); last a handover.
What was made beside a cut, held and not placed, counts, and is undone by a new entry if it should not; a handover
beside a cut of its key, the one thing no later entry undoes, counts for nothing and is made again. Once the
writer has placed a cut, nothing its key makes after counts.

**What went**: the revocation's own rank first; `seenBy`; the handover's rules (after every recovery of its giver,
after every revocation that had not seen it); the ring and its breaking (none can be: nothing rests on a
revocation now).

**What it reverses**: *in conflict, the careful case* (above) for things made beside each other and not placed: a
cut used to void what its key made beside it, to be made again. The owner, of the principle: yes.

**Tried first, and wrong**: every operation that takes away (a removal, a drop, a link closed) after the key cuts
too. On the real workspaces the owner's own closing of a link, and a recovery days later, read as made beside
each other (a recovery says nothing of what it had seen), and the link's closing was cut. Only the handover goes
last. And dropping "a revocation after what it had seen" lost operations in two real workspaces: that is cause
and effect, not a rule for things made apart, and stays.

**What it costs**: someone taken out, or a stolen key, with a changed app, can go on adding beside the cut until
the writer places it (let someone in, who then reads what is shared with everyone). The writer is at hand
whenever the owner cuts a key themselves; an admin's removal while the owner is away waits for them. A server of
the owner's as the writer would make this seconds (under *Not decided*).

Eight tests said the rule that went, and say this one now; one more says that a revocation placed cuts all its
key makes after. The real workspaces read as before.

## What the review after it found, and what was built (23 December, late)

Another chat read the branch as built and tried it with real identities and real checkpointing, ten tests in all,
eight of which failed. Its findings, each mended, its tests now in `writer-lost.test.ts`:

1. **A lost writer was never taken over from by itself.** Whether the writer's key was still the owner's was asked
   of a reading that answers for keys cut too (`personOfKey`). Asked now of whose the key is (`personOf`): with the
   writer's key revoked, or left behind by a recovery, another device of the owner's becomes the writer by itself.
2. **No takeover while the chain waited.** A writer lost after a checkpoint naming a record no one holds stopped
   settling for good: nothing was written while the chain waited, asked or not, and People hid the button. A device
   of the owner's, asked (*Confirm them on this device*), now writes beside the checkpoint waited at, and with one
   writer more its branch is read; People offers it once changes have waited an hour, whatever they wait for. Not by
   itself: a device that has just joined holds the first checkpoint before what it places, and would write a rival.
3. **A writer whose own key was placed as cut wrote on.** Its term now ends there (`open`, as after a handover):
   only an appointment goes on. Asked only at a checkpoint placing a revocation, a change of an identity or a drop.
4. **A device that disagreed with the first checkpoint wrote a rival first one**, having read no writer. Gone with 6.
5. **A device that joined late refused a key's revocation the chain placed**, where its maker had been taken out
   since (older than this record: 0.36 does the same). Its chain ended there for good, and it could read other people
   in than everyone else. A revocation that a checkpoint held places is now taken whoever passes it on
   (`records.ts`, `judge`; `Standing.placed`), and one from a device out that none places waits instead of being
   refused, as its checkpoint may come after it.
6. **The state stopped a device following.** It is a hash of the whole of what the judging keeps, so a later mend or
   a new field could set two versions apart, and the device that stopped read its own order of everything after,
   further from the others' than the chain's. Now a check and no more, as the owner asked of snapshots: every
   checkpoint is followed, and where the chain's last says another state than this device works out, Health and
   People say so (as before: failing, "Update Kuraa on both"). Only the last is asked, so reading a chain no longer
   works a state out for each checkpoint.
7. **A dispute was said nowhere.** Two branches with as many writers (`Chain.dispute`): every device reads the same
   one, as before, and Health says it. Built first for any two keys, said on the owner's other device; the audit
   after it showed that false between two of the owner's own devices (each opening after the update before they
   meet; two left after a lost writer), and lasting until someone confirmed. Since 24 December a dispute is two
   branches with as many writers that end with **two owners**, and Health says it as failing, to whoever sees
   Health: "This workspace has two histories that disagree about who owns it…".

Smaller: `takeOver` and `placeAll` no longer share one flag that either could clear for the other; `logOrder`'s
comment and two lines of the wiki said rules since replaced.

Not done, and said to the owner: reading a long chain from cold costs more than it should (half a second at 400
checkpoints, as measured by the review); three older transitions are due to go (0757, 0761, 0868); and this record
is long, its replaced rules still standing above the ones that replaced them.

## What the audit of 23 December found of the writer (built 24 December)

A whole-repository audit (another chat) found the design sound and four faults; the two in this record's code:

- **The false dispute** above (7).
- ***Confirm them on this device* could fail and say nothing**: the host answered "not done" as done, and the page
  ignored it. Refused now, with words the page shows. **Its hour restarted with the host**, being kept in memory, so
  an owner with only a phone might never be offered it: counted now from the records' own dates (the earliest of
  what waits, and not before the chain's last checkpoint was written).

The other two are in what is released and not of the policy (a recovery in a workspace with sealed refs; a second
store of settings): mended on a branch of their own, from `main`.

## No writer at all, weighed and not taken (24 December)

The owner asked whether the order could be had with timestamps, or with no writer. Weighed:

- **Timestamps** are each device's own word: backdated with a changed app, wrong with a wrong clock, and never
  final, as an older entry may still come.
- **No checkpoints**: the whole log read as the part not placed is now (each entry after what its maker had seen,
  then a fixed order), with a removal over all its maker had not seen of the person removed. The chain, the
  writer, the appointments, the takeover, the dispute and the state check would go, some 700 lines, and nothing
  would wait on a device. But nothing would ever be settled: a change a month old, come late, puts everything
  since in another order; and what an admin did honestly beside their own removal would count for nothing.

**The owner: keep the writer.** It is the simplest thing that makes the past stay put.

## Steps

1. **The reader.** `log.ts`: `logOrder` (the log from the records and what the chain places) and `policyByLog` (each
   operation judged by who was who before it). `log.test.ts`: the past bugs as logs; for any log, more after it changes
   nothing before; every device reads the same log. *Built.*
2. **The checkpoints place the whole log**, and say the state after them; a device that reads another state says
   so (and, since the review of 23 December, late, follows all the same: below). *Built.* A checkpoint says `state`: a hash of what the log makes up to its last place (`log.ts`,
   `logState`: the owner and the handovers, which operations count, the groups and roles, what each folder allows, the
   spaces, the servers, who and which keys are out, the links used and ended, what is published, how the workspace is
   sealed, and whose each signing key is; names are left out, as they change nothing). A device follows a checkpoint
   whatever state it says; where the chain's last says another than the device works out, that is said
   (`disagrees`). Health and Devices say it at once, as failing: "This device and the owner’s read who is in this workspace differently… Update Kuraa on
   both." A claim placed now waits, like any entry, for a statement that makes it to be held (0939 let it count with
   none: two devices would then work out different states from what each happened to hold).
3. **The app reads by it; the reader of before deleted**, with its tests brought over or dropped, each said. *Built*
   (`policyOrder.ts` on `log.ts`; `policyInOrder`, `arrange`, `leavingBehind`, `countedEarlier` gone). Tests rewritten
   to the rules above: a revocation's reach (0708: by its place, and the tail's order), a statement counting from its
   place (0918), a recovery beside what its devices did (0806), two claims on one key not placed (0939), a handover
   not placed beside its key's revocation (0945, kept: it waits with the revocation). Dropped: the plain second
   reading of the estimating pass (`policy-plain.test.ts`), the test of Identity.policy's memo for a revocation whose
   passer's key comes later (nothing depends on who passed it on now), and the secrets' marks placed (made by nothing).
   The real workspaces on the owner's Mac (27), read with no checkpoint as they will be when their logs begin again:
   the same people in, in the same roles, the same operations counting as 0.36.3 reads (`dev/scripts/policy-replay.ts
   --against v0.36.3`). The four tests of the carries from before 0.34 (`checkpoint-from-base`, the pin from the
   start) fail until step 4 deletes those carries. Kept as they were, for the owner's review: how one chain is chosen
   of two after a handover (0942, 0974, 0979).
4. **Each workspace's log begun again** from how it stands (the owner's device, as it opens it on 0.37). *Built.* A
   checkpoint that says no state, or names no signing key, is read by no device and taken from none, so every chain
   of before falls away by itself. The carry `log-begun-again` (and its twin for your settings' store) lets go of
   those checkpoints and forgets the handover the device followed by them; the owner's device then places the whole
   log in a first checkpoint that says its state, and the others follow it as it comes: by themselves, no link
   needed. Until the owner's device has opened the workspace, everyone reads the log with nothing placed, the same
   people in and the same roles as before (step 3's replay). Deleted with it: the carries from before 0.34
   (`checkpoint-from-base`, `checkpoints-signed` and their twins), the base's order read at start, and checkpoints
   signed again. **Not done, and not proposed:** making each workspace a new first entry that states how it stands,
   so the forms of before (the `start` operation, the operations of before 0915) need not be read. It would lose
   the history by which anyone can build the state from scratch, which is what this record is for; those forms are
   a few dozen lines, marked to go.
5. **The kinds made fewer**, as the table above is decided, one at a time.
   - *Built:* `rule` gone (`kuraa rule` writes a `perm` that says the path's readers again); `secret` and `rekey`
     gone, read by nothing; *once an admin, only the owner changes their place* gone from the judging (`everAdmins`,
     the refusal `wasAdmin`); the rules asked in one place, `Policy.refuses(op, by)`, which is the judging's own
     `refusal` over the log as it stands: what the app asks before a change to who is in or who may change what
     (`adminOp`), and before offering to make a refused change again (`mayRedo`). A link's own check
     (`refuseGrant`) goes with the join's entry, below.
   - *Left (the logs do not start afresh, 23 December):* the join as one entry, `unlink` alone, one `settings` entry,
     `drop` gone, the forms of before 0915 (`start`), `xwing` in the statement.
6. **What is refused shown** to the owner and the admins, with its place and its cause, as above. *Built (23
   December), in Health, which is theirs already:* under each line of a change that had no effect, where it fell
   ("Entry 41 in the workspace's log", or that it is not settled yet: a place is what the owner's checkpoints have
   placed, counted from 1) and the entry before it that made it so, with its place ("Before it, entry 38: Ada took
   Bo out on 19 Dec"). The cause is found one fixed way (`clashes.ts`, `causeOf`): the last entry before it that
   counted and took out whom the refusal turns on, ended or used its link, removed its device, or did the same
   already; none where it turns on a rule alone (only the owner may). A change a device made after it was signed out
   (passed over, till now said nowhere) has a line too, with its key's revocation as the cause. All of it read from
   the log from the top (`Identity.refusals`), not kept. *Not built:* a view of the log itself, entry by entry; what
   undid something earlier shown with what it undid (a removal already says whom it took out); changes passed over
   for other reasons (a maker no one knows, parents not held, a flood), which are not anyone's act to explain.
7. **The owner's review**, then the release.

## Not decided

- **One writer at a time**: whether the chain is written by one appointed device, two chains with as many
  appointments being a dispute the people settle; and with it whether a handover stays final by rule. *Settled by
  the owner (23 December): yes; a handover is final against what is placed after it, not against a branch built
  beside it. Built.*
- **Whether an appointment made with the recovery key outranks one made without**, which would keep a recovery
  over a thief who writes, for one more rule. Not built: fraud is answered by claiming the workspace again.
- **Whether the owner may appoint a server's key the writer** (always on: what is not placed would last seconds).
- **A key's unplaced past, claimed by two identities.** Where nothing of a key is placed yet, an identity with a
  lesser ID that also claims it stands first; only the key's holder can make such a claim. One way: the identity the
  key's own operations name stands. (The last review, 23 December.) *Settled by the owner (23 December, "do what you recommend"): left as it is.*
  Only the key's holder can do it, and to themselves.
- **A first checkpoint over more than 500 unplaced entries** after a recovery or a handover cannot be written. The
  real logs hold a hundred at most. *Settled by the owner (23 December, "do what you recommend"): left as it is.*
- **Where a revocation falls in the part not placed** is said by whoever passes it on (the heads it names are not
  under the identity's proof). It errs to the careful side. *Settled by the owner (23 December, "do what you recommend"): left as it is.*
- **A removed person's late changes to a file limited to a group** are judged by the rules as they stand now, as on
  `main`; with it, *removal at the door*. *Settled by the owner (23 December, "do what you recommend"): left as it is.* What is refused is said in Health, and they
  are asked back in or the change made again by someone in.
- **Whether each workspace's log starts afresh.** *Settled by the owner (23 December): no. It was offered only if it made things simpler, and it does
  not without the workspaces there are being claimed again; the forms of before stay read, and the rest of step 5 is left.* The owner's workspaces on this Mac (23 read) hold 31 joins and 45
  admits in 9 of them, 28 `sealed` and `sealed-refs` in 15, a `start` in 20, one `drop`, no `rule`. So for the
  join, the settings and `start`, a simpler entry written from now on leaves the reader no simpler: it must still
  read what is there, or those workspaces lose who is in and how they are sealed. The reader is simpler only where
  the owner's device writes one new first entry that states how the workspace stands (the genesis already carries
  a whole state, 0915, and the pin has moved to a new one before, `genesis-from-start`), every device follows it,
  and what was before it is let go. Step 4 says this was not proposed; the count is what speaks for it. Against:
  each device must read the log of before once more, to know the owner whose word the new entry is, so the old
  reader stays, set apart, until the release that drops it, and a device that sleeps through that release joins
  again by a link.
- Each row of the tables proposed otherwise than *keep*.
- Whether the app offers, as a key is revoked, to undo what it did since.
- How the others take up a log begun again: by themselves, or joining again by a link. *Settled by this record's
  step 4: by themselves.*
- **Whether a checkpoint says its state in full** (the review's 4). *Settled 23 December, twice: first that it
  does (the first and then every 200 entries), then, after two more reviews that evening, that it does not: only
  the hash, as a check.* It would mend a device that reads otherwise, spare a
  new one the history and let the forms of before go, and makes the owner's device's word what the others take where
  they cannot work it out.
- **A handover made on a stolen device of the owner's, from before its key's revocation.** *Settled by the owner
  (23 December): left as it is.* "We don't need to solve all problems with policy. Social conventions are still the
  most important." The way out is the fork there already: the workspace claimed again (0753, before it 0688) from a
  copy, the others told and sent a new link, the owner's identity recovered. No rule added; the wiki's Policy page
  says what to do. (Found 23 December, as
  the tests that made handovers by a device's key alone were made the identity's act). A device of the owner's
  holds their identity's key, so a stolen one can sign a handover as the owner. Made on a branch of its own from
  before the checkpoint placing its key's revocation, that handover is final there, and the rule of 0974 and 0979
  (a branch written by who gave the workspace away on the other loses to it, whatever is said of the device keys
  since) makes every device read the thief's branch: the workspace is theirs, and no new entry of the owner's
  undoes it (`policy-holes.test.ts` says so). This is not new with 0.37: a handover by the identity's act has been read so since 0979; the
  test had tried only one by the device's key alone, which took nothing then and counts for nothing now. The rule is there so a giver cannot take
  a handover back by revoking the key that made it and forking from before; the records cannot tell that from this.
  Ways out, each the owner's: a branch whose handover was placed by a key the other branch has cut loses (the careful
  one: a handover its giver then disowns must be made again, and a giver can take one back until the receiver's
  device has written on after it); or a device holds to the chain it has agreed with (`kuraa.agreed`) and says the
  other as a conflict; or it is left, as the stolen identity's key is the owner's in every other way too.)
- **How a disagreement is mended** (the review's 3): by the owner's device writing beside the checkpoint, by itself or
  when asked.
- **Whether a device holds to the checkpoints it has followed** (the audit's 2 and 3), and what is shown where two
  of the owner's follow one. *Since 23 December no device keeps a handover it followed either: the same records, the
  same chain, on every device.*
- **Whether the reader is made one step from state to state** (the audit's 5), before or after the release.
- **Whether the handover on a stolen device, left as it is, reaches one made after the owner's identity was
  recovered** (the audit of 23 December): the identity's key of before takes the workspace then too, with a shorter
  chain. Left, or a branch whose handover was made by an identity's key the other branch has replaced loses.
  *Settled by the owner (23 December): mended. Built: the branch where the identity has been recovered since wins.*
- **Whether who is who joins the one step** (the audit of 23 December), so a state said in full is one thing and
  no checkpoint's writer is worked out from the top.

## Later

- **A member whose own change was refused is told** (the audit of 23 December): Health shows refusals to the owner
  and the admins alone. Shown to its maker whatever their role, or left.
- **A writer that has written 60 checkpoints in an hour tries again by itself** (`selfWrites.ts`): it waits for the
  next change now.
- **A test that opens a data folder really written by 0.36** (the audit of 23 December): there is none.
- **Reading a long chain from cold** (84 ms at 400 checkpoints, as the audit measured after the state was asked of
  the last checkpoint alone): left.
