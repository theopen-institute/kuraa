---
status: done
area: sync
changes: [0756, 0769, 0803]
---
# 0815 · Partial clone's list kept whole

**Status: asked for by the owner (2026-12-15), the third phase of the fixes 0809 and 0814 began; built.** The review of
where Kuraa could lose or damage work (0809) found two weaknesses in what a device that lets past versions go (0756,
0769; experimental since 0803) keeps of them: the list of what it let go of, and the drops that act on it. Neither
loses a version from every device (a whole copy holds each), but either could leave this device unable to read one,
or, the list unreadable, any file at all.

## Decided

1. **The list written as the host writes every file whole, the one before kept** (built). The list of versions let go
   of (`let-go.json`) and of those opened lately were written aside and renamed, never synced: a power cut could leave
   either empty or cut short, and the list must be on the disk before versions are dropped for it. Now both are written
   by `writeAtomic`; and the list of what was let go of keeps itself as it was before its last change (`.last`, a link
   to it), read where the list cannot be. Where neither can be, it is set aside and none is read: the versions it named
   cannot be read here (whole copies hold them), the rest of the workspace can. Before, an unreadable list made every
   read of the workspace fail.
2. **A version opened meanwhile is never dropped** (built). A round of letting go looks for what to drop, then waits for
   the host's turn (0804), and dropped what it had found; a version opened in between (fetched back, written, taken off
   the list) was dropped as it came, and, no longer listed, could not be fetched again when next opened. Now the round
   drops, in its turn, only what the list still names and was not opened lately; opening a version marks it opened
   before writing it, and, should a round that looked first have dropped it, writes it again. A snapshot that carried
   versions let go of (0769) lets go again only of those still on the list.

## Not decided

- When letting past versions go stops being experimental (0803's *Not decided*). *Settled with 0803's (owner, 2026-12-15):
  experimental for some time yet.*
