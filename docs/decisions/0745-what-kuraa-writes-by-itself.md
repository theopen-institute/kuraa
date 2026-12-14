---
status: done
area: sync
changes: [0733]
---
# 0745 · What Kuraa writes by itself, held to one set of rules

Generalises [0733](0733-begun-again-by-itself-not-on-and-on.md), which limited one write made by itself (a base begun
again), to every record a device makes and to what your settings commit by themselves.

**Status: built.** From the review of 2026-12-14, after the 0.29 releases' loops.

## Why

Each loop of those releases was a write a device made because of what it worked out, which did not take away its own
reason, so the next reading made it again: a policy base begun every few seconds (0731 to 0737), a thousand commits a
minute in your settings (the holders noted by turns), a device's own `signs` appended each time its base opened (0744).
Each was mended where it was, after the fact, and each was found by chance, reading a log for something else. Nothing
said that a write made by itself is held to rules, and nothing stopped one that broke them.

## Decided

1. **One way in.** Every record a device makes already goes through `Identity.decide`; the rules are kept there, for
   what its person asks for as much as for what it makes by itself, so a new kind of write cannot pass them by. What
   your settings commit by themselves (which workspaces your computers hold, what they write signed, a new key asked
   for) goes through a counter of its own in the settings store (`YouKeeper`). What a person changes there (a theme as
   it changes, a setting) is not counted: it may well come often.
2. **Not again what is there.** A record saying just what this device's latest of its kind says (apart from when and
   its signature) is not made again; the one there is returned. Only where nothing else this device said of its
   subject came since: a vouch, its key revoked and vouched for again, is made, as the last one counts.
3. **At most so many an hour.** Past 200 of one kind by one device in one workspace in an hour (6 for a base: three
   by itself, 0733, and a few from Settings), none is made: the write is refused (`HeldBack`), said once in the log,
   and its caller goes on as with any failed write. Counted from the records themselves, so a restart counts them too;
   your settings' commits, as they are made. The busiest hour on the owner's devices (2026-12-14) came to 15 policy
   changes; the base loop, to 900 bases.
4. **Shown.** Settings › This workspace says, to anyone, what this computer holds back there, and what your settings
   hold back: "Kuraa wrote … by itself N times in the last hour, far more than it should…". Gone an hour after the last
   refused.
5. **Each write takes its own reason away.** A write made because of what a device works out must leave the device, once
   it has taken its own record, with nothing that would make it again (as 0735 had to check that a new base would count
   its device in). This cannot be checked by code; it is for each place that writes, and for review. The limit only stops
   what breaks it.

## Later

- A test of two devices that disagree (one pinned where the other is not, one counted out where the other counts it in),
  failing where either keeps writing: the two-device test of 0731 is one such case.
