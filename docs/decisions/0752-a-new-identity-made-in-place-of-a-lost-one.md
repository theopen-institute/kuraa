---
status: done
area: people
changes: [0686, 0738]
---
# 0752 · A new identity made in the place of a lost one, and the ways back laid out by where you stand

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0753](0753-recovery-made-simple.md), [1010](1010-an-identity-retired-without-a-new-rule.md) and [1110](1110-your-settings-on-random-histories.md).
<!-- /made -->

Changes [0686](0686-a-new-identity-takes-a-lost-ones-place.md), whose *Give their place…* was on the new identity's
page, and [0738](0738-a-lost-identity-succeeded.md), which left a new identity without what was its person's own and
said what to do in one sentence beneath recovering. From the review of 2026-12-14 of the ways a lost identity is
replaced.

**Status: built.**

## Why

The review laid the ways out by where the person stands: with their recovery key or passkey (nothing in any workspace
changes), or without (a new identity takes the lost one's place: a member's by an admin, the owner's by founding again).
Three things did not follow that shape:

- **One outcome, two pages.** An admin gave a member's place by a link on the lost identity's page, or, where the new
  identity was in already, by choosing the lost one on the new identity's page.
- **Two roads under one heading.** Settings › You's *Lost a device, or someone has your identity?* was recovering, with
  losing the identity for good as a sentence at its foot; and the workspaces to found again were left to be found.
- **A new identity started with nothing of its person's**: settings, themes and credentials are no identity's, but
  stayed with the lost one (0738, *Not decided*).

## Decided

1. **A lost identity's place is given from their page alone.** *Lost their identity?* holds both: **Invite back in their
   place…** (0738), and, where their new identity is in already, *Already here with their new identity?* with it chosen
   and **Give them the place…** (0686's operations, as before). The new identity's page offers nothing. Once given, the
   page says they are no longer in it, and what is left to carry over.
2. **Recovering and losing it for good are two sections** of Settings › You: *Lost a device, or someone has your
   identity?* (with the recovery key), and *Lost your identity for good?* (without it, and with no device or server
   keeping it), which says what to do and offers the way below.
3. **A new identity made in the lost one's place**, on a device that still has the lost one: **Make a new identity in its
   place…** signs out of it, keeping it on the device with its workspaces (as signing out does, 0402), and tells the new
   folder whose place it takes (`succeeds.json`: their folder, ID, name, and the workspaces their list here had). Once the
   new identity is made and its settings open, what is the person's own is carried over from the lost one's folder,
   once (succession.ts):
   - their settings, where the new one has none yet (as a store put aside fills a new one);
   - their themes, with their fonts;
   - their credentials, kept here as given by them, so shared with the new identity's other computers as any is.
   Not carried: what only the lost identity could use. Its servers know it by its key, and are paired again; its devices
   are added again.
4. **You lists the lost identity's workspaces**, under *In the place of …*, each with its place there as its copy here
   says: **Found again** for one it owned (from its folder, 0738, as *Found it again*), *ask an admin to invite you back*
   for one it was in, *you are in it again* once the new identity is, and nothing for one it was out of or whose folder
   is gone. This is the signpost the owner's way lacked: no folder to find by hand.

## Steps

1. A lost identity's place given from their page alone. *Built.*
2. Settings › You's two sections. *Built.*
3. A new identity in the lost one's place: the note, what is carried over, the workspaces listed. *Built.*

## Not decided

- **A device that no longer has the lost identity** (all lost) carries nothing: there is nothing to carry from. A
  backup of the person's settings store, sealed with a key they no longer have, cannot be read either. *Known limit.*
- **Found again is open to anyone with a copy but its owner** (0738), so whether its owner is really lost rests on the
  person's word, as the button's question says. Nothing in the records can tell a lost owner from one who is away.
  *Settled by [0753](0753-recovery-made-simple.md): a claim is open to anyone, the owner too, and says itself a reclaim
  or a contest, so everyone sees both where the owner is still around.*
