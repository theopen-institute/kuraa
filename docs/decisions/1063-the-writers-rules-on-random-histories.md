---
status: done
area: people
---
# 1063 · The writer's rules on random histories, and "Authority one way" tried on a model

**Status: asked for by the owner (2026-12-26: "go ahead and build the random tests for step 2, then move on to step
3"), built.** Steps 2 and 3 of the proposal "Authority one way" ([1062](1062-authority-one-way.md); this record was written as 1046 on a branch, and brought to main on 28 December with its tests):
today's rules of the writer played on histories made at random, to see what they do before anything replaces them; and
the proposal's parts 1 and 2, as amended after its review, played the same way on a model. Nothing in the app changes
here: three test files and a model, in `core/host/test/`. Run again on 28 December against the rules as they are
now: all pass. The split they found is mended ([1048](1048-a-beginning-beside-by-a-writer-put-out.md)), and
`writer-split.test.ts`, on main since then, is its test.

## Today's rules (step 2)

`writer-properties.test.ts` plays histories on the policy simulator (`policySim.ts`): an owner with three devices, an
admin, a member, one to let in; steps of meeting, writing, letting in, granting, removing, taking the term, ending it,
beginning again, signing a device out, recovering, and a device going off and on. After each history every device
comes on and they meet until nothing more passes. Asked of each: the devices in agree; nothing that could be placed is
left unplaced; the writer's key is a device of the owner's that is in; nothing settled moved unless a step put a writer
out (a sign-out, a recovery, a term ended).

Counted over 400 histories of up to 30 steps (seed 1014): no workspace without an owner, nothing left unplaced, no
writer out, no dispute; what was settled moved in 3, each with a writer put out (in 2 of them something settled was
placed again later); **one history where the devices did not agree**.
Over 2,000 more (seed 7): the same, with what was settled moved in 6, each with a writer put out, and **two where the
devices did not agree**, both again two beginnings side by side after the log was begun again around a sign-out.

That one is a fault, and `writer-split.test.ts` shows it, marked as failing: the writer begins the log again and one
device hears; another of the owner's devices, which has not heard, signs the writer out and takes the term under the
first beginning. Once all have met, the device that heard stays under the new beginning, and the rest under the first:
two workspaces, for good. Not mended here: under today's form each beginning is valid by its own rules, and which
gives way is the question parts 1 and 2 answer.

So on these moves today's rules stall nowhere and split in rare orders of events. **They are not shown to lose
nothing** (corrected after review, below): the test compares what a device read as settled only under one beginning,
and starts anew at each, so what a beginning drops is not counted. Not played: a handover and a claim, devices that
lie, records that arrive in part, a device put back from a backup.

## Parts 1 and 2 on a model (step 3)

`authorityModel.ts` is the rules alone, not the app's code: records passed between devices; the owner's identity, kept
on one device, names each writer ("the n-th writer under this beginning is this key, going on from this checkpoint");
a naming counts only where there is no writer to wait for at that checkpoint, its term ended there or its key put out
by the identity before the naming; the writer begins the log again. `authority-model.test.ts` plays it at random
(40,000 histories of up to 60 steps, two seeds) and on set histories.

1. **A writer only away is not named over.** The review's first finding against "the higher number wins": with the
   naming saying where it goes on from, and counting only where the term ended or the key is out, the identity cannot
   name over a writer that is merely away (1013), and what that writer settles stays. Shown by a set history.
2. **The split of step 2 does not arise.** The same order of events ends with every device under one beginning.
3. **Between a naming and a tidying from one point, the naming counts.** The proposal left this open. Tried both ways.
   With the tidying counting, the random histories found a loss: a writer the owner has put out (a recovery on another
   device) begins the log again without having heard; the next writer is named and settles work; the old writer's
   beginning arrives late, by devices that had not heard it was out, and what the next writer settled counts no more.
   With the naming counting, no checkpoint of a writer that was never put out was lost in any history; the only
   beginning ever set aside is one made by a writer already put out, and a device that had gone on under it comes back
   (in 10 of 20,000 histories). So: a tidying counts only where it goes on from the end of the chain as read with every
   naming.
4. **The rest held, the naming counting**: the devices in agree, nothing is left unplaced, the writer is in, and
   nothing settled moves unless the identity put a key out (it moved in 1 of 20,000 histories).

What this is worth: the model is some 200 lines and says nothing of the app's code, of sealing, of joining, or of how
a device that comes back under an earlier beginning carries its files. It shows that the amended rules are coherent on
these moves, and settles the tie; it does not show they are simpler to build than what is there.

## Reviewed (26 December, two other sessions, read and run by them; not all run again here)

Proposed for the gaps: the split mended in today's form by a rule ("a beginning-again counts only where it goes on
from the end of the first chain read in full"), a device coming back keeping its work, the random test as acceptance.
Both reviews found the same, apart:

- **The rule cannot be applied, and is dropped.** A device under the new beginning has let go of the first chain
  (`leaveBefore`) and refuses it at the door (1020's audit), so it cannot see that the chain went on. The rule would
  also void a tidying by a writer never put out (a term taken up twice apart; a device put back from a backup), and
  let a former owner's old device undo a handover made under the tidying.
- **Work under a void beginning is not placed again.** An operation is rooted in its beginning; its maker must make it
  anew. The model's operations have no root, so its "nothing lost" rests on a replay the app does not have. And the
  readers kept before a pin are cleared once the move is done, and would be stale: not a way to restore them.
- **The cheaper mend: the writer begins the log again itself** on holding a beginning it does not follow, by a key of
  the owner's since put out. Today's rules then bring the others over. Tried here on the split of step 2 by hand: one
  beginning on every device. One review played it on four splits it found by replaying the seeds: three healed, one
  not (a term ended, taken up by a device already signed out, the checkpoint that ended it let go of: the rest wait
  for good). So the splits are not one fault.
- **What a tidying discards, under any of these**: a removal or a let-in settled only under the beginning that gives
  way is undone, with no device saying so; one review shows it today with no key put out. A reader named only there
  has been given keys already.
- **The model's result 3 is open again** for a handover (whose identity names, once the owner changed), a writer put
  back from a backup (the tidying voided with nobody put out, under both ties, as run by one review), two copies of
  an identity, and partial delivery with letting go.

## A second model, of parts 1 to 3 (the owner, 26 December: "Is there any way to overcome the flaws observed to reclaim the core idea?")

`authorityModel2.ts`, with what the reviews said the first lacked: two identities and a handover, a recovery beside a
stale copy of the identity, a device put back from a backup, devices that let go of the log of before and refuse it,
a device's own sign-out, two entries at one place in an identity's log. Its rules, as they came to stand after the
random histories broke the first drafts (each change is one a failing history asked for):

1. An identity keeps a log of its own acts in one order: a key put out, a writer named, the workspace handed on, one
   handed to it taken. A recovery goes on from where the recovering device had read, and overrules what the copy of
   before said after.
2. **A writer named is a beginning**: the identity begins the log again for the writer, carrying what was settled as
   its device read it, and only where it reads no writer to wait for (term ended, or key out). A beginning has one
   writer for good; a chain has no terms. (The first draft kept terms within a chain: a device named the writer while
   under a beginning since overruled could not take the term up without going back.)
3. A handover is the identity's own act, carrying what was settled; it ends that identity's say over the workspace.
   The one handed to takes it, from wherever the logs say the workspace stands.
4. **Which beginning follows which is read from the identities' logs alone**: the one taken after a handover, else
   the one the owner's identity named a writer by, else the writer's own tidying. A device that let go of an earlier
   log can still tell, and none goes back: it crosses to the beginning beside one of its line's. A writer that sees
   a beginning under its own that is not the one to follow, or whose own line left its beginning by one that does not
   count, begins again.
5. (Part 2) A beginning is one kind of record, differing in whose word it is. **Each device makes again, under the
   beginning it comes to, what it made that is not settled there.**
6. (Part 3) A person's devices are read from their identity's log. Two entries at one place both count. **A person's
   own key counts only where none of the devices it was sealed to is out by the whole log**; else none counts, and
   the identity names one. A device may put itself out by its own word.

Asked of every history after all have met: the devices in agree; nothing left unplaced; a writer, in; a handover
taken stands; nothing a device that is in made is lost; each person's own key counts and is sealed to no device out;
no device ever went back. **Held on 180,000 histories of up to 70 steps (three seeds), the rare moves weighted**
(a handover in a third, a recovery in over a third, a backup put back in 2%, a device crossing in 0.5%), and on six
set cases, the reviews' among them.

What it does not show: anything of the app's code; what an operation made again means under another beginning (the
model takes it to be as good); devices that lie; records in part; sealing and files; what it costs to build.

### Reviewed (26 December, the same two sessions; their runs not all repeated here)

**The second model's rules do not stand as a whole.** What the reviews showed, the first of them run again here:

- **A handover taken can be undone** (rules 1, 3, 4). A device of the giver's that was away recovers the identity from
  before the handover, and names a writer: every device, the new owner's too, ends with the giver as owner. So too by
  an entry said late at an early place, or the identity put back from a backup. The line read from the identities'
  logs alone lets an identity rewrite the workspace's past through its own log. The property here ("a handover taken
  stands") asked only where the handing on still counted in its log, which excuses exactly these: of 6,847 histories
  with a taking in one review's run, 63 ended with it undone. Holding a taking whatever the giver's log says since
  mends those and lets a stolen copy of the giver's identity hand the workspace to an accomplice before the recovery
  is heard. Today's form does not choose: the chain places the handover.
- **A state taken unchecked at every change of writer** (rule 2): what the identity's device had read, often behind
  the writer. Today a writer appointed while behind goes on from the longer chain and keeps what was settled.
- **"Not settled there" cannot be answered in the app** (rule 5): a beginning carries the policy's state, not every
  operation settled, so a device would make again a change long settled and since changed. Most kinds must not be
  made again by themselves (a grant, a permission, publishing); a person's join cannot be. It does not answer the
  unplaced joiner.
- **Rule 6 keeps today's fallback**: where no key counts and the identity's device is away, each device's own key is
  sealed to, as [1041](1041-a-persons-key-and-three-acts.md) has it; a device added later is on no list; a server's
  own device must never be sealed the key.
- **Only the device that keeps the identity names a writer**: the common loss, the founder's laptop, becomes a
  recovery of the identity. And workspace acts in a person's identity log are seen in every workspace they are in.
- Corrected: the model's device "put back from a backup" kept every log entry and beginning it had held, so it tried
  little of a backup; and its recoveries were numbered by one counter, so two made apart never met.

What both would keep: part 3 in a record of its own, with those answered. Where they differ: one would reclaim
"taking over as the writer is beginning the log again" in today's form, by the taker from its chain's end, its state
checked where the chain is held; the other holds that this drops what today's rule for a writer behind keeps.

Found on main by one review's run, apart from all of this: a device of a former owner's that had not heard of the
handover recovers, leaving the old primary device out, and takes the workspace back with no dispute said, where the
new owner's device has written no checkpoint yet.

## Not decided, then

- **Whether the writer begins again by itself** where it holds a beginning it does not follow: both reviews propose
  it, at once where nothing was settled under the other beginning, by asking the owner otherwise, never where the
  workspace was handed over there. Not built.
  *Settled by [1048](1048-a-beginning-beside-by-a-writer-put-out.md): by itself where nothing is settled, else the
  owner is asked.*
- **Whether a device offering a beginning also offers the chain up to where it goes on from** (1039's first finding),
  which would mend the fourth split. Reasoned only. *Decided against: tried, and it healed none ([1102](1102-the-beginning-the-owner-stands-by.md)).*
- **Parts 1 and 2 as a protocol**: shelved in both reviews' view, twice: for their cost, and as the handover can be
  undone through the giver's log.
  *Settled by [1050](1050-a-change-of-owner-is-a-new-beginning.md) and [1051](1051-one-kind-of-beginning.md), in
  another form.*
- **The identity's signature on today's appointing checkpoint**, inside the chain: one review's way to keep "the
  identity says who the writer is" with operations rooted as they are and no state on trust. Reasoned only.
  *Settled by [1053](1053-the-primary-device-passed-on-by-itself.md): the primary device names the next in its own
  checkpoint.*

## Later, then

- The random histories weighted to begin, sign out and end more often, counting what is lost across beginnings and
  anyone removed who is in at the end; the four splits as set tests.
- The model with a handover and a claim (a beginning by another owner), and two copies of one identity.
  *Dropped: what was built is another form, and is played on random histories.*
- Part 3 (devices in the identity's own log), a record of its own, as its review asked.
  *Done in [1052](1052-a-persons-devices-are-the-persons-to-say.md).*
