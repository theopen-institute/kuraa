---
status: done
area: people
changes: [0686, 0688, 0689, 0696, 0736]
---
# 0738 · A lost identity succeeded by a new one

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0740](0740-lost-identity-tidied.md), [0752](0752-a-new-identity-made-in-place-of-a-lost-one.md), [0753](0753-recovery-made-simple.md), [0862](0862-an-owner-who-lost-everything-and-what-comes-back.md), [0919](0919-the-reactions-in-one-place.md) and [1003](1003-an-identity-retired-into-another.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-13); built.** It brings 0686, 0688 and 0689 together into one answer, and makes
it shorter for each case.

The owner: *"The correct solution to a lost identity is to create a new identity and to have the workspace recognize
it as the successor of a previous identity."* No voting, no waiting periods, and as little code as can be. For the
owner's place, no successor named in advance: *"The owner refounds, and people follow (or choose not to)"*, and
*"if users don't trust the new owner identity, their option is to fork and become owner themselves of a different
version of the same workspace."*

## What was there

Someone who lost their identity and its recovery key made a new one, and then, in each workspace:

- as a member, was invited again by an ordinary link, said whom they had been (0689's claim), and waited for an admin
  to give them the old place (0686): two acts of the admin's and one of theirs;
- as the owner, could do nothing: only a member could found the workspace again (0688), taking the owner's place
  themselves, as the owner's new identity was in no workspace and Found again… was for those in it;
- as the owner of a workspace with no one else in it, could do nothing at all: there was no member to found it.

## What is decided

One rule for each kind of place. The person makes a new identity as anyone does (signing out, then the welcome), and
then:

- **The owner's place: the new identity founds the workspace again**, from a copy of it: the folder on any computer
  where it signs in, or a backup. **Found again… is for anyone with a copy but its owner** (0688 kept it to those in
  the workspace): its new beginning names them owner in the owner's place, with its groups, permissions and spaces as
  they were. Those in it are given back their places as they come by the founder's link, each choosing whether to
  continue there (0688, 0689); **whoever does not trust the new owner founds it again themselves**, from their own
  copy, a version of their own. A workspace owned alone is the same with no one to follow.
  - Opening such a folder (Add a workspace › An existing folder: a copy of a workspace this identity is not in, 0696)
    offers **Found it again** beside **Open as my own**: the copy becomes this device's (0696's `device`: its device
    key and what was that device's let go of, its workspace kept), then is founded again at once.
  - A founder not in the workspace has nothing to leave, and its `founded` record (0689) reaches no one in the old one;
    it is made all the same, as the copy goes on with it under the new genesis, keeping the places to give back.
  - Anyone with a copy could found it again before too, as a workspace of their own (0138, 0696's `own`); this keeps
    its ID, so the others can continue there. No one is moved by it: each decides by the link they are sent.
- **A member's place: the admin invites the new identity in the old one's place.** On the lost identity's page under
  People, **Invite back in their place…** makes a link for one person. Whoever joins by it is given the lost
  identity's place as their join counts, by the admin's device that made it (0686's operations: groups, roles,
  permissions, spaces; the old identity taken out, `continues` said). The admin decides as they send the link, as with
  any invite: no claim, and nothing more to approve. Who may is as 0686 has it: an admin, the owner for someone who has
  been an admin, never the owner's place.
  - The place is the link's on the device that made it (its issued list), never in the link: nothing travels, no record
    or rule is new, and older devices see an ordinary join and an ordinary recognition.
  - The claim (0689) stays, for someone who came by an ordinary link.
- **Settings › You says what to do**, under *Lost a device, or someone has your identity?*: without the recovery key,
  sign out and make a new identity; found again the workspaces you owned by opening their folders; ask an admin of the
  others to invite you back in your place.
- **0736's message for a workspace owned alone** said no one could give a lost identity's place there: it says now that
  a new identity founds it again.

## Steps

1. Found again… for anyone with a copy but its owner; a copied folder opened as founded again. *Built.*
2. Invite back in their place: a link for one person that gives the lost identity's place as its join counts. *Built.*
3. Settings › You's words for a lost identity, and 0736's message. *Built.*

## Not decided

- **Your own things**: your settings, workspace list, credentials and servers are your identity's, and a new identity
  starts without them. A device that still has the old identity's could copy them across. *Settled by
  [0752](0752-a-new-identity-made-in-place-of-a-lost-one.md): settings, themes and credentials carried over; servers
  paired again; the workspace list shown, each with what to do.*
- **A copy for an owner who has none**: an owner who lost every device and has no backup cannot found again; a member
  who founds it in their place may give them the owner's place once they are in (the `owner` operation). *Settled by
  [0862](0862-an-owner-who-lost-everything-and-what-comes-back.md): the claim, made in their place, handed back to their
  new identity by a link for one person, which gives the places kept for them and the owner's role as they join.*
