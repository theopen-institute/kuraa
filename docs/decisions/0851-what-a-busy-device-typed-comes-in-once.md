---
status: done
area: sync
changes: [0077, 0246, 0247]
---
# 0851 · What a busy device typed comes in once

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0865](0865-a-device-whose-git-is-busy-leads-no-session.md) and [0892](0892-merge-version-12-fewer-conflicts-kept.md).
<!-- /made -->

**Status: built.** Seen in CI on the 0.32.2 candidate: sessions.test's random test (seed 1, widened) ended with a typed
word twice in the document. Both the session's next holder and the device that typed it had committed it, apart,
and that device had typed on beside it. Seeds run here at random showed it again (seed 15, three times over).

## What it was

A device whose git is busy (a rebase under way) cannot save, so it hands the lead of its session on (0246, step 3).
What was typed there is committed by the next holder. Then the device commits it again, beside that commit, in one of
two ways:

1. **It had written the file, and could not commit it.** Leading, it wrote what was typed to its file, then its git
   went busy before the commit. Once git was free, bringing in the next holder's commit found the file changed and
   in no commit, and committed it first (0136): the same words in two commits on one base.
2. **It went on in a fork of its own** (cut off, or the network split) before the next holder's commit reached it.
   It waits for the last commit of the one before to lead (`LEAD_WAIT_MS`, 10 seconds), but the wait ran while its git
   was busy and nothing could be brought in. Once git was free, it led at once from its own last commit, and committed
   the room's text, with what the other had committed, again. Where that commit cannot reach it at all, this is 0077's
   *Not done*: edits in both sides' rooms when the network parts, committed by both.

When the two meet and the paragraph has changed on both sides, it is merged word by word (0247). Both sides put in
`H1` before *We counted*, and the fork had typed `H2` beside it: `H2 H1` against `H1` at one place where there was
nothing, two insertions at one place, a conflict, with `H1` in each of its versions.

## Decided

1. **What it wrote and could not commit is put back, not committed again.** The lead handed on while the file held
   what this device wrote of it and no commit did (`handedOnUncommitted`): bringing work in finds the file as it wrote
   it, and puts it back as committed rather than committing it. It is the session's, which the next holder commits;
   the room holds it still. A file changed since (outside the app) is committed first, as before. *Built*
   (room-records.ts, integrate.ts).
2. **The wait to lead counts from when git is free.** While git is busy, nothing is brought in, so the wait for the
   last commit of the one before starts again once it is done: a commit on its way comes in first, and the fork builds
   on it. *Built* (room-sessions.ts, `waitFromNow`).
3. **Words both sides put in at one place where there was nothing, one side with more beside them, come in once.**
   What both put in alike at the start or end of the place is put in once, with what one side alone put in beside it
   (`H2 H1`), as git's merges take lines both sides added alike at a conflict's edges out of it. Where each side still
   puts in words of its own there (`H2 H1` against `H3 H1`), they clash as before, rather than interleave; where words
   were taken away on either side, the place clashes as before. *Built* (kernel `mergeWords`, `addedOnce`).

   It is a new merge version, **11** (merging.ts): devices on 10 and 11 could merge the same commits differently, so
   between them only one makes merges (0038). Made again over Kuraa's own last 600 merges (`pnpm merge-history`), every
   file merged as it did on version 10.

A case of its own in sessions.test.ts (*a holder that writes nothing*): the holder's git busy, the lead handed on and
what it typed committed by the next, then the holder cut off before that commit reaches it; it leads its fork once its
git is free, and types on beside what it typed. Each word comes in once, with no conflict (twice before, step 3).

## What does not change

- A fork that cannot have the other side's commit still commits what its room holds. Where both sides go on typing
  beside the same words at the same place, it is a conflict block as before (0077's *Not done*).
- Lines (files read as code) merge as before: by git's lines, a conflict where both sides changed the same lines.

## The random test on other seeds

Run here on seeds 0 and 3 to 40, the random test also timed out on 16 of them, before this record and after it. On most,
the step that cuts one link waited for every device's room to be committed, a device with the document not open among
them, which has no room to commit: it now passes over that device, as the split always did, and 11 of them pass.
Seed 15 is run by default now (77, 1, 2 and 15), as it showed the first way above.

## Later

- Four seeds still time out, as they did before this record. Three (4, 7, 16 or 33: vitest groups them) wait for the
  rooms to be committed before a split: a device's open room never comes to its last commit. One waits for one session
  before a link is cut: two devices linked each lead a session of their own, and the third, the document opened on it,
  has no room. Either may be a stall of the sessions themselves, not of the test. *Done in
  [0865](0865-a-device-whose-git-is-busy-leads-no-session.md): the sessions' own, a leader whose git was busy keeping the
  lead; 16 passed already.*
