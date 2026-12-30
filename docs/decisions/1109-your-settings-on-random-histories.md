---
status: proposed
area: sync
---
# 1109 · Your settings on random histories, and what does not hold

**Status: audit asked for by the owner (2026-12-30), done; its mends proposed, none built.** Nothing in the app changes
here: rules written down, tests that play them, and what they found.

## The rules

1. A device shows what was just set on it.
2. Once every device has met, all show the same settings.
3. What was set last at a place stands: it gives way only to a change made by someone who had it, or apart from it at the
   same place.
4. The devices come to rest: nothing is written back and forth.
5. "Not open yet" is never said as "none".
6. What a device had of its own is not lost as it takes yours.

Rules 1 to 4 are played at random: `settings-random.test.ts` (several devices over the real functions for the file, the
merge and the judging; with clocks that differ, changes a page held, devices signed out and in) and `you-random.test.ts`
(the page's real code against a host shut, not reached, or not heard). Rules 5 and 6 were read for in the code and tried on
the real keeper: `settings-audit.test.ts`, with each fault below as a test marked as failing.

## What holds

Rules 1 and 4 in all 2,500 histories of devices (seeds from 1000). In 900 of a page: it ends showing what its host has, it
shows what was just set, and nothing stays held. A change written and not committed as Kuraa stopped is committed at the
next opening.

## What does not

The counts are of short, crowded histories, made to find faults: they are no measure of how often anyone meets them.

1. **A list keeps one device's changes alone.** Two devices apart, one sets a shortcut and the other another: once they
   meet, one is gone, unsaid. In 83 to 155 of each 500 histories. The same for components switched on or off, formats opened
   as source, and a component's settings set otherwise in a workspace. Known (1093, *Later*).
2. **Devices may show different settings for good.** Two changes with the same date: the merge picks by value, and what a
   device kept of its own is weighed by date and then by signature (`later`, settingsTaken.ts), so the device whose change
   lost goes on showing it. Same dates come of changes made within one millisecond, or after a third device with its clock ahead: each
   later change is dated one more than what it replaces. In 3 to 13 of each 500. Until that setting is changed again.
3. **What a device had is not brought over where the copy waits for its history.** Taken from a server that carries your
   settings sealed, the copy opens before any history is here and refuses writing; filling in fails, is logged, and the
   note of it is deleted, so it is never tried again. The store put aside stays on the disk. Tried by making the open store
   refuse, not with a server.
4. **Your own themes and backups in a store put aside are never brought over**, only your settings. A lost identity's
   themes are (0752).
5. **A change is made over what the file has, not over what this device takes from it.** Where the file has a later entry
   this device passes over (a last change of a device since signed out), setting a component's setting to that same value
   does nothing; and changing one item of a list takes in the whole list that was passed over, signed as yours.
6. **On a server device, two changes at once to one list keep one.** The change is worked out before its turn in the
   store's queue. Both are answered as taken.
7. **As a device signs in again, your settings are said without what your other devices set** while syncing starts again
   (0.1 to 0.2 s on a Mac with nothing in it; not timed on a phone), and a page that asked then is not told after.
8. **A held change to a single value is dropped where another device's clock is ahead** by more than the time since, though nobody
   changed it meanwhile (7 of 500). For a place in a list, 1093 asks whether it is still as it was; for a single value it does not.

## Proposed

No new design: the file, its place in a workspace of yours and its sealed chain stay. Four mends, in this order:

1. **Every change made in the store's turn, over what this device takes** (5, 6), and one comparison of two entries for
   the merge and the judging (2). For a held change, whatever its setting: taken where its place is still as it was (8).
2. **What was put aside filled in whole** (its themes and backups with it, by the one function 0752 uses), its note kept
   until it is done, tried again as the store changes (3, 4).
3. **While your settings' syncing starts again, they are not open yet** (503), and pages are told once they are (7).
4. **Each item of a list dated apart**, as each of a component's settings is since 0379 (1): shortcuts, switches, formats,
   names of keys, what is set otherwise in a workspace. This one changes the form of the file: a Kuraa from before
   reads such a list as it last was whole.

## Not decided

- Whether mend 4 is worth a change of form, with older versions beside it for a while, or stays a known limit.

## Later

- The keeper's taking of a store from another device (awaited, put aside, taken again, given up) played at random with
  stops between its steps. Read here, and tried in 3 and 4 only.
- A held change whose answer was lost, its place since set and cleared again on another device, is made once more
  (1 of 300, with the host's clock an hour ahead).
