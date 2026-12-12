# 0676 · Every open link closed on a removal

> Changes [0659](0659-links-after-a-removal.md), which closed only the link the person taken out joined by, and extends
> [0670](0670-the-removals-gaps.md)'s leaving and lost computer.

**Status: asked for by the owner (2026-12-12), after the review of the keys ("yes, add closing the old links on any
removal"); built.**

## Where it stood

When someone was taken out, or a computer removed, the link for anyone they had joined by was revoked (0659). Every
other link for anyone stayed open, and the log said so. But the person taken out may hold any of them: one forwarded to
them, one in a shared chat, one they saw made. They also know each open link's topic, which every member announces. By
any of those links they could come back, from a new device or as someone new. Someone leaving on their own, and a
computer revoked as lost, closed nothing at all beyond that one link.

## What is decided

**Every invite link still open is closed whenever someone is taken out of the workspace**: for anyone, and for one
person or a server where not yet used. That covers
removing a computer, removing a person, a person leaving on their own, and a computer revoked as lost or stolen. Each
link is revoked on record, so no device lets anyone in by it, and unlinked in the policy where this device's person may
(an admin of the link's group), so a join by it counts for no one.

- **Who does it.** The device removing a computer or a person closes them as it does. For someone leaving, their own
  device is out by then and what it revokes counts for nothing, so the first device still in to see the leaving closes
  them (`leftHere`, as 0670 has it make the secret anew); for a lost computer, the first device to see the revocation
  (`lostHere`).
- **Which links.** Every link a member made (its record) and every link for anyone a join in the policy names, unless
  already revoked, unlinked, used up or expired. A server not yet paired by its link needs a new one, as a person does.
- **Only links made before the removal.** A device looks at a leaving or a lost computer again after each restart; it
  closes only links made by the removal's time, so a link made since stays open.
- **Whoever was sent a link and has not joined yet needs a new one.** The log says how many were closed, and Invite links
  lists them as revoked.

## Why

A link for anyone is a key to the workspace held by whoever has its words. The person taken out cannot be shown to lack
them, so the only safe link after a removal is a new one. Removals are rare, and making a new link costs a moment; a
person let back in unseen costs far more.

## Not done

- **Asking first.** The app does not ask whether to keep some links open: a link kept open is the gap this closes.
- **Telling those sent a link.** Kuraa does not know who was sent which link; the person who sent it does, and sends a
  new one.
