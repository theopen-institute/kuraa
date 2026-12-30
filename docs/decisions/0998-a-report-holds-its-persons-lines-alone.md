---
status: done
area: apps
changes: [0936]
---
# 0998 · A report holds its person's lines alone, on a device several people use

> Carries out an item [0936](0936-reports-of-what-went-wrong.md) left for later: on a device several people use
> ([0402](0402-signing-out-of-a-device.md), [0479](0479-several-people-signed-in-at-once.md)), a report held the one log
> the device keeps, so the others' lines too.

**Status: built (2026-12-21).**

## Where it stood

A device keeps one log for everyone on it (the desktop app's `kuraa.log`, a phone's `host.log`), and every person's hub
writes to it. A hub's lines are tagged: `[<workspace id>]` for a workspace's, `[your settings, <folder>]` for its
person's settings (0747), none for the hub's own. A report (0936) took the log's end as it was, so Grace's report held
what Ada's workspaces and settings said: their names, folders and devices.

## What is decided

1. **On a device that keeps more than one person, a report leaves out the other people's lines.** A line is someone
   else's where it has, in brackets, the id of a workspace another person lists and the reporting person does not; or
   settings named as not the reporting person's (`your settings, <another folder>`); or where it names the folder of
   another's workspace. A line that goes on the one before (a stack) goes with it.
2. **What is kept**: the reporting person's lines, and the device's own: its app's (`[desktop]`, `[kuraa]`) and a hub's
   untagged lines that name no other person's workspace. These say how the device is, not what anyone wrote.
3. **Told apart by the workspaces' lists**, the device's people's, read as the report is made: a workspace the reporting
   person lists is theirs, even where another lists one by the same id. Settings tagged `your settings` alone are the
   device's first person's (before 0705 gave them a folder of their own), so theirs alone.
4. **The failed joins' reports** ([0996](0996-a-joins-wait-and-its-report.md)) are kept by the process, every hub's in it,
   not by person: on a device others use too, a report holds none of them. Their lines in the log stay as above.
5. **On a device with one person, nothing changes.** Nor does anything for the page's console, which is its person's.

## Why so

The tags are already on every line a hub writes, so nothing new is written to the log, and the rule is one that can be
read in it. A line no tag marks as another's is kept: the device's lines are most of what finds a fault, and they name
no one's work.

## Not decided

- A workspace another person has let go of (or failed to join) is on no one's list, so its lines, still in the log, are
  not told apart. Its id would need to be kept somewhere; not done while a device's people are its owner's colleagues.
  *Known limit.*
