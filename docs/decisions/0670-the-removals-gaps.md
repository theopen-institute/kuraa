---
status: done
area: people
changes: [0072, 0659]
---
# 0670 · The removals' gaps

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0799](0799-a-device-held-back-under-load.md), [0916](0916-the-removal-carries-the-secret.md) and [1058](1058-what-only-fraud-asked-for-taken-out.md).
<!-- /made -->

> Amends [0659](0659-links-after-a-removal.md), whose "What this leaves" these are, and
> [0072](0072-ranks-devices-and-changes-not-kept.md)'s removals; corrects [0050](0050-networking-review.md)'s weekly
> topics.

**Status: found in a review of the keys (2026-12-12), fix asked for by the owner ("Do 1"); built.**

## Where it stood

1. **A device taken out welcoming a device joining.** A device taken out after a link was made holds the link's record
   and the records of before, which show it in. A device joining by that link could take its welcome: it started from
   that device's copy and gave it its first work.
2. **Someone leaving.** A person taking themselves out made no new secret: their own device makes it, but is out by
   then, and the secret it makes counts for nothing. Their devices kept the secret, and could still find the others.
3. **A lost computer's link.** A person removing their own lost computer revokes, on record, the link it joined by
   (0659), but only an admin may unlink it in the policy, and they need not be one: whoever holds the link could still
   be let in by it, with a join that counts.

## What is decided

1. **A welcome from a device other than the link's maker or a server is held back.** The device joining starts from
   its copy as before, but gives it nothing of its own (nothing fetched from it, no room edits, not told where its
   branches are) until another device of the workspace shows it is in still: a device not held back, whose records
   this one now holds the same of. Then it is told what it missed; or, out, it was let go of already, and the log says
   so. Held back across restarts (`held-back.json`). The link's maker made the link, so it is in; a server's welcome is
   checked already (0099).
2. **Someone leaving: the first member still in to see it makes the secret anew**, unless one was made since by a
   device still in. Not where another took them out (their device made it), nor where they are in again.
3. **The link a lost computer joined by is unlinked by an admin's device**, seeing it revoked on record and the key that
   joined by it cut: no notice, nothing for the admin to do.

## What this leaves

- A device joining that meets no one but the device that let it in, the link's maker not, gives it nothing until it
  does: its work waits on this computer, not lost.
- What it did not send while held back is sent as each part goes on: branches at once (where they are), rooms by the
  next edit or exchange.
- **The weekly topics hide less than 0050 said.** A workspace's devices announce themselves under a topic from its
  secret that changes each week, but each under its own device key, which does not; and a device answers anyone who
  calls it with its workspace's ID. Whoever runs part of the DHT can tell which devices belong together over time. Left:
  a device key per week would change how members know each other, for a small gain. Known limits says so.
