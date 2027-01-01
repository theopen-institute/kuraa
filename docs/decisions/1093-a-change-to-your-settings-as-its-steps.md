---
status: done
area: interface
changes: [0669, 1000, 1018, 1088, 1090, 1092]
---
# 1093 · A change to your settings is what was changed, not the list it is in

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1110](1110-your-settings-on-random-histories.md), [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md) and [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-29), after an audit of 1088, 1090 and 1092. Built.** Not yet tried on the
owner's devices.

[1092](1092-a-change-the-host-has-not-taken-is-kept.md) has the page keep what the host has not taken, and send it later.
The audit showed, each by a script, that what came later could do harm. A shortcut set in a page that had not heard from
the host was held as the whole list of shortcuts, and undid those set meanwhile on another device. A setting changed as
Kuraa started was read with this device's exceptions laid over it, and held as if they were your default, so they became
every device's. A list emptied on a new device took away the one on your others. And some changes held were dropped
without a word: where the host was busy, or the access code was new.

## What it decides for your settings

1. **A change is its steps**: each one thing set or taken away, by where it is (a shortcut, a format, one setting of a
   component), with what was there before. The page holds steps, and the host makes them over what it keeps, so a list is
   never replaced by the copy of it some page had. Your name, your theme and the workspaces' order change whole, as each
   is one thing. *Built* (`you-steps.ts` in core-routes, for both sides).
2. **A step that comes late is taken unless its own place was changed since.** The host dates a list whole, so where the
   list was set since, the step is taken only if its own place is as it was. *Built* (`stepYou`).
3. **A change says how long ago it was made, not when.** The page's clock and the host's may differ, and the host dates
   it by its own. *Built* (`ago`, in place of 1092's `at`).
4. **Until the host has said, a component's settings are set as they are read**: an exception of this device, or of a
   workspace, stays one (0669). *Built.*
5. **While your settings are awaited (1018), one value is the later word, and nothing else.** A list, a map or your name
   made on a device that knows none of yours, or a list taken away there, is taken only where yours is as that device had
   it. What was changed while they were still known there is held in full. *Built.*
6. **A change is let go of only where asking again cannot help** (too large, or not a setting), and then the page says so
   and shows what the host has. Busy, shut, only read or an old access code: it stays held. A component's settings too
   large to keep are refused, where they were passed over in silence. *Built.*
7. **The page asks again by itself while the host has not said, or has not taken a change**, after a second, then waiting
   twice as long each time, half a minute at the most. Before, only a workspace's feed told it to, and a new device has
   none open. *Built.*
8. **What is held is one host's**, told apart by its address and not by the access code. Another host is sent none of it,
   and it is kept for the first. It is held before the page knows whose the host is, too. *Built.*
9. **What a store put aside had is filled in as set when the last of it was**, not as set now, so that what was changed
   while yours were awaited is later. *Built.*
10. **Settings kept here and shut for a moment are said as not open yet** (503), never as kept nowhere; on a server device
    whose source cannot be asked, too. *Built.*

## And for packing by weight (1088)

11. **An object whose file is cut short is left out and named, and the others are packed.** One such object stopped every
    packing. Where the git program stops at one, Kuraa's own packing goes on. *Built.*
12. **An object of more than 16 MB is left loose, and out of the weight.** Packing one took three times its size in
    memory, and held up the thread's other work. Housekeeping by number (0256) still packs it. *Built.*
13. **What libgit2 leaves of a pack it was stopped at is taken away after a day**, as git's is. *Built.*
14. **What is said on libgit2's threads is in the device's log.** *Built.*

## Later

- Two devices that each change your shortcuts (or another setting dated whole) while apart still keep only the later
  one's when their settings meet: the file dates the list, not each entry. *Done in [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md).*
- What the audit found that costs time and loses nothing: a look at every loose object each time housekeeping is asked
  for, and many packs gathered at once in a single call. *Done in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*
