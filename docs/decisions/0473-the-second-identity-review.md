---
status: done
area: people
---
# 0473 · The second identity review (2026-12-07): what 0454 left open, and the fixes

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0793](0793-each-makers-share-of-records-of-who-people-are.md) and [0916](0916-the-removal-carries-the-secret.md).
<!-- /made -->

Follows [0453](0453-identity-review-of-2026-12-07.md), whose fixes it checks, and
[0454](0454-one-place-holds-your-identity.md), all six of whose steps were built and merged the same day. Interprets
[0170](0170-signing-in-to-a-server-from-a-browser.md), [0174](0174-keys-a-server-holds-change-no-one.md),
[0435](0435-one-add-a-device.md), [0442](0442-your-servers-take-your-new-workspaces.md) and
[0451](0451-a-servers-owner-and-admins.md).

**Status: reviewed (2026-12-07); the owner, on the findings: *"Write it up as a decision record and start the
fixes."* Fixed in the order below, each step a merge of its own: all twelve built and merged (2026-12-07), with
what each leaves said in its step.**

The owner asked for a comprehensive review of identity management, authentication and authorization, *"both in terms
of workflow convenience and technical robustness"*. Two reviewers read the host's key model and the server's and
browser's side; *checked* marks a finding read end to end in the code during the review, the rest as they reported it,
with the code they named.

## 0453's fixes, and 0454's steps

Hold: C1 (an approval binds server, code, seat key and person, and the identity's log must go on from the seat's), H3
(a recovery in the browser taken only once its passkey is made), M1 (a seat removed when its key is revoked or cut),
L1, L3, L4, L5, and 0454 step 1's two minutes, on all four routes that approve. Sound besides: the signed texts (each
its own prefix, fields joined by NUL, NUL refused), P-256 taken only with s low, vouches needing the subject key's own
signature, the session cookie (`__Host-`, HttpOnly, Secure, SameSite=Lax), WebAuthn's challenges, origin and relying
party, the host API's Host check, CORS and token, ids in paths checked by pattern, a server's people (an admin cannot
make itself owner).

What follows is new: most of it where 0454's moves, witnesses and recovery meet.

## Found

### High

**H1 · A key from before a move can take the identity over (checked).** Where two moves meet at one place of a log,
`witnessSettle` (`who.ts`) counts a witness whose key any key of the log before that place vouched for, the key the
moves left among them; and a vouch says no time. Whoever has a copy of that key (every copy from before 0454 is one, the
very copies moves were made to leave worth nothing) signs a second move from the same place, vouches with the old key
for a few keys made for it, and has them witness it: one more witness than the person's devices in a workspace they
share, and it is followed there, its `keep` theirs alone. Before 0454's step 6 this was a dispute; now it is a
takeover. And the recovery key does not take it back: `recoverPerson` rotates after the end of the log as the
recovering device has it, which is the person's move, and `follow` never comes to it, having gone the other way.

**H2 · A stolen device and a stolen recovery key outweigh the person's own recovery (checked).** At two rotations from
one place, `theirs` passes over revocations made after it, so the device the person's recovery dropped still counts as
a witness for the thief's; and the recovering computer's own witness counts for nothing, as its new signing key (0453,
H1) was vouched for by the recovery's key, which is not in the log before the place. With a holder and one phone, the
phone lost with a copy of the recovery key: none against one.

**H3 · Removing a browser from your devices does not sign it out (checked).** 0454 step 1 lists a browser's present key
among your devices, removable as any. Remove… revokes that key alone: the browser's session and passkey are its seat's,
and the server ends a seat only when the seat's own key is dropped or revoked (`Seats.endedWhy`). A phished approval,
the case step 1 was made for, goes on reading and editing your workspaces on that server after you remove it.

### Medium

**M1 · Keys a server holds witness (checked).** `theirs` does not leave out keys marked held (0174), and every seat
witnesses its person's log as it opens: a server can settle a fork with the seats it keeps, against 0174's rule that a
key a server holds changes no one.

