---
status: done
area: process
changes: [0228, 0703]
---
# 0889 · Fewer merges stopped for nothing

**Status: built.** Asked for by the owner (2026-12-18), after a look at how the chats' merges stood.

## What happened

Since 1 December, 130 of the 1,337 merges of `main` into a branch stopped on a conflict (exit 2 of merge-to-main), most
before 10 December; since then about one in thirty. While a chat resolves one, `main` stays claimed for its branch and
every other merge waits. Of those conflicts, 26 were in decision records, and most of those were not conflicts in
meaning: two branches each marking their own step of one review built on the same line (0613's, fifteen times on
10 December), each naming more records in a header's `changes:` list, or the made line under a record's title made again
by each. Apart from git's conflicts, merge-to-main stopped too (exit 3, 0228) for any file deleted or moved on either
side: 41 of 547 merges since 11 December, most for a file the other side's change had nothing to do with.

## Decision

1. **A merge driver for the records.** `docs/decisions/[0-9]*.md merge=decisions` (`.gitattributes`), and
   `node dev/scripts/decisions.mjs --merge %O %A %B %L` as `git config merge.decisions.driver` (the repository's own,
   set beside its `claude.*` settings; without it, git merges a record as before). It is git's own merge of the three
   (`git merge-file`, zdiff3), and then two shapes of conflict resolved:
   - a header's `changes:` or `replaces:` list, or the made line under the title, in which both sides named more
     records: what either added, less what either took out, in number order (the made line as 0703 makes it, and made
     again by `--tidy` once the merge is done);
   - lines that stand line for line, each left alone by one side or only added to at its end by both: what each side
     added, ours first.
   Any other conflict is left as git leaves it, markers and all, and git stops as before. README.md and open.md keep
   their union merge. Replayed on the 26 record conflicts since 1 December, 16 resolve, as the chats had resolved them
   by hand but for a word or two; the other 10 are rewordings, a step struck while the other side marked it, and two
   records given one number, and stay for whoever merges. *Built.*
2. **A file deleted or moved stops a merge only where the other side's changes name it** (changes 0228). The other
   side's changed files, as merged, are read for its path, and for its name as an import (`./x`, `../x.js`) or a link
   writes it; an index file (imported by its folder's name) and a folder gone as a whole (a move of many files at once,
   as 0885 and 0886 were) still stop it. A file nothing on the other side names was mended, where it was used, by the
   side that deleted it, and tested there. *Built.*
3. **Conflicts shown with their base** (`git config merge.conflictStyle zdiff3`, the repository's own): fewer conflicts
   it does not make, but a conflict says what each side changed, not only what each side has. *Set 2026-12-18.*

Not done: git's `rerere`, as merge-to-main commits each resolution and the same conflict seldom comes twice, and git
stops a merge even where rerere resolved it. merge-independent's list of what every test stands on still said the
browser specs' setup was in `tests/e2e/`, since 0886 `dev/tests/e2e/`: mended.

## Not decided

- Whether conflicts in code that are as plain (both sides adding at one place in `hub.ts`, the strings) want a driver
  of their own, or only the files split further, as is going on. *Known limit.*
