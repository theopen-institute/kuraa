---
status: done
area: sync
changes: [0050, 0099, 0515]
---
# 0518 · A join copied from another device, and the words' handover said

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0846](0846-a-copy-holds-the-workspaces-history.md).
<!-- /made -->

> Asked by the owner (2026-12-08), of someone joining by three words whose join stalled while the dialog said *"Done:
> the other computer has it"*: *"Yes, do that. Also provide more striking visual feedback to the computer providing
> the words that the link has been made."*

**Status: built.** It changes how a join makes its first copy ([0050](0050-networking-review.md)'s
join, [0099](0099-servers.md)'s check of a server's copy unchanged) and what the invite dialog says once its words
are used ([0515](0515-invite-words-at-once.md)).

## What happened

Two devices let the joining one in, as any device of the workspace may: the one that made the link and another. The
join took the first welcome, *wittgenstein*'s, and copied from it alone; that copy broke off ("the stream ended before
its frame"), the join gave up and removed its folder. The device that made the link, ready to copy from, was never
tried. Meanwhile the words' dialog said *Done*, which meant only that the link had crossed.

## What changes

- **A first copy from another device when one stops.** Every device that lets the joining one in is kept, in the order
  they do. The first copy comes from the first; if it stops (or a server's copy is refused, 0099), from the next that
  let it in, then from any device of the workspace connected to it as a member (judged as a server's if the records
  say it is no person's), then, none there, from one that lets it in within 20 seconds. None coming, those that failed
  are tried once more, a second apart: a copy cut short by a moment's trouble, with one device to copy from. The last
  failure is what the join says. `copyFromAny` and `Arrivals` in `join.ts`.
- **The words' handover said plainly.** Once the words are used, the invite dialog shows in their place a tinted panel
  with a large tick: *They have the link*, *Their computer is joining the workspace now: it is let in, then copies
  it.* Once the link's record says whom it let in (for a link for anyone, someone other than before), *Chester is in*,
  *Their computer was let in, and is copying the workspace. It opens there once copied.* The tick pops in at each step
  (not with reduced motion). A link for anyone offers *Words for someone else*. Other pairing codes (an identity, a
  device) still say *Done*.

## Why

A join depended on one device's copy when several had answered, and one of them had made the link. The inviting
computer can know when the words were taken and when the link let someone in, not when their copy is done, so it says
those two, and that the copy goes on there.
