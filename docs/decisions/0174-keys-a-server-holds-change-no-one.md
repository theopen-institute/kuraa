---
status: done
area: people
---
# 0174 · Keys a server holds change nothing about the workspace

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0384](0384-a-seat-keeps-your-settings.md), [0702](0702-one-holder-and-devices.md), [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md) and [0869](0869-a-server-you-sign-in-to-is-trusted-as-your-device.md).
<!-- /made -->

> Answers [0137](0137-before-a-public-release.md)'s *A server keeps keys that sign as the people signed
> in to it*, as [0170](0170-signing-in-to-a-server-from-a-browser.md) left room for. Changes what counts:
> rules 14 ([Policy in full](../wiki/Policy-in-full.md)), `PROTOCOL` 15.

**Status: built (steps 1 to 3).** Asked how the server and browser would hold keys, the owner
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

## Step 2: the browser's keys, unlocked by the passkey (built)

For people who only use a browser: their identity, and a key that changes the workspace, are never on the
server in the clear.

### Made in the browser

**Joining** from an invite link (the sign-in page, `apps/web/src/identity.ts`): the browser makes the
identity's key, its recovery key and a **present key** (noble's Ed25519), and the identity's inception,
exactly as the host makes one (`kel.ts`: the same bytes, its ID the same hash). The server, asked to join,
gives the key its place there will have (`seatKey`, kept pending as an approval's is); the browser vouches
for it **marked held**, and for the present key unmarked (the identity's signature and the key's own), and
sends the server those, and the log: no secret half. The seat is of a third kind, `browser`
(`seats/<id>/vouch.json`, `present.json`; no `person.json`): it says its key is theirs as a seat approved
from the app does, and passes the present key's vouch on in each workspace (`Identity.passVouch`).

### Sealed by the passkey

Every passkey is made asking for WebAuthn's **PRF** extension (`extensions: { prf: {} }`: a security key
gives a secret only to a passkey made asking). Right after joining, one more touch (**Keep my keys with
this passkey**: a separate gesture, as Safari asks) gets the passkey's PRF secret for a fixed input
(`PRF_SALT`), through HKDF-SHA-256 to an AES-GCM key, which seals the identity's key and the present key;
the server keeps the sealing for that passkey's credential (`seats/<id>/vault.json`, `/auth/api/vault`),
unread. A synced passkey gives the same secret wherever it is, so the keys open in each browser it is in.
**Add a passkey** (Your sign-in…) opens them with one that has them and seals them again for the new one.
Removing a passkey removes its sealing. A passkey without PRF signs in, and says it cannot keep keys:
**Go on without** leaves that person able to write, not to change the workspace, until they recover with a
passkey that can.

### Signing a change there

