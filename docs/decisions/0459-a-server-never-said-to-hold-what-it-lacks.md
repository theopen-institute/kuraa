---
status: done
area: servers
changes: [0112, 0121]
---
# 0459 · A server never said to hold what it lacks

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0849](0849-a-sealed-server-says-it-holds-your-work.md).
<!-- /made -->

> Reported to the owner (2026-12-07): *"This 'Holds your latest work' thing is lying to me. For example, it says
> 'last taken in work at 6:00pm' but its 6:02pm and I have made changes in the last minute but it still says 'holds
> your latest work.'"*

**Status: asked for by the owner; built.** It changes what a server's view says under
[0112](0112-server-hardening.md) and [0121](0121-server-review.md).

## Why it said so

Two lines on a server's view disagreed, and the report was right that the first was not true:

- **"Holds your latest work."** A server lacking this device's latest commit was said to hold it for its first two
  minutes behind (0112: a moment's delay is only work on its way, and *behind* would alarm for nothing). With no
  word between *holds* and *behind*, the moment was said as held.
- **"Last took in work at …"** comes from the server's own word on how it stands (0121), said when a member
  connects and then every five minutes: up to five minutes old, beside a line worked out here from its branches as
  they last were.

## What changes

- **Held only where it is.** While a server has lacked this device's latest work for under two minutes, its view
  says *Taking in your latest work…*; *Holds your latest work* only once its branch has it; *behind*, and since when,
  after two minutes, as before. People flags a server only when it has been behind for ten minutes, as before.
- **A server says how it stands after each fetch that goes through**, not only at its next five-minute word, so
  *last took in work at* is as fresh as the work it took in.

"Latest work" is still this device's latest commit: edits not yet committed are not counted, here or anywhere a
device's work is said to be held.
