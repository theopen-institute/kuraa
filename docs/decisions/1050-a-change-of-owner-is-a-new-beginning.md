---
status: done
area: people
changes: [0942, 0979, 1020, 1021]
---
# 1050 · A change of owner is a new beginning of the log

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1051](1051-one-kind-of-beginning.md), [1057](1057-the-reviews-of-27-december.md), [1069](1069-a-fork-is-a-workspace-of-its-own.md) and [1102](1102-the-beginning-the-owner-stands-by.md).
<!-- /made -->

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
9. **Written work does not cross between two copies** (the owner, 2026-12-27: a split is very unlikely, and
   reconciling one by hand is better than machinery). A device brings in work only from its own log: work that
   names a beginning of the other copy, or a change made under one, waits and is never given up on
   (`bringing.ts`, `gateContext`, `waitFor`; `identity.ts`, `beginningsBeside`). Each copy judges work by its own
   record of who is in, and merges are the same on every device, so a merge one copy makes without what it refuses
   takes that out of the other's folder: tried on real hosts without the rule, the phone's merge, made without the
   file of a laptop it had signed out, took that file from the new owner's folder (its history kept it). With the
   rule each copy keeps its own files and nothing leaves either (`peers-two-copies.test.ts`). What a person's
   identity says of their own devices (a device signed out) holds in both copies, as it is no log's: the file in that
   trial went by the sign-out's cut-off, as it would in one log. What differs between two copies is roles, removals
   and permissions, which would do the same by the same merge; that case is reasoned, not tried. *Built.*
10. **Protocol 36**, and the least spoken: a device from before reads a beginning with a word as signed wrongly, and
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

- **What a copy's notice may show.** It names the other copy's owner from the beginning held, whose record lists that
  copy's members. Whether a device relays such beginnings to others, and what of them it shows, is the fork
  interface's. *Settled by [1070](1070-forks-made-beside-and-known-of.md).*

## Later

- **The interface for handovers, restarts and forks**: asking the people in a workspace before it is handed on or
  begun again, and letting someone on one copy see the other and join it. And bringing the other copy's work in by
  choice: until then two copies are reconciled by hand. Typing together across two copies is not tried. The owner's
  direction; not built here.
- **The meeting secret after a removal** made on one copy: the copies may stop finding each other, and so stop
  hearing of each other. *Settled by [1056](1056-a-workspaces-secret-that-stays.md): a removal makes no secret.*
- **Faults of every beginning, not of this one**: a join not yet placed is dropped by a beginning; a change to what is
  sealed, not yet placed, keeps a device from ever following. To be mended for tidying too.
  *Settled by [1059](1059-nothing-lost-at-a-beginning.md)* for the first (the device that let someone in lets them in
  again; a server's join is only said), and by [1051](1051-one-kind-of-beginning.md) for the second (left so:
  following would unseal what its person sealed).
- **A handover by a link whose writer never begins again** is not picked up by the new owner's device (8).
  *Done in [1052](1052-a-persons-devices-are-the-persons-to-say.md).*
- **The writer handed on by the owner's identity's word**, placed in the chain, never over a writer merely away.
  *Done in [1053](1053-the-primary-device-passed-on-by-itself.md)*, in another form: the primary device's own
  checkpoint names the next, signed by that device's key, not the identity's. The identity's word is needed only where
  the primary device is lost, to sign it out (or leave it behind by a recovery).
- **Tidying, handing on and claiming as one act**, and devices kept in a person's own record (parts 2 and 3 of the
  proposal), each a record of its own.
  *Done in [1051](1051-one-kind-of-beginning.md) and [1052](1052-a-persons-devices-are-the-persons-to-say.md).*
