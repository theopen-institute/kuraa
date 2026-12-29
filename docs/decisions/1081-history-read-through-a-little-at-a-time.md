---
status: done
area: sync
changes: [0826, 0868]
---
# 1081 · A device's history read through a little at a time, and all at once only where its disk is in doubt

**Status: done (2026-12-28).** Untried on a phone: how long a pass takes there is said in its log as each ends.

## Why

A device checks its own copy of a workspace's history ([0826](0826-history-checked-and-mended.md)) and the
sealed copies it keeps ([0868](0868-sealed-packs-on-refs-of-their-own.md), *Damage looked for, and mended*): lightly each
day, every object looked for, and in full once a week, every object read and checked against its id. The owner
(2026-12-28) did not want a thing done by the calendar, and asked whether every device need do it.

What is read is checked as it is read: libgit2 checks an object against its id, a pack is checked as it is taken in, and
a sealed copy that cannot be read when asked for is looked over at once. So damage in anything used shows itself. The
week's reading was only for what nothing reads, and it read all of it in one go, on a day set by the last time, however
large the workspace and whatever the device was doing.

## What it decides

1. **Everything is read at once only where something happened to the disk.** The history is then *in doubt*, which is
   kept (`history-checked.json`, `doubt`) until a check in full has run; the next check is in full, and mends as before.
   What puts it in doubt:
   - **the computer went down, or was started again, with the workspace open**: the lock of the Kuraa that last held the
     folder (`host.lock`) is there still, written under another start of the computer. A Kuraa that was only killed, as
     a phone's is whenever its system wants the room, left its lock under this start, and what it had written the
     system kept: no doubt;
   - **the folder is a copy of what it was** (restored from a backup, copied to another disk): the folder of its objects
     has another number on the disk (its inode) than when it was last looked at. Moved on its own disk, it is the same;
   - **a check or a read found something**: a light check that mended a file, or found a problem it had not found
     before, goes on in full at once; an object the pass (2) could not read is checked in full a minute later. The
     sealed copies' own doubt is as it was (0868: one not readable as it is served).

   *Built.*
2. **Otherwise it is read through a little at a time.** Every object of the history's repository, then of the sealed
   repository, in the order of their ids, each read and checked against its id: at most 16 MiB a step, two minutes
   after Kuraa starts and every ten minutes after, going on from where the last step stopped, which is kept, so a pass
   goes on across starts. A pass ends when it ends, and the next begins a day after at the soonest. A step is small
   enough to need no quiet moment. *Built.*
3. **No step while saving battery** (the budget, [0389](0389-saving-battery-and-data.md)): Low Power Mode, or the person's
   own choice. On battery alone it goes on, as 0389 has it for everything else: a step is a tenth of a second or so of
   reading. *Built.*
4. **The pass only finds.** Mending is the check's, as before: what the pass cannot read puts the history in doubt (1),
   or, in the sealed repository, has it looked over. A check in full counts as a pass. *Built.*
5. **How long reading everything takes on a device is said as each pass ends**, in its log: `history read through: N
   objects, M MB, in T ms of reading since …`. This is the timing 0868's trial waits for on the phone; a check in full
   still says its own (`history checked in full: …`). *Built.*

The light check each day, and a minute after Kuraa starts, is as it was.

## What it costs

A phone opened for a minute at a time reads little: a pass there may take weeks, where the week's check took one
sitting. Meanwhile a damaged object nothing reads is not known of on that device. It is found the moment it is asked
for, and mended from another device then; it matters only where that phone holds the one copy, which is work made there
and not yet sent, read every day.

## Not decided

- Whether a phone's host, run in the background while it charges ([0400](0400-waking-a-phone-to-sync.md), A),
  should take steps one after another then, without the ten minutes between.

## Later

- **A device leaving out what another has read.** Devices already say which chains they hold; saying too "read
  through, sound, at this commit" would let a phone skip what a server or a computer read lately, and read in full only
  what it alone holds. A server can read without keys, as the ids are of the sealed bytes. A change of protocol; weighed
  once the phone's passes have been timed (5): where a pass there is seconds of reading, not worth it.
- A read that fails elsewhere in the host (a version opened, a pack made for another device) putting the history in
  doubt too: today it is found by the next day's light check, or the pass.
- A damaged object that no history reaches (left by a merge given up, say) is found by each pass, and each pass then
  checks in full, which finds nothing to mend: such objects taken out instead.
