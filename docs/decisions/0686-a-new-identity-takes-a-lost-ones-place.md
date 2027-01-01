---
status: done
area: people
---
# 0686 · A new identity takes the place of a lost one

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0738](0738-a-lost-identity-succeeded.md), [0752](0752-a-new-identity-made-in-place-of-a-lost-one.md), [0753](0753-recovery-made-simple.md), [1010](1010-an-identity-retired-without-a-new-rule.md) and [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

> Builds on [0066](0066-permissions-without-a-centre.md) (identities, the policy), [0070](0070-an-owner.md) (the owner
> above the admins) and [0078](0078-restrictive-wins.md) (trustees and escrow removed). Beside
> [0454](0454-one-place-holds-your-identity.md) and [0611](0611-server-held-identities.md): those keep an identity from
> being lost; this is for when it was.

**Status: built (for people other than the owner).** Asked for by the owner (2026-12-12): with identities in each
person's own hands, someone may lose theirs, and its recovery key, and with them their place in every workspace they
were in. A server keeping the identity (0611) is one answer; another is for those who know them to recognise a new one.

## What the owner settled

- **A new identity, and tools to treat it as continuing the old: no recovery in the core.** The lost identity stays
  lost; the person makes a new one, and each workspace's admins decide, by whatever they trust (a call, a question only
  that person could answer), whether it is the same person.
- **No votes, no waiting periods in the core.** A component may add either later; the core gives one admin's act.
- **The owner's own place is not given this way.** An owner who lost their identity founds the workspace again
  (a separate decision, to follow).

## What changed

- **Recognised by the policy's own operations.** An admin, on the new identity's page (Workspace settings › People),
  chooses whom it takes the place of (**Lost identity** › *Takes the place of* › **Give their place…**, asked first). The
  new identity must already be in the workspace (invited as anyone is). Then, as the admin could one by one:
  - it is put in each group the old one was in, with the same role (never less than its own);
  - every permission naming the old one names the new one instead, and every space whose readers the admin may change
    (theirs, or any for the owner: 0110);
  - the old identity is taken out, as **Remove from workspace** does (its devices out, the links it joined by closed,
    the secret made anew).
  The grants come first, so a refused step leaves the old identity in. No new kind of operation: older devices judge
  these as any others, and no protocol or rules change.
- **Who may.** An admin; for someone who has been an admin, the owner, as only the owner changes an admin's place
  (0070, 0121). Never the owner's place, never your own.
- **What is not carried over.** Spaces whose readers only their maker or the owner may change (said after, with how many,
  for them to add the new identity); a space the old identity made stays made by it, so only the owner changes its readers
  after; what the old identity wrote stays theirs, signed by them (a person's own files, `@<identity>`, too).
- **Said to be continuing it.** A `continues` record, signed by the recognising admin's signing key, names the removal
  and the new identity. People shows the new identity as *continues Bo*, where the removal counted and was made by the
  same person who signed the record, and the new identity is in and the old one out. It gives nothing: what each may do
  is the operations'. An older device reads the record as no known kind and shows no mark.

## Not decided

- **Owned workspaces.** Founding again from the old workspace's content, with its policy's groups, roles, spaces and
  permissions carried over (the old owner replaced by the new identity), and each member's app offering to continue
  there, each deciding for themselves. *Done in [0688](0688-a-workspace-founded-again.md).*
- **The mark elsewhere.** History, comments and authorship still show the old identity's name alone. Comments and
  annotations since [0689](0689-continuity-carried-further.md); history not.
  *Done in [0689](0689-continuity-carried-further.md) and, for History, [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).*
- **A request from the new identity**, rather than an admin choosing from the list: 0689. *Done in [0689](0689-continuity-carried-further.md).*
