---
status: done
area: people
changes: [0071, 0112, 0121]
---
# 0711 · Only those who may invite let people in

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md), [0883](0883-a-device-in-already-let-in-by-a-link.md), [1012](1012-the-policy-reviewed-settled-work-judged-once.md) and [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md).
<!-- /made -->

> Changes [0071](0071-network-review.md) and [0121](0121-server-review.md), whose admit, by any
> device in the workspace, made a join by a link count; and [0112](0112-server-hardening.md), whose servers let in by a
> link for one person, which stays.

**Status: asked for by the owner (2026-12-13), item 3.2 of the identity review after
[0708](0708-four-holes-in-the-identity-closed.md); built. Rules 22, protocol 22.**

## What was there

Joining by an invite link takes two steps. A device in the workspace checks the link (signed, not revoked or used,
its grant an admin's, and not expired by its own clock), lets its holder in, and says so in the policy (`admit`); then
the holder's `join`, carrying the link's grant, counts. Any device of anyone in the workspace could do the first step.

The policy reads no clock (devices whose clocks differ would reach different policies), so no rule can check a link's
expiry: it trusted the admit. A member holding an expired link of an admin's, with a modified Kuraa or a clock set
back, could still let people in by it, until an admin's device unlinked it (an hour after it expired, and only a link
that device made, or a link for anyone someone had joined by). A link for one person whose maker's computer was gone
might never be unlinked.

## What is decided

1. **A join counts only where whoever let its holder in could have made the link** (rules 22, `ADMIT_RULES`): an
   admin of the link's group (of the workspace, for a link into it), the owner for a link that makes admins or one for
   a server, or a server, by a link for one person (as since 0112). Judged as they are at the join, in the order: an
   admin made a member before it lets no one in. A link's expiry stays the clock of whoever lets someone in; it is
   trusted only to those who could make a new link anyway, so lying about it gains them nothing. *Built.*
2. **Others' devices leave it to theirs.** A device of someone else answers a device joining by a link that it is not
   theirs to let it in (`NOT_MINE_TO_LET_IN`), and the joining device waits on, for the time a join waits (two
   minutes), for one that is; if none comes, it says that none of the devices of someone who may invite people was
   online. Under older rules nothing changes. *Built.*
3. **Rules 22, protocol 22.** The owner's device raises a workspace to the rules it knows, as before; a device of
   protocol 21 or older then no longer syncs there, as it would judge joins otherwise. *Built.*

## What it costs

Joining by a link needs a device of an admin (or the owner, or the workspace's server for a link for one person)
online. Before, any member's could let someone in, so a link sent by an admin who then went away still worked while
anyone else was online. A workspace with a server keeps that for links for one person; a link for anyone needs an
admin's device.

## Known limits

- **An admin's clock is still trusted.** An admin with a modified Kuraa can let people in by their own expired link;
  they could make a new one anyway.
- **Unlinking stays as it was** (0121): expired links are still unlinked an hour after, by the device that made them.
- **Only where a workspace is past rules 16.** The owner's device raises a workspace to 17 and beyond (0702's break)
  only once every device in it has its person's statement; a workspace with a device vouched for the old way, not yet
  confirmed in Settings › You, stays at 16, where any member's device still lets people in.
- **Tested in the rules and in the device's answer, not end to end.** A joining device waiting on past a device that
  leaves it to others is not tried by a test: the network tests' devices have no statements, so their workspaces stay
  at rules 16.
