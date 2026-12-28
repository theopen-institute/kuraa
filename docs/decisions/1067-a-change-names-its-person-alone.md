---
status: done
area: people
changes: [0918, 1052]
---
# 1067 · A change names its person alone

**Status: decided by the owner (2026-12-28: "yes, build the n change on its own branch"), built.**

Each change to who is in a workspace names the person who made it, and with them the number of their identity's
statement for the key that signed it ([0918](0918-an-operation-names-its-person.md)). Since
[1052](1052-a-persons-devices-are-the-persons-to-say.md) a change is its maker's where their identity ever signed for
the key, whichever statement said so, and nothing reads the number. It was still written, and a change without it was
refused, so leaving it out later would have been a change of protocol of its own. Protocol 36 is not released: it goes
out in it.

## Decided

1. **A change names its person and no number.** `Maker` (`policyOps.ts`) is the person; `PolicyMaking.makerFor` reads
   whose the key is, and `statementsOn`, which worked the number out over every record at each change, is gone. *Built.*
2. **One made before keeps its number and is read as it was.** The number is in what its maker signed and in its ID, so
   it is checked with them, and still decides nothing. A number with no person is refused, as before. *Built*
   (`policy-in-order.test.ts`; the histories of 0.36.4 are read as they were).

The numbers of statements themselves stay ([0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md)): of
several for one key, the higher counts.

## What it costs

A device on a build of protocol 36 from before this refuses a change made after it, and what is built on it, until it
is updated. No release speaks 36 yet, so only the builds tried on devices are so: they are updated together.

## Later

- **The number read no more** (`TRANSITION(1067, until 0.41)`). A log from 0.38 or before is begun again once by its
  primary device (1052), and holds none after. A log begun or tidied by a build of 36 from before this holds some, and
  nothing begins it again by itself: each such log is tidied by hand first (How it is kept), or the reading stays.
