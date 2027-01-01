---
status: done
area: people
---
# 0689 · Continuity carried further

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0738](0738-a-lost-identity-succeeded.md), [0740](0740-lost-identity-tidied.md), [0753](0753-recovery-made-simple.md), [0869](0869-a-claim-leaves-once-it-is-held.md) and [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

> Follows [0686](0686-a-new-identity-takes-a-lost-ones-place.md) (a new identity takes a lost one's place) and
> [0688](0688-a-workspace-founded-again.md) (a workspace founded again), building what each left undecided.

**Status: built.** Asked for by the owner (2026-12-12): "do all" of what 0686 and 0688 left open. Still no votes,
waiting periods or new policy operations: two new records that only say things (older devices drop them, "seeing less,
never more"), and the operations people could already make.

## What changed

- **Those who stay are told** (0688's first open point). Before the founder's device leaves, it makes a `founded`
  record in the old workspace: the new genesis (`Identity`'s genesis is foreseeable: its hash over the workspace, the
  genesis naming its founder, no parents, the signing key), the owner whose place it takes, and the places to give
  back (each group's people and roles, the owner's place the founder's), signed by the founder's signing key
  (`foundedMessage`). It waits a moment for the record to travel, then leaves. The record proves itself, and is taken
  even from a device already held out (`judge`), so it reaches those who were away. Under People, while the owner it
  names is still the owner and the founder has left: *Bo founded this workspace again, in the place of Ada, who lost
  their identity. Ask them for a link…*.
- **Places given back by whoever may** (0688's second). The `founded-again.json` file kept on the founder's device is
  gone. The `founded` record is kept as copies go on in the new workspace (it is not let go of with the policy), and
  under its genesis (signed by the genesis's own key) it lists the places. Every admin's device gives back what it
  may as records come: the places in groups, and members' places; admins of the workspace are still the owner's to
  make (0070), so those wait for a device of the founder. Each place is given once: not where a grant or revoke for
  that group and person has counted since it was founded again (someone chose otherwise), and never less than they
  have.
- **A new identity asks for its place** (0686's third). On your own page under People, **Lost an identity you had
  here?** (closed at first): choose whom you were and **Ask for their place…**. That makes a `claims` record (the one
  you name, you, your signing key's signature over `claimsMessage`); the latest of yours counts, while the one you
  name is still in, not you, not the owner (whose place is founded again instead). Admins see *says they were Bo* beside
  your name, and on your page *… says they are Bo. Make sure it is them…*, with Bo already chosen under *Takes the place
  of*. It gives nothing by itself: the admin still decides, as in 0686.
- **Spaces carried over** (0686's *spacesLeft*). A space whose readers only its maker or the owner changes was left
  naming the lost identity. Now each device whose person may change a space, as records come, puts the new identity in
  the lost one's place among its readers, for each continuation `continues` records show (`carryOverSpaces`). The
  admin's message says the new identity is added once one of their computers is next online.
- **Shown where the old identity's work is** (0686's second). The names the app gives features for people (comments,
  annotations, coding, shapes: `PageContext.people`) name a lost identity, by now out of the workspace, as
  *Old name (now new name)* (*Bo (before)* where both have one name), from the new identity's `continues`.

## Not decided

- **History.** Versions name their authors by the commits' author and co-author strings, which carry no identity: a
  lost identity's commits show the name it went by. A commit trailer naming the identity would let it say who they are now. *Done in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).*
- **Presence.** Carets and monograms use the name each client gives itself, the new identity's own: nothing to carry. *Dropped: nothing to carry.*
- **The founder's word without the founder.** An admin present cannot make admins; a workspace whose founder is away
  for good is founded again once more. *Settled by [0753](0753-recovery-made-simple.md): anyone may claim ownership,
  and each person chooses whether to join; no rule decides.*
