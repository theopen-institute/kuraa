---
status: withdrawn
area: people
---
# 1003 · An identity retired into another

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [1010](1010-an-identity-retired-without-a-new-rule.md).
<!-- /made -->

**Status: withdrawn** (2026-12-22): built on a branch, paused by the owner as too much for the policy, and done without a
new rule by [1010](1010-an-identity-retired-without-a-new-rule.md). Asked by the owner (2026-12-21), from App Testing's *"Merge two identities?"*:
someone with two identities wants to retire one and have the other take it over, not keep both. 1002 answered that
nothing merges them, and that an admin of each workspace can give one's place to the other (0686, 0752). That is the
way for an identity that is *lost*, whose key can sign nothing; here both are alive, and the one retired can sign its
own handover. The owner: *"Write up the decision but don't build it yet."*

## What there is

- **A member's place passes only by an admin** (0686, 0738, 0752): *Invite back in their place…* or *Give them the
  place…*, on the lost identity's page. Spaces whose readers only their maker or the owner changes are left behind
  (`continuity.ts`, `spacesLeft`), as the admin cannot read them.
- **The owner's place passes by a handover** (`owner`), the giver's identity's own act (0979), final once a checkpoint
  places it (0942).
- **What is the person's own** (settings, themes, credentials) is carried to a new identity once, from a device that
  still has the old one (0752, `succession.ts`). Servers are paired again, devices added again.

## Decided

1. **Retire this identity…**, in Settings › You, beside Sign out…. The identity that takes over is chosen: one signed in
   on this device too (0479), else named by the four words it shows, as a device is added. Before anything is done, a
   list says what happens in each workspace (its place passes, it is owned and its owner's role passes, or the other is
   not in it and comes in by it) and what is carried. It is the retiring identity's act, confirmed as any of its acts is
   (0578: your computer remembers you), and made by its identity key, wherever that is kept (0454): a device with only
   a device key cannot retire it.
2. **Its place in each workspace passes by its own act: `succeed`**, a policy operation signed by the retiring
   identity, naming the one that takes over. Judged, it gives that identity exactly the retiring one's place: its role
   (the owner's too, as a handover gives it, and final as 0942 has it), its groups, and the permissions and spaces that
   name it; and takes the retiring one out, with no cutoff (the same person reads on: the spaces' keys stay, wrapped by
   the retiring device for the other's box key, as it can read them; nothing is left behind). It gives nothing the
   retiring identity did not have, and only once: after it, nothing signed by the retiring identity counts in that
   workspace.
   - **Where the other is in already**, the two places become one: the higher role of the two, and the groups,
     permissions and spaces of both.
   - **Where the other is not**, `succeed` lets it in as a link for one person would, made by the retiring identity:
     its devices join by it, into that place. No one else comes in by it, and the members are as many as before.
   - People shows the one who took over as *continues …*, as 0686's `continues` says it.
3. **What is the person's own is carried**, as 0752 carries it: settings, themes and credentials. Servers the retiring
   identity owns or administers are handed to the other, where the server lets (its owner's and admins' list, 0611); a
   server account of the retiring identity's is closed. Not carried: its devices, which are signed out with its keys
   deleted (0402, step 3), and offered to sign in as the other.
4. **The identity's own log says it is retired**: a `retired` record naming its successor, signed by the identity. From
   it, any device reading the log counts nothing the retiring identity signs after it, anywhere, so a device of its left
   somewhere cannot act for it; and its recovery key recovers nothing.
5. **Protocol 34, and nothing older synced with** (`PROTOCOL`, `MIN_PROTOCOL`). An older device reads `succeed` as no
   known operation and `retired` as unreadable: it would keep the retiring identity in, and the other out or as it was,
   so it reads another policy from the same records. Since 0712 a workspace is judged by one set of rules, so this
   cannot wait for an owner's `rules` as the earlier changes did: it is the floor, as 0942 and 0959 were. The release
   that brings it is a break, so a minor version (0.37), with servers updated by it (0951: Update… from the app). The
   transition of 0979 (handovers by a device's key alone) ends at 0.37 too: one break for both.
6. **The ways for a lost identity stay** (0686, 0738, 0752): an admin's, where the old key can sign nothing.
   Retiring is for an identity you still have. Settings › You says which is which.
7. **1002's answer is replaced** once this is built: the wiki's Working together says to retire one identity into
   the other, not to ask each workspace's admins; 1002's *Later* (Move to my other identity…) is this.

## Steps

1. `succeed` in the policy: judged as 2 says, with its tests, and the replay of this Mac's workspaces under it
   (`dev/scripts/policy-replay.ts`) reading as before where none is made.
2. `retired` in the identity's log: read, and what is signed after it counted for nothing.
3. Protocol 34: `PROTOCOL` and `MIN_PROTOCOL`, said in `link.ts` as each bump is.
4. Retire this identity…: the choice of the other, the list of what happens, the act in each workspace, the spaces'
   keys wrapped for the other.
5. What is carried: 0752's carrying, servers handed on, the retiring identity's devices signed out.
6. The wiki (Working together, Keys and codes) and Settings › You's words.

## What it costs

- **Final.** A retiring identity's places, once passed, are the other's for good; to have them back, the other
  retires into a third, or gives them as any member gives. The same as a handover (0942), and asked for the same way.
- **A break.** Every device and server must be on the release that brings it to sync with one that has it.
- **A review.** The policy is where the audits of December found their holes (0899, 0931); `succeed` is reviewed as
  those changes were, before it merges.

## Not decided

- **Retiring from some workspaces only.** As decided, it is all or none: an identity half retired is two identities
  again. A person who wants to leave some workspaces leaves them first.
- **Retiring into an identity on no device of yours** (someone else's): the four words would let it. Whether the app
  says so more plainly, or refuses one that is not in any workspace with you, is open.
