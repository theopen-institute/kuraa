---
status: done
area: sync
changes: [0756, 0744]
---
# 0771 · One whole copy not warned of

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0773](0773-no-whole-copy-warned-of-only-where-relied-on.md) and [0876](0876-the-invite-and-move-pages-say-less.md).
<!-- /made -->

**Status: built.**

> The owner (2026-12-14), of Health's *"Only this device keeps the whole history of this workspace. If it is lost, the
> past versions of large files that the other devices let go of are lost with it."* in a workspace of their own: *"This
> warning is a bit ridiculous in a single-user workspace. I'm not sure it's ever really useful, is it?"*

## Decided

**A workspace with one whole copy, while it has other devices, is no longer a warning in its Health.** The line went by
the settings alone: it showed whether or not any other device had let a version go, and in a workspace with no large
files at all. What it said is true of any device without a backup, and nothing in Health was the owner's to do about it.
So it was a standing amber line where nothing had gone wrong.

- **Where the whole history is kept is said quietly instead**, in the all-well line: *whole history kept on this
  device*, or on the devices that keep it, where the workspace has other devices. Information, not a warning.
- **Kept as they were**: no whole copy known (failing), a whole copy that answered wrongly or not at all, and what
  could not be fetched back. Those say something that happened.
- [0756](0756-past-versions-of-large-files-fetched-when-opened.md) *Whole copies* 9 changed: one whole copy is no
  longer a warning.

## Later

- **No whole copy, only where a device let something go.** The failing line shows too where every device is set to
  fetch when opened and none has let anything go (a device with no whole copy in reach keeps its versions). It would
  say something only once a device has let a version go, which each device would then have to say of itself. *Done in
  [0773](0773-no-whole-copy-warned-of-only-where-relied-on.md).*