A change to the workspace made on such a seat (`makePolicy`, and an invite link's grant) is built by the
seat as any (its parents) and signed by the present key, which only the page holds: the seat's
`WaitingSigner` (`peers/present.ts`) holds it, with the change in words (`describeChange`: *Change who
reads a file or folder*, *Make Bo a member of the workspace*…), at `GET /hub/api/signing`; the page, while
it asks for a change (a request that is not a GET), looks there; finding one, it shows **Confirm with your
passkey** (`PresentSign.vue`) and, confirmed, opens the keys with the passkey (`userVerification:
required`), signs, and answers (`POST /hub/api/signing/<id>`), the signature checked against the key before
the seat goes on. Cancelled, or two minutes passing: *Not confirmed with your passkey, so nothing was
changed*. Opened keys are kept in the page's memory for five minutes, so changes in a row ask once, never
in the browser's storage (0173). Background work (unlinking expired links) never asks: a held key leaves it
to the others. `/api/rules` says `present` where this is how changes are made, `held` where they cannot be.

### Recovering there

The recovery key never leaves the browser: it reads the line, asks the server for the place's key
(`/auth/api/recover/seat`), rotates the identity there (the recovery key becoming its key, a new recovery
key committed to, the place's key kept), makes a new present key, and sends the log and the vouches. The
server checks the log goes on from its own and keeps the place's key, drops every passkey, session and
sealing, and a new passkey is made and sealed as on joining.

**An identity a server kept** (0170, a `held` seat from 0.15) moves the same way: **Take it into my
browser** (Your sign-in…), or recovering from a lost passkey. Its copy on the server is deleted, and, the
identity rotated past it, counts for nothing new. Until its person does, such a seat is protected by step 1
against a careless server, not a stolen disk.

### Still so

- **A server run against its people while they are signed in** serves the page that unlocks the keys.
  This guards against a stolen disk, a leaked backup, or a later operator; not a hostile one at the time.

## Step 3: a key in every browser, however one signs in (built)

Asked to make this possible for people with the Kuraa app too, *"as seamlessly as possible (is it possible to
create this when the user first logs in?) I don't want to differentiate users based on where they 'first' signed
in"*: every browser someone signs in on gets **a present key of its own** as it signs in, whatever approved it,
and changes to the workspace are confirmed with the passkey there alike.

- **Approved by the Kuraa app** (the four words): the browser makes its key as it asks (`POST /auth/api/pair`'s
  `present`), the server shows it to the app (`present`, beside the seat's key), and the app, approving, vouches for
  it with the identity as well as for the seat's key (`/api/person/server/approve`: nothing more to do there). The
  browser, approved, signs the same with the key itself and gives the seat both (`POST /auth/api/present`); then
  makes its passkey and seals its key with it, as on joining.
- **Approved from a browser signed in** (Your sign-in… › Approve a browser): the waiting browser made a one-time
  key too (`box`, ECDH P-256); the approving one opens its keys with its passkey and **seals them for that key**
  (HKDF-SHA-256, AES-GCM: `sealFor`), which the server passes on unread; the new browser opens them and seals them
  with its own passkey. Approving without (its keys not opened) says so: the new browser writes, and gets a key of
  its own when the app approves it.
- **Joining, recovering, a synced passkey**: as in step 2.
- **Where keys cannot be sealed** (a shared computer, where no passkey is made; a passkey without PRF): kept for
  that tab alone (the seat's tab storage, 0173), and gone with it or on signing out.

So a seat has **several present keys**, one for each browser approved by the app, and those handed on
(`present.json`, a list; a recovery leaves the one made with it). A change waiting for one says what **each** would
sign (an operation names its signer), and the page signs the one for the key it holds (`messages`, answered with
`key` and `signature`). A seat approved from the app has them too, so its people make changes from the browser as
anyone does; `held` only for a browser signed in before this, until it signs in again.

Still: a change to a private file's permissions names it by its hash in the policy, so its words say *a private
file or folder*.

## Tests

Step 1: `policy-rules14.test.ts` (under 13 as before; marked by a vouch alone, nothing; by its own word,
what came before, not after, old parents or not; a later mark widening nothing; a link it granted letting
no one in; an admit still counting); the policy's properties over random histories, now with a seat of
Bo's acting, marking itself, on old views, and marked by a vouch alone, rules 13 and 14 (and, the rule
switched off, they find it); `records.test.ts` (a seat from before marking itself, a new one marked in its
vouch, the mark not taken off, another key's mark not one, refused before made, made anyway counting for
nothing); `web.test.ts` (a seat approved from the app held once its workspace is on rules 14, refused who
reads what, its edit reaching the owner's computer).

Step 2: `apps/web/test/identity.test.ts` (a log made in the browser resolves on the host, its ID the host's,
rotated by its recovery key; its vouches, marked and not, read as the host's; sealed keys open with that
passkey's secret alone); `web.test.ts` (joining with an identity made in the browser, refused unmarked, no
secret half on the server; sealing kept for the seat's own passkeys only; a change to who reads what waiting
for the present key, another key's signature refused, signed and made, on the owner's computer too;
cancelled, nothing changed; recovering in the browser, old passkeys and sealings gone, the spent recovery
key refused; a 0.15 seat keeping its person's identity taken into the browser, its copy gone);
`signin.spec.ts`, in Chromium with a virtual authenticator with PRF: joining, the keys sealed, signing in
again, changing who reads the plan, confirmed with the passkey.

Step 3: `web.test.ts` (a shared computer approved by the app with a key of its own, the app's word for it and the
key's own taken, another's refused; a change to who reads what signed by it, asked by that key alone; a fourth
browser approved from it, its keys sealed for it and opened there, never readable on the way);
`signin.spec.ts` (Ada, approved by her app: her browser's key sealed with its passkey, and who may change the plan
changed from it, confirmed with the passkey, on her computer too).