**M2 · Witness records have no bound (checked).** `witness` is not among the kinds `PEOPLE_RECORDS_MOST` counts, and a
witness is kept once for each record's signature: anyone in a workspace grows every device's records without end, the
same word passed on again, or words of keys made for it.

**M3 · A move leaves the recovery key behind (checked).** A move keeps the recovery key's commitment, and nothing moves
`recovery.json`: the device that let the identity go keeps the recovery key, saying *here*, and the new holder says
*saved*. Losing that device then needs a recovery, against 0454's model. And pasting your identity's line there
(`importPerson`) deletes that recovery key, still the one the identity waits for, taking it for one used.

**M4 · 0453's M4 again, where an identity is made (checked).** `createPerson` writes `person.json` before
`recovery.json`, and the mark that it was made here last: stopped between the first two, the identity commits to a
recovery key kept nowhere and Settings › You says *saved*.

**M5 · A browser-only person can lose both their keys on joining (checked).** The recovery key is shown only once
`/vault` has sealed their keys; `/vault` asks for a passkey confirmed within five minutes, and the page that asks for it
has nothing to confirm with. Five minutes' wait, or one network error, and closing the tab loses the identity and its
recovery key, which were only ever in the page.

**M6 · Approving one browser from another copies one present key into both (checked).** `/approve-here` seals the
approving browser's own keys for the new one; a shared computer signing out then revokes that key, by its own word, for
both. A browser-only person has nowhere to get another.

**M7 · "Lost or stolen" can be got round (checked in part).** Every device makes the secret anew for a lost key's
revocation unless any secret record is as late as it (`Peers.lostHere`): one the stolen device made, dated ahead before
its revocation reached the others, is enough, and `applySecret`, passing over devices now out, falls back to the secret
before, which the thief has.

**M8 · Two "Keep it only here" at once leave the identity in dispute**, each device witnessing its own move, and a
recovery on either goes after its own move, where the dispute is not.

**M9 · Server roles a thief gave survive the recovery.** With the identity's key, a thief can pair one of their own
identities with a server as admin, then make it owner; the recovery stops the old key there (`tellAll`), not what it did.

### Low

- **L1** · Key files are renamed into place without being flushed (`person.ts` `write`, `keys.ts` `createOnly`):
  `writeAtomic` flushes. A power cut can leave `person.json` empty, read as no identity, and `createPerson` then refuses.
- **L2** · `keyFromSecret` takes the public half kept in the secret's last 32 bytes, not made from its seed (checked).
- **L3** · An event's hash is taken over its signature, and P-256 signatures are not deterministic: signing one move
  twice (a retry, once the secure chip signs) makes two events at one place.
