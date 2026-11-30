# 0174 · Keys a server holds change nothing about the workspace

> Answers [0137](0137-before-a-public-release.md)'s *A server keeps keys that sign as the people signed
> in to it*, as [0170](0170-signing-in-to-a-server-from-a-browser.md) left room for. Changes what counts:
> rules 14 ([docs/policy.md](../policy.md)), `PROTOCOL` 15.

**Status: step 1 built; step 2 proposed.** Asked how the server and browser would hold keys, the owner
was shown: a key a server holds marked as one, and only keys that need the person present (in the
browser, unlocked by their passkey; on their own computer) able to change the workspace itself. *"If this
is all set, move ahead with the server+browser key architecture."*

## The problem

A seat (0170) is a computer of its person's on the server: its signing key, on the server's disk, signs
as them. For someone who only uses a browser, the server keeps their identity too. Whoever has a copy of
the server's folder (a break-in, a leaked backup, a disk not wiped) can sign as each of them, in every
workspace on it, with no one there: edits, and, for admins and the owner, **the workspace itself**: who
is in, who is an admin, who reads what, who owns it.

Edits are in history under the person's name and can be restored; changes to the workspace itself are
worse, and are rare and made by someone present. So: **a key a server holds goes on signing edits, which
happen in the background, but nothing it signs changes the workspace.**

## Step 1: a key a server holds is marked, and the mark is kept to (built)

### What changes the workspace

`grant`, `revoke`, `unlink`, `owner`, `rule`, `perm`, `space`, `drop`; and a `join` by a link whose grant
a held key signed (an invite link lets someone in). Not `admit` (a device saying it let someone in by a
link it checked: what every server does, 0099), not `rules`, not a seat's own `join`.

### Marked twice over

- **By their identity, in the vouch.** Approving a seat from the Kuraa app, the identity vouches for its
  key as **held by a server** (`kuraa-vouch-held\0key\0person\0name`, where a vouch says
  `kuraa-vouch\0…`): the mark is in what the identity signs, so the server cannot take it off, and no
  device sees that key unmarked. (A key vouched for both with a mark and without counts as marked:
  restrictive wins.)
- **By the key itself**, for seats made before: each seat, as it runs, says in each workspace that its
  key is held by a server (`held`, signed by the key, `kuraa-held\0key`), naming the policy operations
  it has then (`policyHeads`). What that key signed among them stays as it was; nothing it signs that is
  not among them changes the workspace. A key's word can only mark it, never take a mark off.

### What counts (rules 14)

An operation that changes the workspace, signed by a key marked held (or a join by a link one granted),
counts only if it is in the past of **every** `held` record of that key's (each one's `policyHeads`):
restrictive wins, so a key's later word cannot widen what an earlier one allowed. A key marked only in
its vouch, with no `held` of its own, changes nothing at all.

Judged as revoked keys are (`cutKey`, 0072): by the operation's place in the history, not by any clock,
so every device judges alike, and a seat's maker cannot get round it by choosing old parents (an
operation made after the mark is in no mark's past, whatever its parents). Under rules 13 and before,
nothing of this applies: it is the owner's device that moves the workspace to 14, as it moved it to 13
(0121), and the whole history is judged by them from then on.

A device on the previous `PROTOCOL` reads a marked vouch as signed wrongly and a `held` as of no known
kind, so the two would disagree on whose a seat's key is and on what counts: they do not sync across
the change (`PROTOCOL` 15).

### How it is built

- **Records** (`records.ts`): a vouch's `held: true`, signed in both the vouch's message
  (`vouchMessage(…, held)`) and the record's; a `held` record (the key's `keyProof` over `heldMessage`, and
  `policyHeads`), proven in itself and taken from anyone, as a vouch is.
- **Who is who** (`identity.ts`, `whoOf`): `held`, each held key and its marks; `isHeld(key)`;
  `markHeld(key)`, once per workspace; `vouch(person, key, { held })`, and `vouchFrom` keeping a `Vouched`'s
  mark. The policy is given them as `heldKey` (`PolicyContext`).
