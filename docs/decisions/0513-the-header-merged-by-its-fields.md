---
status: done
area: formats
changes: [0025, 0247]
---
# 0513 · The header merged by its fields

> Found by a review on 2026-12-08, its fix approved by the owner.

**Status: built.** Amends [0247](0247-merge-version-9.md)'s header (and [0025](0025-merging.md)'s, which merged it by
its lines).

## What went wrong

A document's YAML header was merged line by line, and a line both sides changed kept the second version as a comment
at the line's start (`# Bo wrote: …`, `# original: …`, 0247). Two cases broke it:

- **Inside a block of text** (`abstract: |` and its indented lines), a comment at the line's start ends the block: what
  followed was no longer YAML, the header's fields could not be read, and Pandoc refused the document.
- **Two fields added at one place**, one on each side (a date by one person, an author by another), were a line
  conflict: one survived only as a comment.

## What it does now

The header is read by its top-level fields (`yaml`'s parser), each as written: its key, its value, and the comments and
blank lines just above it. They are merged three ways, by their text:

- A field one side changed, added or deleted takes that change; one deleted on one side and changed on the other is
  kept, changed (as a block is, 0025). Alike in meaning on both sides (`[a, b]` and a list of `a`, `b`): the first's.
- Fields both added stay, the first side's order kept and the second's new fields after where they were there.
- A field both changed differently is merged by its lines where that leaves it one field still (different lines of a
  long abstract changed); else the first version is kept, and before its key, as comments, the second version and
  what both started from, every line of each, in 0247's words: `# Bo wrote: …`, `# original: …`. Each such field is a
  conflict counted, as a line was. The comments stand at the line's start before the key, outside any value.
- What neither changed is kept as written, comments, quotes and spacing alike.

Where a side's header cannot be read so (it does not parse, is not a map of keys each at a line's start, has anchors
used across fields that the result would break), it is merged by its lines as before.

## Devices on either merge

The merge is Pandoc Markdown's own (format-pandoc's `merge.ts`), so the type's merge signature says it, not
`MERGE_VERSION`: the Pandoc types now give `mergeVersion` (their `version` × 100 + the merge's own number, 1), and
R Markdown, merged by it, too (0428 §8). Devices whose signatures differ leave each other's merges as 0222 says.
