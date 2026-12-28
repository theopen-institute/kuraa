---
status: done
area: people
changes: [0761, 1072]
---
# 1073 · An old recovery key is read for good

**Status: decided by the owner (2026-12-28), done.** Before [0761](0761-a-recovery-key-of-fixed-length.md) (Kuraa 0.31),
a recovery key held its identity's whole log. Those keys were to be read until 0.33, and
[1072](1072-one-place-for-each-answer.md) left open whether that ever ends.

It doesn't. Someone may have saved such a key and nothing else, and would learn that it no longer works only when they
needed it. Reading it takes a few lines. So it is no transition: its marker is gone, and its test stays. New keys are
made in the short form alone, as before.