- **L4** · A *lost* revocation makes secrets anew whether or not it counts (one by a key replaced, or a seat's own).
- **L5** · A recovery keeps keys this device revoked but the workspaces have not yet heard of.
- **L6** · `/recover` says whether an identity has a seat on the server: what L1 of 0453 closed for `/approve`.
- **L7** · 0467's asks are remembered in memory alone: a computer started again answers one replayed.
- **L8** · A present key kept in a tab is not revoked when the account page signs out, when the session has ended, or
  when the tab is closed.
- **L9** · Two approvals of one code at once: the last wins.
- **L10** · A passkey step that fails cannot be tried again, and leaves a passkey the authenticator offers ever after.
- **L11** · `x-kuraa-identity` is not among the headers CORS allows, so pasting the identity's line fails from a page at
  an `--allow-origin` origin.
- **L12** · A code approved in its last seconds goes to a pairing the page has given up waiting on.

### Workflow

- **W1 · Your servers work only from the device holding your identity (checked).** Every request to a server is signed
  by the identity's key (`serverAdd.ts`, `identityProof`); since 0454 that is one device. Elsewhere, handing a new
  workspace to your servers (0442) fails, said inside a 201 rather than asking for your identity's line, as do a
  server's people.
- **W2 · The Remove dialog is as before 0454 (checked).** It takes every device for one holding your identity: a lost
  phone vouched for is recovered from, which needs only its revocation; and where the lost device *is* the holder and
  you are on another, Remove… first asks for the identity's line, which you do not have, and stops before recovering.
- **W3 · Only the holder can approve a browser or add a device**; every other device asks for the line. A library's
  computer needs your Mac at home.
- **W4 · Adding a device vouches as soon as the words match**, without saying what is asking, as a browser's approval
  does since 0454 step 1.
- **W5** · The wiki's *Working together* still says a lost device holds your identity, and that copying your identity
  carries your settings.

## Decided: how each is fixed

**Forks (H1, H2, M1, M2, M8).**
- At two moves from one place, the branch on which the recovery key has been used since is followed: a move keeps the
  recovery key's commitment, so a rotation further down one branch is the recovery key's word for that branch, and only
  whoever holds it can say it. So a recovery made after the person's own move takes the identity back wherever it is
  made, even on a device that never saw the thief's move. Both or neither: as below.
- A witness counts only for a change that keeps its key (in its `keep`), as well as vouched for before the place and
  not revoked there. Between moves, only a key every one of them keeps: the key moved from, which a thief may hold
  too, can vouch for keys of the thief's as if before the place, and those are in the thief's move's `keep`, never in
  the person's. Between rotations, the one it witnessed: a rotation's key is new, so it vouched for nothing before the
  place, and a device a recovery dropped counts for no rotation that does not keep it, so a thief keeping none of the
  person's devices is outweighed by them, as 0454 meant. (Every change keeping the key, between rotations too, would let
  such a thief leave the identity in dispute for good.)
- Keys held by a server never witness: a vouch marked held, or a `held` record of the key's own.
- A witness is kept once for each signer, change and person, whoever passes it on; and witness records count among the
  records of who people are (`PEOPLE_RECORDS_MOST`).

- A recovery made where the device recovering sees two moves at one place goes at that place (`rotate` no longer
  refuses a log in dispute, which then ends at it): a rotation there is followed over any move.

What this leaves: a fork no witness settles is a dispute, as before 0454 step 6. Between moves, a recovery ends it.
Between two recoveries nothing does (both sides have a recovery key of their own). H2 is fixed only in part: with
only the device recovering and the one lost, the lost one still witnesses the thief's recovery, which keeps it, and the
recovering computer, whose key is new, none: one against none. Telling that apart needs the recovering computer to
witness with a key of before the place (its old signing key, kept by the recovery, where H1 of 0453 made a new one),
left for a step of its own; and 0455's vault, holding the recovery key away from every device, is the fuller answer.

**The rest**, each when its step comes: a browser's sessions and passkeys tied to its own present key, so removing it
signs it out (H3, M6: each browser approved given a present key of its own); the recovery key moved with the identity
on a move, or said plainly to stay (M3), and never deleted for a line of the same log; the made-here mark first (M4);
the recovery key shown before `/vault` (M5); the lost secret judged by when this device took the revocation, among
devices still in (M7); requests to servers signed by the device's own vouched-for key, checked against the identity's
log (W1); the Remove dialog telling a holder from a device vouched for (W2); a recovery listing each server's owner and
admins (M9); then the low findings.

### Built

- **Step 1, forks** (H1, M1, M2, M8; H2 in part): as decided above. `kel.ts` (`rotatedBelow`, `rotate` at a place two
  moves dispute), `who.ts` (`witnessSettle`), `recordStore.ts`/`recordIndex.ts` (a witness once), `identity.ts`
  (`PEOPLE_KINDS`).
- **Step 2, a browser removed is signed out** (H3): a passkey keeps the present key of the browser it was made in, as the
  app's approval named it (or as a browser-only person's join or recovery made it), and so does the session it signs
  in; the seats' sweep each minute ends, for each such key revoked (`Seats.browsersRemoved`), its passkeys (the last
  too: the person signs in again, approved), their sealing of the keys, and its sessions. Passkeys made before carry no
  key, and go only with their seat, as before. M6 was left to the owner: giving each browser approved from another a key
  of its own works only where the approving browser holds the identity (someone who uses only browsers); for someone
  with the app, it means either that browser waiting for the app's approval before it changes who is in a workspace,
  or keeping the copy and not revoking it as the browser signs out (step 6: the first).

