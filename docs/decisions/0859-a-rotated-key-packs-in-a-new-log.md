---
status: done
area: sync
changes: [0073, 0830]
---
# 0859 · A rotated key packs in a new log

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0868](0868-sealed-packs-on-refs-of-their-own.md).
<!-- /made -->

> Seen by the owner (2026-12-16), on 0.32.4, which has 0849: a sealed workspace's server said in red, again and again,
> *Has not taken in your latest work since 08:31 PM*. This time it was true. The server's own state showed it carrying
> the one pack log of the owner's computer that was bound to its signing key now, and none of the four bound to the key
> that the rotation of the owner's recovery key had cut the night before.

**Status: built.** A device binds its pack log of a space to its signing key once, as it begins the log (0073, step
3a), and went on appending to it after that key was cut: revoked in a rotation of its person's recovery key (0806), or
left behind in a recovery (0830). Everyone else judges a log by the key it is bound to:

- a **carrier** keeps only a log bound to a key that is a reader's now (0830), so it refused the log, and let go of the
  one it had (a week after it was cut, UNREAD_GRACE_MS);
- a **reader** takes a log bound to a key that was a reader's (0830, `signerReads`), but judges each commit in it by the
  key's cut (cuts.ts), so it brings in nothing written after the rotation.

So after a rotation, nothing a device wrote in a sealed workspace reached anyone except by a direct link, and its
servers held none of it, though they were up to date and said so.

## What changes

1. **A device whose log is bound to a signing key it has no more begins a new log**, bound to its key now, at its next
   pack. The new log is begun as any log is: on what the device has taken of the space from others' logs, or with a
   snapshot (0757). It has a name of its own in the device's store (`packs/<space>/<key>`, kept as `named`). The old log
   is remembered as the device's own (`former`, the last eight), so the device never takes it in as another's when a
   carrier or a reader says it. A past version it let go of into the old log (0756) is still read from there, by the
   log's key. **Built.**
2. **A carrier keeps a log it already carries once its key is cut**, while that key's person still reads the space, as
   readers read such a log (0830). It still takes a new log only where it is bound to a reader's key now. So what a
   device wrote before its key was cut stays on its carriers, where a recovery finds it (0830, step 5), instead of
   going a week after the cut. **Built.**

The test is in `sealed-pack-log.test.ts`: a reader's key is rotated, its next pack goes to a new log bound to its new
key, a carrier carries the new log whole and keeps the old one, the other reader takes the new work in, and the device
takes none of its old log in as another's.

## What does not change

- What a carrier opens: nothing. Its budget (CARRY_MOST) counts a key's logs, so the new log and the old one are
  counted apart.
- How readers judge a log, and the commits in it, by its key and its cut (0830).
- A device whose key has not changed appends to its log as before.

## Later

- The old log stays in the device's own store, and on its carriers, while its person reads the space. Let go of it
  once the new log's first snapshot is held by every carrier, and no past version the device let go of (0756) is read
  from it.
  *Done in [0868](0868-sealed-packs-on-refs-of-their-own.md) (step 7): a log goes once a chain holds its work.*
- The old log's blocks lent to carriers (0756, `lent`, `lentChecks`) are no longer audited once the device has moved to
  a new log. *Decided against: what the device needs of the old log is checked another way. Each past version it
  let go of into it is in its let-go list with that place and challenges of its own, asked of the carriers by the
  version audit whatever log the place is in (letGo.ts, `audit`), and read back from the old log by its binding
  (`versionFrom`), also once past versions are kept again; tried by a test (sealed-pack-log.test.ts: the carrier
  proves the same blocks after the rotation, and the device reads the version from the old log). The rest of the old
  log's lent blocks hold commits that are in git on this device and on every reader; only a device with past versions
  fetched when opened (experimental) lends any.*
