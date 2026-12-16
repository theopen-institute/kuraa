---
status: done
area: sync
changes: [0077, 0247]
---
# 0851 · Words both sides put in alike come in once: merge version 11

**Status: built.** Seen in CI on the 0.32.2 candidate: sessions.test's random test (seed 1, widened) ended with a typed
word twice in the document, once in each version of a conflict block. Both a session's commit by its next holder
and the fork of the device that typed it had committed the word, and that device had typed on beside it.

## What it was

A device whose git is busy (a rebase under way) cannot save, so it hands the lead of its session on (0246, step 3).
What was typed there is committed by the next holder. Cut off before that commit reaches it, the device goes on in a
fork of its own. Once its git is free, it leads that fork from its own last commit, and commits the room's text,
with what the other had committed, again. This is 0077's *Not done*: edits in both sides' rooms when the network
parts, committed by both. The random test waits for the rooms to be committed before it parts the network, but not on
a device whose git is busy, which cannot commit them.

When the two meet, the paragraph has changed on both sides, so it is merged word by word (0247). Both sides put in
`H1` before *We counted*; the fork had also typed `H2` beside it. Before, `H2 H1` against `H1` at one place, with
nothing there before, was two insertions at one place: a conflict, and the paragraph kept twice in a conflict block.

## Decided

**Words both sides put in at one place where there was nothing, one side with more beside them, come in once.** What
both put in alike at the start or end of the place is put in once, with what one side alone put in beside it (`H2
H1`). This is as git's merges take lines both sides added alike at a conflict's edges out of it. Where each side still
puts in words of its own there (`H2 H1` against `H3 H1`), they clash as before, rather than interleave. Where words
were taken away on either side, the place clashes as before. *Built* (kernel `mergeWords`, `addedOnce`).

It is a new merge version, **11** (merging.ts): devices on 10 and 11 could merge the same commits differently, so
between them only one makes merges (0038). Made again over Kuraa's own last 600 merges (`pnpm merge-history`), every
file merged as it did on version 10.

A case of its own in sessions.test.ts (*a holder that writes nothing*): the holder's git busy, the lead handed on and
what it typed committed by the next, then the holder cut off before that commit reaches it. It leads its fork once its
git is free, and types on beside what it typed. Each word comes in once, with no conflict (twice before).

## What does not change

- A fork still commits what its room holds, the other side's commit or not. Edits typed on both sides of a fork at
  the same place still clash. Where both sides go on typing beside the same words, it is a conflict block as before
  (0077's *Not done*).
- Lines (files read as code) merge as before: by git's lines, a conflict where both sides changed the same lines.

## Later

- The fork could wait for the other side's commit of its own edits, or take it as its base once it comes, rather than
  commit them again.
