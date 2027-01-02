---
status: done
area: sync
changes: [0222, 1161]
---
# 1164 · A file is merged from the latest version both sides had of it

> Found by the people sim ([1119](1119-people-simulated.md)), 2027-01-02: two people wrote in one document together, then
> each alone. When their work met, a paragraph was there twice, and one that one of them had deleted was back.

**Status: built.** `core/host/src/merging.ts` (`lastAlike`), `components/format-pandoc/src/merge.ts` (`atBothTypedOn`).
`MERGE_VERSION` is 15, Pandoc's merge's own 7.

## What happened

What is written in one session is committed by more than one device, each in a commit of its own: as one person goes off,
their device commits what both wrote, and the other's does too. To git those are two changes with nothing in common, so
the merge began from before the session, and saw the same paragraphs put in twice, by two people. Each rule for telling
that they were one ([0851](0851-what-a-busy-device-typed-comes-in-once.md),
[1142](1142-what-one-side-went-on-with-follows-the-other.md), [1161](1161-what-two-devices-both-put-in-comes-once.md))
had its exceptions: here both had gone on in the same paragraph. And a deletion could not be seen at all, as what was
deleted had never been there.

## What it decides

1. **A file changed on both sides is merged from the latest version both had of it**, where they had one alike since
   their common ancestor, not from the ancestor's. *Built.*
   - Alike is the same content, never a guess by likeness. The latest is the one furthest into both histories, by their
     commits' order and not their clocks, so every device picks the same.
   - Under either name, where a side renamed it. A file one side deleted, left by the other as both had it, is deleted;
     changed by the other since, it stays, as before.
   - A version a merge kept out (0066) is not one its side had.
2. **A clash in a document is split at a paragraph both sides only typed on in**, so it holds that paragraph and not
   what each did before it and after it. Blocks are paired by their place only where that paragraph is in one place on
   all three. *Built.*

The rules of 0851, 1142 and 1161 stay, for what two devices committed a few letters apart.