- **The policy** (`policy.ts`): `KNOWN_RULES` 14, `CHANGES_WORKSPACE`, judged in `apply` beside a revoked
  key's cutoff.
- **Seats**: the server starts each seat's hub with `heldByServer`, so its node marks its key in each
  workspace as it says which key it signs with, and, keeping a browser user's identity, vouches for it
  marked. **Settings › You › Sign in on a server** in the app vouches for the seat's key marked
  (`vouchFor(…, { held: true })`).
- **Refused before it is made**: `makePolicy` and making an invite link, with a key held, under rules 14,
  say `HELD_HERE` (403 over HTTP) rather than make what would count for nothing.

### What people see

`/api/rules` and the people's `held` say a seat's key is held, under rules 14. Then **People** shows,
where an admin's buttons were: *Signed in on a server, which keeps the key that signs for you here: who is
in the workspace, their roles, who reads and changes what, and invitations are changed in the Kuraa app*
(`isAdmin` is false for it, which every change there asks), and so does a file's or folder's **Who reads
and changes this**, its choices shown but not offered. Anything asked anyway is refused in the same words.
Invite links made in a browser on a server no longer let anyone in (a link made there before the change,
once the seat has marked itself, likewise).

### What it does not stop

- **A server run against its people**: it serves the page, and may sign edits as anyone signed in. It
  can no longer change the workspace in their name, from the disk or otherwise.
- **People who only use a browser**: until step 2, the server keeps their identity, which could vouch
  for an unmarked key. For them, step 1 holds against a careless server, not a stolen disk.
- **A seat made before this whose server never runs a version that marks it**: unmarked, it changes the
  workspace as before. The person approving the server again from the app marks it.

## Step 2: the browser's keys, unlocked by the passkey (proposed)

For people who only use a browser, so their identity and a key that changes the workspace are never on
the server in the clear:

- **Their identity made in the browser**, as the recovery key is now (noble's Ed25519), its log's
  inception signed there; the server keeps only its public log. The browser vouches for the seat's key,
  marked.
- **A present key**, made in the browser too: an ordinary signing key, vouched for unmarked, which signs
  the operations that change the workspace.
- **Both locked by the passkey** (WebAuthn's PRF extension: a secret only the authenticator can give,
  through HKDF to an AES-GCM key), kept on the server as a sealed vault, one sealing per passkey. A
  synced passkey gives the same secret wherever it is, so the vault opens in each browser it is in.
  Adding a passkey needs one already unlocked. A passkey without PRF signs in, but cannot unlock: changes
  to the workspace are then made from a browser whose passkey can.
- **Signing at the browser.** A change to the workspace made on a seat is built by the seat (its
  parents, as now), its bytes sent to the page (`428`, what to sign and with which key), signed there
  with the present key after the passkey is used, and sent back: the seat checks it and makes it. The
  unlocked keys are kept in the page's memory alone, never in storage (0173), and go with it.
- **Recovering in the browser**: the rotation made there with the recovery key, which never leaves it;
  the new identity key locked as above.
- **Moving off the server**: someone whose identity a server keeps now (since 0170) is offered to move
  it: their recovery key, in the browser, rotates it to a key made there, and the server's copy no longer
  counts for anything new.
- People with the desktop app make such changes there (as above), or later, the app approving a
  browser could vouch for a present key made in it.

## Tests

Step 1: `policy-rules14.test.ts` (under 13 as before; marked by a vouch alone, nothing; by its own word,
what came before, not after, old parents or not; a later mark widening nothing; a link it granted letting
no one in; an admit still counting); the policy's properties over random histories, now with a seat of
Bo's acting, marking itself, on old views, and marked by a vouch alone, rules 13 and 14 (and, the rule
switched off, they find it); `records.test.ts` (a seat from before marking itself, a new one marked in its
vouch, the mark not taken off, another key's mark not one, refused before made, made anyway counting for
nothing); `web.test.ts` (a seat approved from the app held once its workspace is on rules 14, refused who
reads what, its edit reaching the owner's computer).
