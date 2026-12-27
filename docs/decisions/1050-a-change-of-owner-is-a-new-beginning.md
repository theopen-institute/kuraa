---
status: done
area: people
changes: [0942, 0979, 1020, 1021]
---
# 1050 · A change of owner is a new beginning of the log

**Status: decided by the owner (2026-12-27: "Do Part 1 as decided, with the discoverability features you
recommend"), built.** Part 1 of the proposal *Authority one way*, in the form two reviews and a trial left it.

Until now a handover was one more entry in the chain: placed, it ended the giver's device's term, and a device of the
new owner's appointed itself in the next checkpoint. So one chain could have several owners in turn, and every reader
of it had to ask *whose was the workspace when this was written* of each entry. The rules that answer it (a handover
final against what is placed after it, 0942; a branch built beside a handover; a writer whose key is the owner's no
more) were where most of the faults of the last audits lay. In the trial, on today's rules, a handover taken back
before the new owner had written anything left every device reading the giver as owner again, and nothing said so.

## Decided

**The owner is fixed for the life of a log. A handover placed ends the log, and the workspace goes on under a new
beginning ([1020](1020-the-log-begun-again-in-place.md)) that names the new owner.** The writer's rules within a log
stay as they are ([1013](1013-one-log-read-from-the-top.md), [1021](1021-the-writer-is-the-device-its-owner-says.md)).

1. **Made in the handover's own step.** The writer that places a handover begins the log again from that checkpoint
   at once (`checkpointing.ts`, `writeNext`; `identity.ts`, `beginInPlace(key, true)`, `handedAt`). Nothing is placed
   after a handover on the log it ends, and no device is made the writer there. *Built.*
2. **The beginning carries the giver's identity's word** ([0979](0979-a-handover-the-identitys-own-act.md)): to whom,
   its number, the identity's key and signature, the device that asked (`handed` on the genesis, in its signed text;
   `policyOps.ts`, `HandedWord`). A device that holds none of the old log's end can still check that the owner it knew
   gave the workspace away. *Built.*
3. **No beginning names another owner without that word**, and a plain tidying never changes the owner
   (`identity.ts`, `handedBy`). The word must verify under a key the giver's identity has or had (a recovery since
   does not undo a handover), and the beginning must be made by the device the word names or by a device of whoever
   took the workspace: the word is public once placed, so without this any member could restate the log with it.
   *Built.*
4. **A device of the new owner's makes the beginning where the giver's never did** (it was closed, or let go of the
   workspace, between placing and beginning): by itself where it is their one device in the workspace, else the one
   they choose, as for the primary device. So a handover placed never leaves a log no one writes. *Built.*
5. **A device that only missed the handover follows it**, as it follows any beginning: it holds nothing the new log
   lacks. *Built.*
6. **A device that went on by itself stays where it is.** A device of the giver's that never heard of the handover,
   and settled changes on the old log after it, is not moved, and nothing it settled is undone. The workspace then
   goes on as two copies, each with all that was written. This is the owner's rule: *fraud, and a split, are answered
   by a fork; no data lost matters, preserving "the" workspace does not.* The trial's other form, which moved such a
   device by the word, dropped what it had settled without saying so, and in a theft moved the honest side. *Built.*
7. **Each side is told of the other.** A device holds the beginnings it meets that are off its own line, made by a
   key that could own the workspace or carrying a word (it does not follow them); and it notes when the log it went
   on from is still being written (`identity.ts`, `linesBeside`, `noteWrittenBefore`). Health says, in place of "this
   device missed a restart": *This workspace was handed on, and some devices went on without hearing of it. It now
   continues as two copies: this one, and one owned by …* (`settling().copies`; `workspaceHealth.ts`). *Built.*
8. **A handover by a link** carries its word too (with the link). Whose it became is the old log's to judge, so its
   beginning is made only by the writer that placed it (4 does not hold for it). *Built.*
9. **Protocol 36**, and the least spoken: a device from before reads a beginning with a word as signed wrongly, and
   would appoint a writer after a handover. *Built.*

## What was tried

A trial behind a switch, on ten set histories and 300 random ones of 30 steps (branch `worktree-owner-beginning`, not
merged), counted where a settled change was undone and where the workspace went on as two, and how often unsaid:

| | undone (unsaid) | two logs (unsaid) |
|---|---|---|
| today's rules | 12 (5) | 12 (1) |
| a beginning at the handover, nothing more | 13 (1) | 28 (5) |
| …and devices moved by the word | 3 (1) | 8 (2) |

Moving devices by the word had the best numbers and was not built: what it saves is "the" workspace, at the price of
dropping, unsaid, what a device settled in good faith. What is built is the middle row with 1–4 and 7: the second
review's run of that form had two logs in 26 and undone in 21, none of them unsaid. More splits than today, each one
said, and nothing lost; the interface below is what joins them again.

## Not decided

- **What crosses between two copies.** Tried on real hosts (`peers-two-copies.test.ts`, skipped): each copy is told
  of the other and stays as it is. Written work crosses unevenly: a file from a device both copies read as in arrives;
  one from a device the receiving copy has signed out does not; work made after a change to who is in waits an hour
  on the other copy for that change, which never counts there, and is then judged without it. And where the copies
  differ on who may write, the merge one copy makes without a file it refuses takes that file out of the other copy's
  folder too (its history keeps it). So "each copy holds all that was written" does not hold while the two merge
  each other's work. Proposed: a device brings in written work only from devices on its own log, each copy whole in
  itself, the other's work taken in by choice once the interface below exists. The same holds today for any two logs
  of one workspace, by the hour's wait. The owner's to decide, before this goes out in a release.
- **What a copy's notice may show.** It names the other copy's owner from the beginning held, whose record lists that
  copy's members. Whether a device relays such beginnings to others, and what of them it shows, is the fork
  interface's.

## Later

- **The interface for handovers, restarts and forks**: asking the people in a workspace before it is handed on or
  begun again, and letting someone on one copy see the other and join it. The owner's direction; not built here.
- **The meeting secret after a removal** made on one copy: the copies may stop finding each other, and so stop
  hearing of each other.
- **Faults of every beginning, not of this one**: a join not yet placed is dropped by a beginning; a change to what is
  sealed, not yet placed, keeps a device from ever following. To be mended for tidying too.
- **A handover by a link whose writer never begins again** is not picked up by the new owner's device (8).
- **The writer handed on by the owner's identity's word**, placed in the chain, never over a writer merely away.
- **Tidying, handing on and claiming as one act**, and devices kept in a person's own record (parts 2 and 3 of the
  proposal), each a record of its own.
