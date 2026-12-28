---
status: done
area: people
---
# 0453 · The identity review of 2026-12-07: what was found, and the fixes

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1058](1058-what-only-fraud-asked-for-taken-out.md).
<!-- /made -->

Interprets [0035](0035-identities-and-signing-keys.md), [0066](0066-permissions-without-a-centre.md),
[0170](0170-signing-in-to-a-server-from-a-browser.md), [0174](0174-keys-a-server-holds-change-no-one.md),
[0402](0402-signing-out-of-a-device.md), [0433](0433-your-devices-and-a-device-removed-comes-back.md),
[0435](0435-one-add-a-device.md) and [0442](0442-your-servers-take-your-new-workspaces.md). The model it leads to is
[0454](0454-one-place-holds-your-identity.md); the server vault, [0455](0455-your-identity-in-a-server-vault.md).

**Status: reviewed with the owner (2026-12-07); the fixes below made, in the order given (C1, H1, H3, M1, M4, M5,
L1–L6); H2, M2, M3 and M6 made with 0454.** The owner asked
for a review of identity management, "first for conceptual overview and then low level security for bugs", and, once
it was given: *"We'll fix the bugs right after this high level review is done."*

## What there is (as of this review)

| Key | Kept | Ends |
| --- | --- | --- |
| Identity key (vouches, revokes; signs no commits) | `~/.kuraa/person.json` on **every** computer and phone of the person; a browser-only person's in their browser, sealed by their passkey (`seats/<id>/vault.json`) | Only by recovery (a rotation, `kel.ts`) |
| Recovery key (committed to in advance) | `recovery.json` until the person says it is saved, then wherever they keep the `kuraa-recovery:` line | Used up by a recovery |
| Signing key, one per person per computer | `signing.json`; a seat's on the server | `revoke-key` (Remove…), `drop` (Block…), left out of a rotation's `keep` |
| Device key, one per workspace copy | `.git/kuraa/device.json` | The device removed, Start afresh |
| Workspace secret | git config `kuraa.secret` | Made anew when a device is removed as lost or stolen |
| Seat key (marked held, 0174) and present keys (a browser's own, unmarked) | `seats/<id>/` on the server; present keys in the browser, sealed by its passkey | Block… (the seat whole); recovery (present keys) |
| Seal key (credentials in your settings) | `you-seal.key`, carried in the `kuraa-id:` line | Never made anew |
| Keys made from the identity key | "your workspaces" (0376), "your servers" (0442) | Change with a recovery: workspaces sealed again, servers not |

Words are used in exactly two ways: three pairing words over the DHT (0171), carrying a `kuraa-id:`, `kuraa-invite:`
or `kuraa-server:` line; and four sign-in words over HTTPS (0172), carrying nothing, tying a browser waiting on a
server's page to the app's approval.

## What was found, and the fix for each

Most serious first. *Checked* means read end to end in the code during the review; the rest are as two reviewing
agents reported them, spot-checked.

### Critical

**C1 · A vouch replayed takes a seat (checked).** `vouchMessage(key, person, name, held)` names no server, code or time;
for an existing seat `Seats.keyFor` gives its one long-lived key; the very proof is published in every workspace the
seat is in (`Identity.vouchFrom`: `proof: v.proof`); and `checkVouched` takes the identity's key now from the log it is
given, so a log cut short passes after a recovery. Anyone who shares a workspace with the person can start a sign-in on
the server, approve their own code with the person's vouch from the records (`/auth/api/approve/…` POST), register a
passkey, and be signed in to the person's seat: their copies, the credentials it keeps, their settings.
**Fix:** the approval signs the server's key, the waiting code's own key and the seat's key together, in a message of
its own (`kuraa-approve`), which no record carries; the server refuses an approval whose log is shorter than, or not a
continuation of, the one the seat already has.

### High

**H1 · Revocations signed by a superseded identity key go on counting (checked).** `revocationCounts` counts an earlier
key's revocation unless a later rotation keeps the subject. Before a recovery, a thief's revocations of the person's keys
survive it, as recovery's `keep` is drawn from keys that still count; after it, the thief can revoke every key the
person vouches for later, as none is in any rotation's `keep`.
**Fix:** an earlier key's revocation counts only for a key vouched for by that key or one before it (`kel.ts`,
`revocationsCounting`); a recovery makes this computer's signing key anew, the old one revoked by the new identity
key, and starts each copy again, so the computer recovering is in whatever the old key revoked. Other devices a thief
revoked before the recovery sign in again (0433), as a device removed does: which revocations were the person's own
and which a thief's, nothing signed can tell.

**H2 · A second recovery puts the identity in dispute, retroactively, for good.** Two rotations at one place make the
identity `disputed` (`kel.ts`, `follow`), and then nothing its keys ever vouched for counts: its past policy operations
go, and the joins it granted. A device stolen with `recovery.json` on it can do this after the person recovers; 0435's
"whoever recovers first keeps it" is not what the code did.
**Not fixed on its own: settled with 0454.** Making a dispute count from the fork on, not from the start, needs a
place in each workspace's history where the fork is, the same on every device, and the log has none: a rotation is the
identity's, not a workspace's, and carries no workspace's heads (a revocation does). A cutoff left open (`cut` null)
would let the key from before the fork, which whoever caused the dispute holds too, go on signing. Nor can it be
settled by which rotation a device took first (not the same everywhere) or by the lower hash (whoever made the second
would try again until theirs is lower). It needs a word every device can judge, the person's own devices' as
witnesses, written with 0454's move event, which shares the question. Until then, a dispute needs the recovery key used
twice, which 0454 makes much less likely by taking the recovery key off the device that holds the identity.
**Settled with 0454 (step 6):** each device witnesses the changes in its person's log (`witness` records); at a fork,
the change more of the person's signing keys witnessed is followed (`witnessSettle`), a key that witnessed both counting
for neither; an even count is a dispute, as before. And what the replaced key revoked can be undone in the recovery,
which H1's fix left to signing in again: the person ticks the keys that were not theirs to remove.

