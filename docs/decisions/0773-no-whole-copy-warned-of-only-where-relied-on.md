---
status: done
area: sync
changes: [0756, 0771]
---
# 0773 · No whole copy warned of only where one is relied on

**Status: built.**

> The owner (2026-12-14), of [0771](0771-one-whole-copy-not-warned-of.md)'s *Later*: *"do the no-whole-copy fix too"*.

## Decided

**A workspace's Health says no whole copy is known only where some device of it has let past versions go**, and so
relies on one. Before, it said so wherever no device was known to keep the whole history: where every device was set to
fetch past versions when opened, it was failing though nothing had been let go of (a device with no whole copy in reach
keeps its versions, [0756](0756-past-versions-of-large-files-fetched-when-opened.md) *Whole copies* 2).

- **Each device says it let past versions go** (the offer `letGo`, beside `keep`,
  [0368](0368-work-sent-to-a-device-that-can-do-it.md)), as long as its list of versions let go of holds any, and says
  it no more once they are all back. Its list tells it as it comes to hold some, or none.
- **Health counts them** (`relying`: this device by its list, the others by what they last said), and the line is
  failing only where that is more than none. Its words say what has happened: devices let versions go, and fetch them
  back from any device that still has them.
- **Blocks of a sealed log lent to a carrier** (0073 step 8) are not counted apart: a device lends them as it lets the
  versions in them go, so its list says it.
- A device of an earlier version does not say `letGo`; it is counted from when it updates. Nothing is carried.
