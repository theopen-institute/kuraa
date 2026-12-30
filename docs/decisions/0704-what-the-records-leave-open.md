---
status: done
area: process
changes: [0703]
---
# 0704 · What the records leave open, in one list

**Status: asked for by the owner (2026-12-13); built.** After 0703, the owner: *"Also make an index of things that remain
undecided and work that has been deferred for later"*.

## What there was

About 300 records end with sections of what they leave open, under a dozen names: *Not decided* (101), *Not done*
(76), *Not yet* (64), *Not decided here*, *Questions for the owner*, *Left open*, *What is left*, *Not now*… Some 920
items, none gathered anywhere, and many no longer open: a later record had decided or built them without going back
to say so (0283's *a pinned libgit2* was built in 0288; 0428's fourteen questions were all answered as recommended
the day it was written).

## The decision

1. **[open.md](open.md), made from the records** by `node scripts/decisions.mjs --write`, as the index is (0703):
   area by area, each record with what it leaves open, *Not decided* and *Later*, each item's first words and a link
   to its section. Checked by `pnpm lint`; merged as a union, made again by merge-to-main's tidying. The index links
   to it.
2. **Where an item is open is its record's to say.** The sections are found by their headings: *Not decided* (or
   *Questions for the owner*, *Open questions*, *Left open*) for what is undecided; *Later* (or *Not yet*, *Not done*,
   *Not now*, *What is left*, *Deferred*) for what is put off. A heading saying *settled*, *decided*, *as built*,
   *considered* or *cannot do* is not. Each list item is an item; a section without a list, each paragraph.
3. **An item leaves the list when its record marks it**, at its end, in italics: *Settled by [NNNN](…)* (a later
   record decided it), *Done in [NNNN](…)* or *Done: where* (built), *Decided against: why*, *Dropped: why* (moot); or
   struck through. Or *Known limit* (the owner, 2026-12-29): the item says how something is, and asks for no work
   unless someone comes to need it. What is put off, or waits on something else, is no limit, and stays. A replaced record's items are not listed, the record that replaced it saying what still matters.
4. **New records** use `## Not decided` and `## Later` (areas.md's *Writing a record*), and a record that settles or
   builds what an earlier one left open marks the item there, as it says *changes* in its header.

## The first reading

Every item was read against the records after it, the wiki and, where it was about code, the code, in five batches by
area, each mark with its evidence. Only clear cases were marked; an item holding several questions of which only some
are settled stays open, as does one that reads as *later* or *when asked*. Of 914 items, 331 were marked: about 100
settled by a later record (or by their own, where its status says the owner took every recommendation: 0391, 0400,
0423, 0426, 0427, 0428, 0468), about 110 built, about 105 decided against (mostly *Not done* items giving their own
reason), and a dozen dropped. 582 are open: 238 not decided, 344 for later, in 257 records. Older marks in other words
(*(Done: …)*, *since 0199*) were put in the form above.

## Not decided

- Items that are known differences or limits, kept in *Not done* sections (0227's and 0253's libgit2 differences, some
  of 0701), are listed as *later* where they gave no reason; whether such a section should be called something else, so
  they leave the list, is for when someone reads them. *Settled: a mark of its own (3 above).*
- Compound items partly done (0051, 0140, 0194, 0287, 0460, 0686, 0697 and others) stay open whole: splitting them is
  for whoever takes them up. *Answered in the item itself.*
