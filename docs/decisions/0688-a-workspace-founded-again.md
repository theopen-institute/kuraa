---
status: done
area: people
---
# 0688 · A workspace founded again

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0738](0738-a-lost-identity-succeeded.md), [0753](0753-recovery-made-simple.md), [0919](0919-the-reactions-in-one-place.md), [1069](1069-a-fork-is-a-workspace-of-its-own.md) and [1075](1075-a-claim-joined-beside-the-copy-here.md).
<!-- /made -->

> Follows [0686](0686-a-new-identity-takes-a-lost-ones-place.md) (a new identity takes a lost one's place, for people
> other than the owner). Builds on [0138](0138-a-blocked-computer-starts-afresh.md) (a copy starts afresh) and
> [0070](0070-an-owner.md) (the owner).

**Status: built.** Asked for by the owner (2026-12-12): an owner who lost their identity cannot be given their place
back by anyone, as only the owner gives the owner's role (0070). The owner chose founding the workspace again, with
the old roles and settings carried over and each member deciding for themselves whether to follow: no votes or waiting
periods in the core. Of two ways for a member's copy to move across, a new workspace ID joined as a second copy, or the
same ID converted in place, the owner chose **in place**: a second copy sharing the workspace's ID and the person's
signing key would sync with the old one, and a new ID would lose rules on private files no one coming over knows the
name of (they are hashed with the ID).

## What changed

- **Found again…** (Workspace settings, beside Leave this workspace…), for anyone in the workspace but its owner, asked
  first. Their device:
  1. keeps the places to give back: every group's people (and groups) and roles, the owner's place given to them;
  2. leaves the workspace (a `revoke` of themselves, on record; the secret is not made anew): its devices hold this
     one out from then on, and take nothing it says;
  3. begins again in place as 0138's start afresh does: the same workspace ID, a new secret and base, a new genesis
     naming them its owner, its permissions and spaces as they were, the old owner's place theirs wherever one named
     them.
  No one else is in it yet, so nothing passes between the old workspace and the new: a device still in the old one is
  a stranger to the new one.
- **Continuing there.** The founder sends invite links as usual. Opening one in **Add a workspace… › Join from an invite
  link** on a computer that has a copy of the workspace, under another genesis, asks *Continue there?* (the hub answers
  409 with `foundedAgain`, the copy's name; joined again with `goOn`). If yes, that copy:
  1. leaves the old workspace (on record, so those who stay see who went);
  2. lets go of its policy, links, secrets and base, keeping its files, history and who signs with which key
     (`Identity.leaveFor`), and pins the new genesis;
  3. is let in by the link where it is (`joinWorkspace`'s `inPlace`: nothing copied or checked out) and syncs as the
     new workspace's.
  The old workspace's owner is not offered it: it was founded again without them.
- **Places given back as each comes.** The founder's device gives each person who joins their old groups and roles
  (never less than they have), and groups their places in groups, then forgets them (`founded-again.json` in the
  device's state). It does so whenever records come, as the owner (only the owner makes admins).

## Not decided

- **Telling those who stay.** The old workspace shows only that the founder and each who followed left. A notice there,
  with the link, would need the founder's word to reach them before they hold its device out. Built in
  [0689](0689-continuity-carried-further.md), which also replaced `founded-again.json` with a record. *Done in [0689](0689-continuity-carried-further.md).*
- **Places given back while the founder is away.** Only the founder's device keeps them; another device of theirs, or
  an admin, could. 0689: any admin gives what it may. *Done in [0689](0689-continuity-carried-further.md).*
- **A recognised founder.** Who founded it again is said by the link alone: each member judges whom they trust, as they
  do any invite. *Decided against: each member judges whom they trust, as with any invite.*
