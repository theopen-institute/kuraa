---
status: done
area: people
changes: [0066, 0072]
---
# 0959 · Cutoffs for spaces the remover cannot read

**Status: 0066's open item (also in 0072), asked for by the owner for the next release (2026-12-20); built
2026-12-20.**

## What there was

A removal (`revoke`, of the workspace) and a computer blocked (`drop`) name the commits the remover's device has as
their cutoff: its branches' tips, and those of the spaces it holds (tips.ts, `branchTips`). A commit of the removed
person's (or of the key's) counts only where it is among them or in their past (cuts.ts). The remover holds no
space they do not read, so in such a space every commit of the removed person's was past the cutoff:

- their later work there is refused, as it should be;
- but so is their honest work from before the removal, for every reader who had not taken it in yet, where it is the
  last change to a file;
- and a reader bringing the space for the first time judges its whole history (space-moves.ts, `bringSpace`): any
  file the removed person changed last is refused, and the space is *not brought* at all. Confirmed by a test: a new
  reader could not bring the space.

0066 said what was to be done: *for spaces the remover cannot read, the first member of each to see the removal signs
a cutoff for it; several at once count as the union of their heads.*

## What is decided

1. **A removal says which spaces its cutoff leaves open** (`open` on `revoke` and `drop`): those the removed person
   (the key's person) reads as the policy has it then, of which the remover's device holds nothing. Its cutoff is what
   it holds, as before. A removal that leaves none open signs as before; one from before says none, and is judged as
   before. A server's removal says none: nothing a server signs counts (0099). *Built.*
2. **A reader says the cutoff of a space left open**: a `cutoff` operation naming the removal (`of`), the space, and
   the tips of that space as its device holds them then (`heads`). The first device of someone who reads the space,
   and holds it, to take in the removal makes one, if none has come for that removal and space. Several count
   together, the union of their heads. It counts where its maker is in the workspace and reads the space, and the
   removal it names leaves that space open; judged in the one order, as every operation is, so every device reads the
   same. *Built.*
3. **Until one comes, the removed person's commits there wait**: those in that space that no cutoff counts are held,
   not refused, as work naming policy operations not here yet waits (the gate's `waitFor`, `cutoff:<removal>/<space>`).
   Once one comes, those among its heads, or in their past, count; the rest are refused. A wait ends after an hour
   (as a wait for policy operations does), and the work is judged by what is here: refused, as before. A space being
   brought for the first time is then not brought, and is tried again when records come. A device that holds the space
   waits only until it says the cutoff itself. *Built.* *Since [1013](1013-one-log-read-from-the-top.md): the wait has no end; the hour was kept in
   memory and counted anew at each start, and what it refused a merge then took out for everyone.*
4. **By tips, never by dates or by what a commit says.** A removed person can date a commit before their removal, and
   name an old policy in it; what their devices had cannot be made up after, as it is what a reader holds. *Built.*
5. **Protocol 33, and nothing older is synced with** (`PROTOCOL`, `MIN_PROTOCOL`): an older device reads a removal
   saying `open` as signed wrongly, and a `cutoff` as no known operation, so it would read another policy from the same
   records. So the release that carries this is a minor one, and servers move with it. *Built.*

## Not decided

- **A space no reader held when the removal came** (its only other reader added after, say): no cutoff for it comes,
  and after the wait the removed person's work there is refused, as before, so a new reader may not bring it.

## Later

- **A key revoked by its own person** (`revoke-key` records, passed on by their devices with their tips): its heads
  cover only the spaces that device holds, as removals did. Their person reads the spaces, so it is rarer.
- **A workspace founded again** carries each cutoff's heads (genesis `cutoffs`, `dropped`) with the readers' heads of
  the spaces folded in, and no wait: a space still waiting then is judged as before. *Known limit.*
