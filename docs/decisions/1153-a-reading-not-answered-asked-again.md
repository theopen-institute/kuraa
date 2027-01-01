---
status: in progress
area: apps
changes: [0943, 1083]
---
# 1153 · A reading this device's own host did not answer is asked again, and the host woken as the app begins to come back

**Status: asked for by the owner (2027-01-01). Built; the page's part shown by tests. The iPhone's part compiled, not
tried on one.**

Coming back to Kuraa on an iPhone after a while away, its person read "Cannot reach the host", which went after a few
seconds, and "Could not load the outputs of the code chunks", which stayed. The phone's log and the code say why:

- iOS starts the app in the background to sync, about every quarter of an hour, and its page starts with it; or the
  person leaves a moment after opening it. Either way the page is frozen with its first questions on their way, and those
  are lost.
- Since [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md) no one listens at the host's address while the
  app is away. What is asked before it listens again is refused at once, where it waited before.
- The host was told it was back only once the app was active. The log suggests that the page was awake up to four
  seconds sooner.

Nothing the page asked was asked again, so each part of it took that moment for a failure. The file list said so until it
was next read; the outputs, asked for once for each document opened, stayed away.

## What it decides

1. **A reading this device's own host was not reached for is asked again** for twelve seconds, before whoever asked is
   told: in one place, for the core's routes and the components' alike (`askAgain.ts`). The time is counted anew as the
   page comes back, when it is asked at once, and does not run out while the page is hidden. *Built.*
2. **Not a change, which may have been made though its answer was lost; not a host elsewhere**, where a network can be
   down for long; and not the question the connection's own light is told by, which is to say at once that it is lost.
   *Built.*
3. **Outputs not loaded are asked for again** as the document's room connects again, or what the host runs changes; that
   they could not be is said once. *Built.*
4. **The iPhone's host is woken as the app begins to come to the front**, not once it is active; and a round the system
   woke leaves it running from then on. *Built.*

On a computer whose host has stopped for good, a reading now fails after twelve seconds where it failed at once; that the
connection is lost is said as before.

## Later

- Tried on the owner's iPhone over days: whether either message is still seen on coming back, and how long after the page
  wakes its host listens.
