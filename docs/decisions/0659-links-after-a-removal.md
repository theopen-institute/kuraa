---
status: done
area: people
changes: [0050, 0072, 0121]
---
# 0659 · Links after a removal

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0670](0670-the-removals-gaps.md), [0916](0916-the-removal-carries-the-secret.md) and [0971](0971-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md).
<!-- /made -->

> Amends [0050](0050-networking-review.md)'s link topics,
> [0072](0072-ranks-devices-and-changes-not-kept.md)'s removals and [0121](0121-server-review.md)'s links of their own key;
> follows [0654](0654-a-link-shown-from-the-device-that-holds-it.md), whose "Not decided" these are.

**Status: found in a review of the keys (2026-12-12), fix asked for by the owner ("start fixes 1 and 2"); built.**

## Where it stood

A person or a computer taken out of a workspace is out, and the workspace's secret is made anew, so the device taken
out can no longer find the others (0050, 0072). But three ways back were left open.

1. **The link they joined by.** A link for anyone lets in whoever holds it, and a device that joined by one keeps it
   whole (0121: its key's secret half too, to show it again to members that have not heard of it). Taking someone out
   unlinked nothing. A person taken out joined again by the same link from a new device, or as someone new; a computer
   taken out (lost, stolen) joined as a new identity by the link it joined by. Any member's device let them in by it,
   and welcomed them with the new secret.
2. **A device taken out welcoming a device joining.** A device joining takes a welcome from any device the records it
   is sent show to be in, and checks the secret it is given only where a server gives it. A device taken out sends the
   records it had before, which show it in, and the secret of before. Where it came by the topic of a link made after
   it was taken out, the device joining started from it.
3. **A link for one person, raced.** Two devices holding it, at two members at once, are both let in before either's
   use of it reaches the other. The policy keeps the first join in its order and refuses the other (linkUsed), so that
   device is out; but it has the secret, and nothing makes it anew.

And a device taken out of a workspace with no policy yet still had the links it made announced by the others.

## What is decided

1. **Taking someone out revokes the links for anyone they joined by**, as the joins in the policy say: on record, so no
   device lets anyone in by them, and unlinked in the policy where the device taking them out may (an admin of the
   link's group), so a join by one counts for no one, whoever holds it. For a person taken out by another (not one
   leaving: theirs stays, for whoever else they shared it with), a computer removed, and a key revoked as lost (by the
   first device to see it). Unlinking is an admin's act every device already judges: no new rules. A link for anyone
   is often shared with several: they are given a new one. Links for one person are used up already.
2. **The links for anyone still open are said in the log** as someone is taken out: whoever was taken out may hold one,
   or be sent one again, and join by it; revoking them is the admin's choice (Invite links).
3. **A device joining takes a welcome only from a device holding the link it joins by**: the record of it, signed by
   the device that made it, among the records the welcome brings. Every member has it (they announce the link's topic
   from it), and the link's maker made it. A device taken out before the link was made has none.
4. **A link for one person, raced: the device that let in the loser makes the secret anew.** It said so in the
   policy (admit), and gave it the secret: once the loser's join is refused as linkUsed, and its person is not in by
   another, it makes the secret anew, unless one was made since that join. The new secret reaches no device out.
5. **Links announced are those of devices in**, with a policy or without (a device out's own link lets no one in
   already: its maker is not a member).
6. **Letting a device in by a link is one step of the admission's** (`Admission.byLink`): the link checked, its holder
   shown to be the device on the connection (0654), the device let in, the link used up, the admit said.

## What this leaves

- A device taken out still welcomes a device joining by a link made **before** it was taken out (it holds its record,
  and may know its topic): the device joining starts from its copy, with the secret of before, until it meets a member,
  from whose records it takes the secret now and the device out. Telling them apart needs a word from a member, which a
  device joining has not yet.
- A person taken out who holds another link for anyone, or is sent one, joins by it: said in the log, not revoked.
  A person removing their own lost computer, not an admin, revokes the link on record but cannot unlink it.
- A raced link for one person still lets both devices in for a moment; which one is in is the policy's order, and may
  be the one the link was not meant for. Stopping it needs the devices to agree before letting anyone in.