**H3 · A recovery in the browser that fails can shut a browser-only person out for good (checked).**
`Seats.recoverInBrowser` writes the rotated log, and empties passkeys, sessions and the vault, before the new passkey is
made; the next recovery key is only in the page. A tab closed, or `/recover/finish` failing (`registered` deletes its
challenge before checking), leaves an identity whose old recovery key is refused and whose new one is gone.
**Fix:** the recovery is held aside until the passkey is registered and the browser has sealed its keys; only then is
it written, and the passkeys and sessions before ended.

### Medium

**M1 · Removing a seat does not sign it out (checked).** The server ends a seat only when a workspace's policy drops its
key (`Seats.sweepNow`, `Hub.keyDropped`), not when its person revokes it (Remove…) or a rotation leaves it out. Its
sessions and passkeys stay good.
**Fix:** a seat key revoked by its person, or no longer theirs after a recovery, is ended as a dropped one is: its
sessions (and their sockets), passkeys and vault, its hub stopped, its copies removed. **Sign in again** in that
browser starts it afresh.

**M2 · The seal key is never made anew (checked).** Neither a lost device nor a recovery changes `you-seal.key`, which a
lost device holds. **Fix:** in [0454](0454-one-place-holds-your-identity.md)'s settings key.

**M3 · Your servers vanish after a recovery, and the old key still opens them (checked).** `serversKey` is made from the
identity's key; `YourServers.open` drops entries it cannot open, and nothing seals them again (as `yourWorkspaces.ts`
does for workspaces). **Fix:** in 0454's settings key; pairings made anew in the recovery's clean-up.

**M4 · A crash can lose the recovery key, and the app then says it is saved (checked).** `recoverPerson` and
`createPerson` write `person.json` (which commits to the next recovery key) before `recovery.json`, and ignore
`createOnly`'s answer; `recoveryState` says `saved` wherever the file is missing.
**Fix:** the recovery key written first, its writing checked; `saved` only where the person said so (a mark kept), so a
missing key says *missing*.

**M5 · `person.json` is written over in place (checked).** `write` in `person.ts` is a plain `writeFile` over the only
copy of the key (import, recovery); `keepRevoked` reads, changes and writes with no lock, and takes a damaged file for
an empty one. **Fix:** written beside and renamed over it, as `renamePerson` already does; `keepRevoked` in turn, and a
damaged file refused rather than replaced. (0454 then takes the identity key off the disk altogether.)

**M6 · Approving a browser vouches for whatever present key the server says it has**, unmarked, so it changes the
workspace (`/api/person/server/approve`). A phished approval gives that, and it outlives the browser's signing out.
**Fix:** in 0454's approvals: said plainly before approving, shown among your devices, removed with the browser.

### Low

- **L1** · `GET /auth/api/approve/<a code of one's own>?person=<id>` says whether an identity is in a workspace on the
  server and whether it has a seat, which `/recover/seat`'s stand-in was made to hide. **Fix:** the same answer for
  anyone, the person's standing told only once their vouch is checked.
- **L2** · Pairing words can be spoilt cheaply: with 2048 first words anyone can spend an offer's three tries, or put up
  offers that take the four the taker makes. A decoy has one guess in about four million of carrying a line of its own,
  as an identity that `/api/person/import` would take. **Fix:** an identity arriving by words is shown (whose, and that
  it replaces the one here) before it is kept.
- **L3** · A passkey's credential id is not checked to be new across seats. **Fix:** refused if another seat has it.
- **L4** · Signing in asks no user verification but counts as having confirmed lately (`verified`), which adding a
  passkey or approving a browser asks for. **Fix:** `verified` only where the sign-in verified the user.
- **L5** · `server new-key` leaves `seats/` and `paired.json` as they were; `paired.ts`'s `save` keeps its errors to
  itself. **Fix:** new-key ends every seat; a pairing not written is not said to be made. With 0456, which took
  `paired.json`'s pairings into the server's owner and admins (`people.json`), the second holds there: a claim or a role
  not written is refused and undone. Its owner and admins stay through new-key (their identities are no secret, and the
  first to pair again must not take it).
- **L6** · A link from before 0121 takes whatever secret it is given (`Identity.secretMatches`). **Fix:** refused, as
  merit counts over compatibility here (no one uses links that old).

### Checked and sound

The key log (signatures, order, the digest each event commits to; events a union, so a log cannot be rolled back in a
workspace); vouches (both signatures); policy entries and grants (bound to the workspace and its genesis); what an
invite link's signature covers; session tokens (256 bits, kept hashed, new at each sign-in); WebAuthn's origin and
relying party; server pairings (hashed, compared in constant time); the host API's token, Host check and CORS; secret
files 0600; no `Math.random` for secrets.

## Order

C1; H1; H3; M1; M4 and M5; then L1–L6. H2, M2, M3 and M6 are built with 0454, after these.
