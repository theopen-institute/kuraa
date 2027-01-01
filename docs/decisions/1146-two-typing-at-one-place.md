---
status: done
area: editor
---
# 1146 · Two people typing at one place each have their words whole

> Found by the people sim ([1119](1119-people-simulated.md)), several times; taken at first for what two people at one
> place must expect.

**Status: built.**

Two people with their cursors at the end of one line, both typing, got each other's letters by turns: *heron* and
*TIDES* became *hTeIrDoEnS*. The text itself keeps what each writes together; the cursor did not. As another's change
comes in, y-prosemirror keeps the cursor as what comes *after* it, or as the end of the text, so each letter another
typed there pushed it on, and one's next letter went in after theirs. Merges of work done apart never interleave words
([0851](0851-what-a-busy-device-typed-comes-in-once.md), [0892](0892-merge-version-12-fewer-conflicts-kept.md)).

**What it decides.** A cursor is kept after what it stands behind: one's own last letter. What another types at that
place goes after it, and each has their own words whole, one after the other. A selection is kept as it was. *Built*: in
our patch of y-prosemirror (`dev/patches/`), on both its builds; the test is
`core/session-prosemirror/test/cursor.test.ts`.