- **Step 3, keys kept** (M3 in part, M4, L1, L2): a line pasted puts the recovery key here aside only where the line's
  log no longer waits for it (used in a recovery), never after a move, and never deletes it (`recoveryUsed`); the mark
  that an identity was made here is written before the identity, so one stopped before its recovery key is kept says
  *missing*; `person.json` is written by `writeAtomic` and `createOnly` flushes before it links, so a power cut leaves
  neither empty; `keyFromSecret` makes the public half from the seed again and takes no key whose halves differ. Left
  of M3: a move does not carry the recovery key (the pairing's answer would have to), so the device moved from keeps
  it, saying *on this device only*, with Save it…, and the new holder says *saved*.
- **Step 4, the Remove dialog** (W2, W5): it is told whether the device keeps your identity (`holds`, from your
  settings' `identityHolder`). A lost device that does not, or any where this one keeps the identity alone, held only
  its own key: removing it is enough, and no recovery is offered. One that does, or may (not said, or copies from
  before 0454), is recovered as before; where this device has not the identity's key, recovered first (this device then
  keeps it) and removed after, so its removal no longer asks for a line the person does not have. The wiki says so.
- **Step 5, your servers from any device of yours** (W1). Where the identity's secret is not here, a request to a
  server is signed by this device's own signing key over the connection (told apart from the identity's word), with
  the identity's vouch for that key beside its log (`serverAdd.ts`, `identityProof`, `checkIdentity`). The server
  counts it while the identity's log, as either side knows it, keeps the vouch (`vouchCounts`: a recovery leaving the
  device out ends it), and refuses a device removed from its person's devices in any workspace it holds
  (`PairedOptions.keyRevoked`, the hub's `keyRevoked`). A device's word does the routine requests: honour pairing
  words, list the people, hand over a workspace, leave. Changing the owner or admins (admin words, another's role, the
  owner) still needs the identity. A key held by a server (a seat) never asks so. A server from before this refuses a
  device's word; the app then says to update the server or ask from the holder. What this leaves: a device removed
  from your devices in workspaces the server does not hold, and whose removal no recovery has followed, is still
  counted there until one does, or until the server holds a workspace that says so.
- **Step 6, a browser approved from another** (M6), as the owner left it to be decided and this chat decided on the
  owner's *"Keep moving forward with whatever you recommend"*: no browser's present key is given to another. Where the
  approving browser holds the identity (someone who uses only browsers), the identity signs for the waiting browser's
  own present key, which the server checks as it checks the app's word (`/approve-here` with `present`), and the
  identity alone is sealed for it; the browser approved then has a key of its own, and its passkey is tied to it, as
  step 2 ties the app's approvals. Where the identity is in the app, the browser is approved with no key for changes to
  the workspace, and says to approve it from the app for one. A page from before that seals its own key is still
  taken as before.
- **Step 7, keys not lost on joining; a lost device's secret** (M5, M7). Joining with only a browser, the recovery key
  is shown first, while the keys are in the page alone, and the passkey seals them after; and the first sealing for
  the passkey a session was signed in by as it was made is taken however long after (`/vault`), any other only with
  the passkey used lately, as before. A lost device's revocation makes the workspace's secret anew unless a device
  still in made one since (`Identity.secretSince`): one the lost device made, dated ahead before its revocation
  reached the others, no longer stops it, as `applySecret` already passed it over. Since
  [0517](0517-the-secret-by-the-order.md), "since" is after the revocation in the workspace's base's order, where
  there is one, not by the date a clock gave it.
- **Step 8, your servers looked at after a recovery** (M9). A recovery tells each server of yours your identity's log
  now, as before, and marks each, in your settings' store (so on every device of yours), with *look at its people*
  until you open its People list: whoever had the identity's key may have made admins or an owner of their own, which
  the recovery does not undo there. Where the server no longer counts you, the mark says whoever runs it can make you
  its owner again from its command line. What this leaves: the server does not know which of its people the old key
  made, so it is the person's to look; undoing them by itself would need the server to keep who made each role, left
  for a step of its own.
- **Step 9, low findings** (L4, L6, L9, L11). A lost device's revocation makes secrets anew only where it counts
  (`cutKeys`). `/recover` says alike that a recovery cannot be taken here whether or not the server has a place for
  that identity. A code approved twice at once is approved by the first, the other refused, whole (`/approve-here`
  and the app's approval). The identity's line pasted for one request may come from a page at an `--allow-origin`
  origin (CORS allows `x-kuraa-identity`).
- **Step 10, the other low findings** (L3, L5, L7, L8, L10, L12). One change signed twice (a secure chip's
  signatures differ each time) is one change: events at one place with the same signed text are twins, followed as
  one, and what follows any of them follows it (`follow`). A recovery keeps no key this device revoked, but those the
  person takes back (`recoverPerson`'s `undo`). An ask from a seat (0467) dated before the computer started is
  refused, as one answered before it started again could be replayed. The account page's Sign out revokes a present
  key kept for that tab, as the app's does. A passkey the server refuses is said unknown to the authenticator where
  the browser can (WebAuthn's `signalUnknownCredential`), and a passkey step tried twice says so. A page giving up on
  its code for a new one withdraws it first (`DELETE /pair/<id>`), so an approval in its last seconds is refused, or,
  where it came first, taken. Left of L8: a key kept for a tab is not revoked when the tab is closed (a page cannot
  tell closing from reloading) or when its session ends elsewhere.
- **Step 11, what asks is said first** (W4). Words typed on the device holding your identity (Add a device…, Move…)
  open the device's request and stop there: what it is called is said, and nothing is signed for it until its person
  says it is theirs (**It’s mine**, or **Move it there**; `/api/person/asking`). **Not mine** signs nothing and leaves its
  words standing on the other device, to be typed again; the panel closed meanwhile says no. The pairing waits for the
  answer (`ASK_MS`, two minutes, on both sides: the exchange's own 20 seconds no longer run while a person decides). A
  browser approving another (Approve a browser) says what browser asks and how long ago (`waited`), and approves only
  on **Approve it**, as the app's approval already did.
- **Step 12, a browser approved from any device of yours** (W3). Where the identity's key is not on the device
  approving a browser's code (Settings › You › Add a device… › A browser, on a server), the device signs for itself,
  with its own key, the identity's vouch for it and the identity's log beside it (`deviceWhoFor`, `deviceApproveFor`;
  texts of their own, `kuraa-approve-who-device` and `kuraa-approve-device`), and the server takes it as step 5's
  servers take a device's word: counted while the log its workspaces know keeps the vouch, refused once the device is
  removed in any of them (`deviceWhoCounts`, `keyRevoked`). It approves the browser only into the place the person's
  identity approved there before, unchanged, and the browser has no key for changes to a workspace (its own key is
  vouched for by no one), as a browser approved from another without the identity has none (step 6); the app says so.
  A first sign-in on a server, where the person has no place there yet, is the identity's: the device asks for its
  line (428), as before. So a phone at hand approves the library's browser where the person has used that server
  before. What this leaves: adding a computer or phone stays the identity's, on the device keeping it or with its
  line pasted, as a vouch can be signed by nothing else (a device vouching for another would need workspaces to follow
  chains of vouches, left for a decision of its own).

## Order

1. Forks: H1, H2, M1, M2, M8.
2. H3 and M6: a browser one thing, removable.
3. M3, M4, L1, L2: keys kept.
4. W2: the Remove dialog.
5. W1: servers from any device.
6. M6: a browser approved from another.
7. M5, M7.
8. M9.
9. L4, L6, L9, L11.
10. L3, L5, L7, L8, L10, L12.
11. W4.
12. W3.
