---
status: done
area: people
changes: [0170, 0174, 0454, 0467, 0611, 0643]
replaces: [0172, 0533, 0583, 0587]
---
# 0702 · One holder and devices: the identity audit of 2026-12-13, and the model it leads to

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0708](0708-four-holes-in-the-identity-closed.md), [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md), [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md), [0723](0723-devices-confirmed-one-by-one-never-removed-by-default.md), [0727](0727-devices-of-before-removed-and-added-again.md), [0736](0736-renewing-without-the-recovery-key.md), [0761](0761-a-recovery-key-of-fixed-length.md), [0779](0779-an-x-wing-key-named-as-each-device-is-added.md), [0781](0781-a-server-devices-own-keys.md), [0795](0795-each-server-device-in-a-process-of-its-own.md), [0806](0806-the-recovery-key-opens-and-finds.md), [0912](0912-a-browser-on-a-server-made-from-your-devices.md), [0918](0918-an-operation-names-its-person.md), [0941](0941-junk-kept-out-of-the-heads-and-the-members-share.md), [0952](0952-accounts-by-who-and-new-accounts.md), [0969](0969-the-servers-limits-against-strangers.md), [1020](1020-the-log-begun-again-in-place.md) and [1058](1058-what-only-fraud-asked-for-taken-out.md).
<!-- /made -->

Follows [0453](0453-identity-review-of-2026-12-07.md) and [0473](0473-the-second-identity-review.md). Changes
[0170](0170-signing-in-to-a-server-from-a-browser.md) and [0174](0174-keys-a-server-holds-change-no-one.md) (no browser
seats for identities kept by their person), [0454](0454-one-place-holds-your-identity.md) (no copies of the identity's
key; witnesses removed), [0583](0583-a-browser-opens-your-workspaces-itself.md),
[0587](0587-a-credential-copied-to-a-seat-from-your-computers.md) and [0467](0467-a-seat-asks-your-computers-for-your-workspaces.md)
(undone), and [0611](0611-server-held-identities.md)/[0643](0643-passkeys-not-passwords.md) (the server signs; it lends
no key; the recovery key is the person's, never the server's alone). Keeps [0110](0110-the-owner-reads-everything.md): a
workspace's servers read it.

**Status: accepted (2026-12-13), amended the same day after a second review of the model; nothing built yet. Each step
below is a merge of its own, marked here as it is built.**

## What was asked, and decided

The owner asked for *"a comprehensive code audit of Kuraa's identity system"*. A first pass, scoped to what changed
since 0473, was set aside: *"Review everything, as if this is a completely fresh audit with no prior knowledge."* Four
readers then read the identity code layer by layer (keys and the identity's life; who is in a workspace; devices,
settings and servers in the app; the server and its pages), without the earlier reviews; every high finding below was
read end to end again in the code before it was written here.

On the findings, the owner decided, in turn:

- *"I am okay constraining browser-based functionality for self-managed identities, with fuller functionality for
  server-managed identities."*
- *"Users with server-managed identities implicitly trust the server, but users with self-managed identities should
  need to trust the server as little as possible (balancing privacy vs functionality/convenience)."*
- *"I want to avoid things like voting. Individuals decide about their own data."*
- *"For now, it's much simpler to just assume that servers are trusted by the workspace owner, which means all content
  is stored there. If we want trustless servers, it seems clear that implementing encryption will be necessary."*
- Of keeping browser seats for self-managed identities, as a key a server holds that only edits: *"Browser seats are an
  unnecessary complication, and individuals who want remote access can use server-managed identities."*

The model was then reviewed again, before anything was built, and the owner added:

- *"Every user has total control over their identity. Users may store their identity on a server and then treat that
  server as one of their devices."*
- *"Two fundamental kinds of trust still must be assumed: workspace owners are trusted with all workspace content, and
  servers (by extension) are trusted with whatever content the workspace owner gives them."*

The review found the model coherent, and eight places where it was not yet: old held keys becoming devices, a recovery
on a device that knows no log, a stolen-key move uncontested without witnesses, browsers on an account made devices,
the server's second role understated, *trust is about reading and keeping, never acting* forbidding what servers do, a
self-managed person's settings workspace not ruled out of servers, and *every key is a device's* forgetting servers'
own keys. With the owner's two statements it found two more: control over an identity is the server's while the server keeps its recovery key, and a server also
receives content when a member, not the owner, makes it their device. *"Amend 0702 with all of these."*

Asked then whether one holder still made sense, or whether an identity should be in several places, a server and a
computer both: what is in one place is the authority to change the identity, not the identity, which every device
carries; and that authority is already in two, the holder online and the recovery key offline over it. Several
holders would bring back the forks the audit traced most findings to, and make any one of them, stolen, enough. But
0702 had tied two choices together that are apart: where the holder is, and which devices are yours. A server can be
one of your devices without holding your identity, a device like a laptop, which no seat was. *"Yes, amend 0702 to
allow server devices."*

Three more were then agreed. Of a server that is your device: *"trusting a server is a bit like trusting a personal
device. If somebody malicious has control of my phone, they can act as me. If somebody malicious has control of my
server device, they can also act as me. Identity, including the right to revoke devices, however, remains with
wherever it (and the recovery key) is stored."* Of passkeys added by an email code, which reach an identity a server
holds: *"Understood and accepted, for users who want that convenience or organizations who want that centralized
control."* And of what is there now: *"This application is still in prototyping with no public users. If it makes more
sense to restart the records rather than plan complex migrations, that is acceptable."* It does: one break, below,
in place of a migration that would keep old marks honoured for good, hunt old browser keys and guard against old
versions. What follows is the record as amended.

## What the audit found

Read at 112788430. *Found twice* marks a finding two readers made apart.

### Why so many, after two reviews

What was found sits almost all where two ways of keeping an identity meet: a holder, a device vouched for, a seat, a
browser's present key, a browser-only identity, a server account, a move, a recovery, the records of a lost identity
(0686–0689). Each works on its own; their joins do not. Four causes run through them:

1. **A vouch does not say what kind of key it is for.** A computer's key and a browser's present key are vouched for
   with the same signed text; that a server holds a key is a mark beside it that can be missing.
2. **No device knows the identity's latest state.** Each decides on what has reached it, comparing logs by length or
   prefix; witnesses were added to settle the forks that follow, and each review since has found a hole in them.
3. **Devices act on their own on other people's records**: carrying spaces over, revoking keys in a dispute, giving up
   the identity to a move, joining what a server hands out.
4. **Limits are the workspace's, not each signer's**: one person filling them stops everyone.

### High

- **H1 · Approving a sign-in on any server gives that server what your computers have.** The identity vouches,
  unmarked and bound to no server, for whatever present key the server names (`http.ts`, `/api/person/server/approve`);
  that key is sealed your settings key (`settingsKeys.ts`, `sealedFor`), answered every workspace's entry with its
  secret (`hub-yours.ts`, `answerSeat`), and counted as a device of yours by other servers (`approvals.ts`,
  `deviceWhoCounts`). Any https address will do, and a `kuraa://` link can fill it in.
- **H2 · A recovery line already used forks the identity's log.** `recoverPerson` (`person.ts`) rotates after the log
  the line and this device know, never the workspaces'; an old printout pasted after a recovery makes a second rotation
  at the same place, a dispute nothing then settles, every vouch and revocation refused.
- **H3 · A recovery keeps the thief's keys and can drop the person's.** The keys it keeps are those that count as the
  person now (`knownKeys`), which a thief holding the key decides: theirs listed and ticked, the person's left out after
  a thief's move, none at all in a dispute.
- **H4 · Anyone once lent an account's key can delete the account, and the only recovery key with it** (found twice).
  `Accounts.remove` (`accounts.ts`) takes any log that moves the identity off the keys held there, resolved alone, a
  move by the current key enough; `/key` lends that key to any device with an "act" grant.
- **H5 · An admin can make themselves a reader of others' private spaces** (found twice). Removing someone and signing
  `continues` naming oneself makes every device that may change a space of theirs swap them in by itself
  (`continuity.ts`, `carryOverSpaces`); `mayRecognise` is not asked again there.
- **H6 · One member can freeze the policy, and so never be removed.** `evaluateInOrder` (`judging.ts`) counts every
  operation toward `OPERATIONS_MOST` before asking whose its signer is; a batch over it is refused whole, everywhere.
- **H7 · A removed or stolen device captures whoever opens a link it made.** The joiner counts the link's maker as in
  and never holds its welcome back (`welcomes.ts`); removal closes only the links the person joined by.
- **H8 · A browser-only person's identity key goes to shared computers, and to any box the server names.**
  `approveAsked` (`apps/web/src/auth.ts`) seals the identity's secret for the browser approved, kept in a shared
  computer's tab unsealed; the box comes from the server.
- **H9 · Removing a browser leaves the passkeys and browsers it added signed in** (`web.ts`, `/passkeys/finish`,
  `/approve-here`; `seats.ts`, `browsersRemoved`).

### Medium

- **M1** · An account's approval can be phished: anyone makes an ask naming any identity and a device name of their
  choosing; an "act" grant returns the identity's key; the page says "make a change", and nowhere not to give its code to anyone.
- **M2** · An account is its email: a six-digit passcode adds a passkey; passkeys cannot be listed or removed, and one
  used never ages out; identity and recovery keys lie in `accounts.json` unencrypted.
- **M3** · After a recovery the identity's key is the printed recovery key, marked *only here* (`recoverPerson`).
- **M4** · Logs compared by length and prefix (`holder.ts`, `self.ts`, `approvals.ts`, `importPerson`): a device that
  took a move a recovery undid stays stuck; a longer superseded line pasted replaces the identity and deletes its key.
- **M5** · In a dispute a holder revokes every key of its person (`droppedKeys`), and they count once it settles.
- **M6** · The holder gives its key up to a move it never made, silently (`followLog`, `adoptLog`).
- **M7** · A device whose identity item left the key store believes it holds the identity, and every way back refuses.
- **M8** · Move… back from a server keeps whatever keys the server lists (`account-routes.ts`).
- **M9** · Move-in whose last answer is lost leaves the server and the device each holding; it takes a log not checked
  against the workspaces', and a second account for an identity already kept.
- **M10** · An act through a workspace, for an account-held identity, always fails: the grant is used twice
  (`hub.ts` and `http.ts` both run `accountLentFor`).
- **M11** · An account's copy of your settings is kept once, its secret stale after a device removed as lost.
- **M12** · A dropped admin key still grants invite links in the policy (`judging.ts`, the granter unchecked).
- **M13** · Someone removed rejoins by any open link for anyone, and their cutoff is erased.
- **M14** · A group admin's link admits to the whole workspace.
- **M15** · `founded` records are taken from removed members, shown as fact, up to 2 MB each, counted toward the
  people-records cap.
- **M16** · Anyone on the DHT can stop pairing: three tries an offer, 2048 meeting words, four offers tried.
- **M17** · Approving a browser by a device's word skips 0578's confirmation.
- **M18** · Identity headers are acted on before the Host and token checks (`hub.ts`).

### Low

A `keep` over 1000 keys makes an unreadable move, then a key deleted; pasted keys outlive their request; reading a log
costs its length squared; `rotatedBelow` misses a twin's rotation; 0578 asked before the asker is seen; the recovery
key deletable unasked; *the first approval stands, whole* not whole; given links raced or stuck for 90 days, limits
passed by hand-overs at once; the push relay unauthenticated; bounded maps flushed, an address locked out by anyone,
mail to any address, seats unbounded by a link; which identities a server keeps found out; *don't ask again* letting a
page run commands; a server-held key able to raise `rules`; an old folder permission reusing another's space; the
sign-in code in a URL path.

### Sound

The key log's rules (a rotation over moves, twins, cutoffs for vouches and revocations); every signed text its own,
bound to its workspace, genesis or server; P-256 with low s, Ed25519 canonical; policy operations bound to their
workspace and judged in the base's order; reads enforced on what is sent (`serveGit`, spaces brought, rooms); the
workspace's secret made anew on a removal and never sent to a device out; pairing's OPAQUE; the host API's token, Host
check and CORS; sessions and WebAuthn; key files written whole, the key store never taken for empty.

## The model

### Principles

1. **You decide where your identity lives, and can always take it back.** Its holder is a device of yours or a server
   you chose, and you may move it between them. The recovery key is always yours, kept by you outside Kuraa: no
   device or server keeps it, sealed or not (*Decided*, 3). With it you rotate away from any holder, a server that
   refuses, misbehaves or is gone included.
2. **One holder signs; the identity's key is never copied.** The key leaves its holder only by Move… (a new key made
   where it goes, nothing copied), and by Move… back from a server, which moves it on at once to a key of the device's
   own. Nothing else exports, pastes or lends it.
3. **Every key that signs as a person is a device's.** A device is the person's own computer or phone, or a server
   they made one of theirs: by keeping their identity there, or by their holder adding it as a device. There is one
   kind of device key, wherever it runs: no seats, no present keys and no held keys. A server's own key, as a member of a workspace (0099), signs as the server, never as a person.
4. **The log is gathered before an identity act.** Recovering, moving, importing and approving first take the
   identity's log from the workspaces and the person's servers, and judge it with what is here as one (`resolve` of
   both); refused where it cannot be had or does not agree. No log is ever judged by its length.
5. **A device acts by itself only on its own person's word.** What another person's record would have it do is put to
   whoever may decide.
6. **Limits are each signer's**, so a flood refuses only its maker's.
7. **Trust in content is never trust in identity.** Whoever is given a workspace's content reads it; no one signs as
   anyone but themselves. A server acts as itself, in bounded ways: admitting by links an admin signed, publishing,
   relaying wake-ups, running work a device sends it (0368). It signs as a person only as a device of that person's,
   because they made it one.

### One kind of identity: where its holder is, and which devices are yours

There are no longer two kinds of identity, only two choices, made apart: where the holder is, and which devices are
yours, a server among them if you like.

| | Holder on a device of yours | Holder on a device of yours, a server one of your devices | Holder on a server (an account) |
|---|---|---|---|
| Your other devices | vouched for by the holder | vouched for by the holder, the server too | vouched for by the server |
| An act needing your identity | done on the holder, after *confirm it is you* (0578) | the same; never on the server | signed by the server, for the one act its page names, after your passkey |
| The recovery key | yours | yours | yours: given to you, kept outside Kuraa |
| A browser | none: the app, on a computer or phone | a session on the server | a session on the server |
| Trusting the server | with the content it is given | with what a device of yours has: your settings, credentials and workspaces, and signing your work in them; never your identity | with acting as you while it holds your identity; leaving needs nothing of it |
| Moving the holder | Move… to a server | the same | Move… back to a device |

Someone who wants to work from any browser makes a server one of their devices, keeping their identity themselves or
on it; someone who wants no server to act for them uses the app, on a computer or phone (phones run the app, as
first-class hosts). Moving the holder leaves the identity the same: its workspaces, its devices and its name stay.

**Why one holder.** The identity, its log, its name and its devices, is on every device of the person's, and each signs
their work. Only the authority to change it (vouch, revoke, name, move, rotate) is in one place, and it is in two
already: the holder, online, and the recovery key, offline and over it. Several holders could each sign at one place
in the log, forks that something must settle, as witnesses tried; any one stolen would be enough. Acts wanted from a
device that does not hold are done on the holder (*Decided after the steps*, 2), not given a second authority.

### Trust in content

Two trusts are assumed, and nothing in the model goes further than they do:

- **A workspace's owner is trusted with all its content**, Only-you files too (0687), and so are the admins they make,
  who may admit people and servers.
- **Whoever is given content is trusted with it, and with the devices they keep it on.** Content goes from the owner
  (or an admin) to the members and the servers they admit, and from each person to the devices they choose. A server
  a member makes their device, keeping their identity or not, holds every workspace they are in, including workspaces
  whose owner never chose that server, as their laptop would.

Every workspace says where it is kept and through what: *"Kept on* server*, which can read everything in it, Only-you
files too"*, and, of each member one of whose devices a server is, *"Ana works through* server*"*. Servers that do not
read need encryption (0073), and would be opened in the app alone: a page a server sends is the server's to read.

### What a server is

Three relationships, any of which one server may have with different people at once:

1. **A host, chosen by a workspace's owner or an admin**: it keeps and syncs the workspace, publishes it, relays
   wake-ups and runs work sent to it, with a member key of its own. It reads everything there and signs as no person.
2. **A device of the people who made it one**: it holds their settings and every workspace they are in, signs their
   work as them, and is the device their browsers work through. For those who keep their identity on it (an account)
   it is also the holder, and acts on their identity for the acts they approve by passkey; for those whose holder is
   elsewhere it never does.
3. **Run by its own admins**: its accounts, invitations and settings (0638, 0642).

### What a server knows of someone who has not made it their device

The workspaces it was given as their host, which it reads (0110), and so their device keys as members; the addresses
and times of their devices' syncing; push wake tokens, where a phone asks it to wake others. Never their identity's
key, their settings workspace, their credentials, or the list of their workspaces elsewhere: a person's settings
workspace goes only to their own devices, never to a host.

## What goes

- **Browser seats**: signing in from a browser by the app's approval (0170, its codes as 0172's words), the seat's key
  and its vouch, *Approve a browser* and Settings › You › Add a device › A browser, the device's word for a browser
  (0473 W3). A browser reaches you only through a server that is your device.
- **Browser-held keys**: present keys (0174 step 3), the identity made, sealed and recovered in a browser (`/join`,
  `/recover`, the vault), the identity sealed for another browser (0473 step 6), keys kept for a shared computer's tab
  (0173), the page's quiet signing for its seat.
- **Held keys** (0174): the held vouch, the `held` record, the held checks in judging (rules 14), `browsersRemoved`.
  They can go, held checks too, only because of the break (below), from which no vouch made before counts at all;
  kept without it, an old seat's vouch read without its mark would make a full device. Not a server joining a
  workspace as a member, with a key of its own (0099): that stays.
- **Your settings, credentials and workspaces opened from a server** (0583, 0587), and a seat asking your computers
  (0467).
- **Copies of the identity's key**: the `kuraa-id:` line, shown and pasted (`x-kuraa-identity`, `withIdentityLine`), and
  the server's lending (`/key`, `x-kuraa-account-grant`, `withIdentityKey`).
- **Witnesses** (0453 H2, 0454 step 6, 0473): with no copies, a fork needs a stolen holder or server; a recovery
  outweighs any move (as now), and two moves at one place stay a dispute until one. What they settled is settled by the
  holder instead (below: it counters a move it never made). Written up in its step before it goes.

## What comes

- **Recovery as one procedure**: the log gathered (principle 4); a recovery key a known rotation revealed refused; the
  keys offered those vouched along the chain kept, to its place, each with who vouched for it and when; the rotation;
  then a move to a key made here, so no printout is the identity's key; your servers told. Marking the recovery key
  saved asks *confirm it is you*. A recovery made where no log can be had (a new computer, offline, no peers yet) is
  kept, not published, until the log is heard from a workspace or a server; then it is judged with it, and let go of
  if the recovery key it used was revealed already.
- **The holder tells, keeps its key, and counters**, where it sees a move from its own key it did not make: it does
  not follow it, keeps its key, and says so in You, with **Stop the move**: a move of its own at the same place, so the
  two stand as a dispute and the identity is frozen, not taken, until its person recovers. The person's act, not the
  device's alone: the key store gives the identity's key only for an act the person starts (0578). Each move the holder
  makes is written down before it is sent (`moves-made.json`, beside the identity), so a Move… of its own cut short is
  known as its own, never countered. Only where the holder keeps the identity alone (`only`): a copy from before
  (0454) follows another copy's move, as likely its person's own, until the break ends copies. A recovery after the
  move is followed, as a rotation outweighs any move.
- **The server as holder, wholly**: one signing route, for a stated act (a vouch, a revocation, a name, a request to a
  server), approved by passkey on a page that names it (*Remove iPhone from your devices*), for the app and the browser
  alike; the server a device in its person's settings workspace (their settings in its browsers, kept up to date);
  the devices it vouched for and the keys it revoked kept by it; passkeys listed and removed; account keys encrypted
  at rest, by a key kept apart from the data folder; the recovery key made in its person's browser, never seen by
  the server, and given to them or kept sealed by their passkey (sealed once for each passkey, never for one an email
  code added; where a browser cannot seal by passkey, given); a passkey added only in a session a passkey or a device
  of yours began, or by an email code only where the person chose that, or the server's admins chose it for its
  accounts, said plainly on the page as letting whoever reads the email act as them; an account deleted only on a
  rotation that continues its own log; move-in finished once whatever is
  retried; Move… back keeping only keys this device sees as yours.
- **A server as one of your devices**: from Settings › You › Your servers, a server you paired with (0442) made a
  device of yours, on the holder, after *confirm it is you*: vouched for like any device, its key bound to that server
  and made there, the server's admins allowing it as they allow accounts (0642). It joins your settings workspace and
  your workspaces as your device, and asks a passkey of you on its page, made with a one-time link the holder gives.
  It never holds your identity's key and asks nothing of it: an act on your identity from it says which device holds.
  Removing it is removing a device: revoked by the holder, it lets go of your settings and workspaces and ends every
  session and passkey of yours there. A server that is your device can become your holder by Move… to it, and stop
  being one by Move… back, staying your device.
- **A browser is a session, not a key**, on a server that is your device (holding your identity or not): it signs in
  with your passkey on the server's page, no code, and works through that device. It has no key of its own: the
  server lists each session and passkey, and ending one (on the page, or from any device of yours) ends it at once;
  a passkey added in a session goes with it.
- **Membership**: spaces carried over to a new identity, places given back, keys revoked in a dispute, all as
  proposals to whoever may decide (H5, M5); operations and records counted per signer (H6, M15); a link's maker held
  back like any welcomer, and links a removed device made closed with it (H7); a dropped granter refused (M12); a cutoff
  kept on rejoining (M13); a group's link admitting only to the group (M14); `founded` only from someone who left.
- **Said plainly**: where each workspace is kept, and that its servers read it; which members work through which
  server; when a server is made your device, that it is trusted as your phone is: whoever controls it can read your
  settings and credentials and act as you in your workspaces, but your identity, and the right to remove the server,
  stay with your holder and your recovery key; on a server's account page, that while it keeps your identity it can act as you, and how to
  leave it.

## What is lost

- **A browser on a server that is not your device**: a browser works only through a server you made one of your
  devices, never on one that only hosts your workspaces.
- **The identity's line** as a backup or to paste: the recovery key is the backup.
- **Changing your identity on a device that does not hold it**: it says which device does (later, perhaps, asking the
  holder to sign, confirmed there).
- **What was there before the break** (no public users, merit over compatibility): seats, browser-only identities,
  accounts' old keys, and the vouches for devices, which each holder makes anew (below).
- **Without witnesses**, someone with a stolen holder's key freezes the identity until its person recovers, where today
  they take it over (M6).
- **An account recovered by its email alone**: the server no longer keeps a recovery key it can use by itself. Someone
  who loses their passkeys and their recovery key has lost the identity, as with one kept on their own devices.

## The break, not a migration

There are no public users, so the identity model changes at one release, a break, and nothing older is carried
forward to be honoured or guarded against. Workspaces keep their content and history; what restarts is what says who
is whose.

1. **Older versions refused.** The release does not sync with versions before it, nor they with it, so no old app can
   vouch the old way for a key that new devices would count.
2. **Each identity rotates once**: a new identity key and a new recovery key, made where they will stay (on the holder;
   for an account, the recovery key in its person's browser). Every copy of an older key, a pasted line, a lent key, a
   seat's, a vault's, is worth nothing after it. With the new recovery key, while it is in hand, its **backup key** for
   sealed spaces (0073): an X25519 key derived from the recovery key (HKDF, a label of its own), so there is nothing
   more to save, and the recovery key's public half stays unrevealed; the rotation names the backup key's public half,
   and every later recovery's rotation names the next. A convenience: nothing uses it until sealing is built, and later
   it would need everyone to give their recovery key again.
3. **Devices counted afresh.** From a new rules version, marking the point in each workspace's policy, a device counts
   only by a new statement that names it as a device of its person's; no vouch made before counts, held or not, seat
   or present key. Each holder vouches anew for its person's devices, the person confirming the list, a server among
   them where they choose. No old browser key needs finding or revoking. The new statement also names the device's
   **encryption key** (0073): an X25519 key of its own, made on the device and kept beside its signing key, with the
   device's proof, as `keyProof` is given now. A convenience: nothing uses it until sealing is built, and added later
   it would be a field and a protocol bump, as 0550's `keyName` was.
4. **What has no holder goes**: seats; identities kept only in a browser, whose people start again in the app or with
   an account (or move their identity there first, before the break, where they can); accounts kept, once rotated.
5. **Work already in a workspace stays as it is**, whoever's key signed it: step 3 checks how judging treats what keys
   no longer counted signed before the break, and keeps it.

## Order

Each step a worktree and a merge of its own, the wiki's pages (*Working together*, *Servers*, *Workspaces and hubs*,
*Running a host*) said again as each changes what they say.

1. **What cannot be undone, first**: H4 (an account deleted only on a continuing rotation; *built*); M6 (the holder tells, keeps
   its key and counters, its moves written down first; *built*: the counter is the person's, **Stop the move**, as
   the key store gives the key only for an act they start, 0578); principle 4 and the recovery procedure, a recovery without a
   log kept until one is heard (H2, H3, M3, M4); *built*: the log gathered from every workspace and judged as one, a
   recovery key a known rotation revealed refused, the keys offered with who vouched and when, a move to a key made
   there; a rotation beside another at one place never put on record (`publishIdentity`), which is how a recovery made
   where no log was heard is kept back. *Step 1 built.*
2. **The server as holder**: the signing route and its page, settings membership, passkeys listed and removed, keys at
   rest, the recovery key given or sealed (principle 1), move-in and Move… back (M1, M2, M8–M11); lending removed.
   *Built so far*: the server signs only named acts (removing a device, adding one, a new name), each named on the
   page that approves it, which says never to give its code to anyone; lending gone, and with it M10 (M1); Move…
   back with no key leaving the server, the device making the key and the next recovery key, and saying the keys to
   keep (M8); a move to a server kept before it is finished there and finished on the next try where its answer was
   lost, the server answering the same move again, one account for an identity, the log gathered first (M9); the
   settings' workspace kept as last handed, and handed again with its secret made anew (M11); passkeys listed for a
   device and removed by an act (never the last), added from a device of yours by a link good once, or by mail only
   where the person chose it (an act) or the admins did (`--accounts-email-passkeys`), those added so marked (M2); account
   keys sealed at rest (AES-256-GCM) by a key kept apart from the data folder (`--accounts-key-file`); the recovery key
   of an account made on the page made in its person's browser and shown to save, only its public half sent, the
   server never having it (*given*). Its sealing by passkey (PRF), so it need not be saved, was set aside: the
   recovery key is kept outside Kuraa (*Decided*, 3). Move… back's log judged as
   one with the account's, never by its length (M4). The server as a device in its person's settings workspace moves
   to step 3, with servers made devices (its copy of the workspace's link kept fresh meanwhile, M11). *Step 2 built.*
3. **The break, devices only**, in four merges, so `main` works after each: (a) the identity's line retired; (b)
   servers made devices by their person's holder, a server's seat being one already in all but its vouch; (c) the
   old ways in removed (browser seats by code, present keys, browser identities and the vault, held seats), browsers
   left as sessions on a server that is your device; (d) the break as above, a new rules version, held keys and their
   checks in judging going with it, with the release's telling (H1, H8, H9; M17). With it, as
   a convenience for 0073, each device's encryption key in its statement and each person's backup key in the
   rotation. *The line retired*: no route copies or takes it (`/api/person/export`, `/import`, the command line's
   `person export`/`import`, the `x-kuraa-identity` header and its CORS allowance, which now allows the account's
   grant instead), and a line typed where words or a recovery key are taken is refused, saying why; a device that
   lost its key, or whose keys were deleted as its person signed out, signs in again by its recovery key or by words
   typed on the holder. M18 goes with it: nothing pasted reaches a request. `exportPerson`/`importPerson` stay for
   tests alone. *A server made a device*: from Your servers, on the holder, after *confirm it is you* (`device-key`,
   then `device`, as the identity): the server names its seat's key (made now, kept ten minutes, where the person has
   no seat), the holder vouches for it unmarked, as a device (not held), with the settings' store to take, and the
   server answers a link good once for an hour (`/auth/device#…`), which makes a passkey in a browser and signs it in.
   Its owner and admins, and anyone in one of its workspaces, may; removing it from your devices ends its seat
   (`endedWhy`, as before). *Browser seats by code removed* (c, first part): no page shows a code for the app or
   another browser to approve (`/auth/api/pair*`, `/approve-here*`, `/api/person/server/ask` and `/approve` gone,
   with their messages and counts); the app's *A browser, on a server* makes the server one of your devices by its
   address (its `/auth/api/info` saying its key for asks), as Your servers does, for anyone in one of its
   workspaces; an account's browser is signed in by the account's passkey alone, its seat's key vouched for by the
   identity the server keeps. A seat marks its key held only where its vouch says so, so a server made your device
   changes who reads what as a phone of yours would. *Browser identities removed* (c, second part): no identity is
   made, recovered or kept in a browser (`/auth/api/join*`, `/recover*`, `/vault`, `/present` gone, and the page's
   identity, present keys, box and PRF sealing with them), nor a seat of the kinds `browser` or `held` (a server's list
   of seats drops them; their people make it a device again); someone with only a browser has an account (0611). The
   page asks no passkey to confirm a change (the present-sign dialog gone), and no longer opens your settings' sealed
   part itself (0583, 0587's browser half). The host's present-key signer and its routes (`/hub/api/signing`,
   `you/sealed`, `you/box`), which nothing now starts, go in (d) with held keys, as their checks are one; there a
   seat that is your device signs your workspaces' ask (0467) with its own key. *Present keys gone from the host* (d,
   first part): its present-key signer, `/hub/api/signing` and `you/box` removed, and with them a present key's vouch
   passed on and its entries (a policy change, a grant, a path's rules) signed by it; a seat signs your workspaces' ask
   with its own key, and a held key is still refused where it was, by the same check, until the new rules version
   drops it. A seat changes your settings unsigned until it signs as a device (the second part). *Devices counted
   afresh* (d, second part): a device's statement is a vouch naming its **box key** (0454's X25519 key, made on the
   device, already kept beside its signing key: the encryption key 0073 needs, so no other is made), which the identity
   signs as `kuraa-device` and the device's key signs too; every vouch made since names one (its own on the holder;
   by words, the request carries it; a server's seat, its `device-key` answer; an account's devices, as they sign in).
   From rules 17 (`DEVICE_RULES`), each operation judged by the rules as judged up to it, a key is a person's only by
   such a statement, and none is held: what keys counted before signed before the `rules` operation is judged as it
   was, and nothing they sign after it changes the workspace (their cut). The owner's device raises a workspace to 17
   only once it and every device in the workspace have their statements, so the raise takes no one's place; until then it stays at 16, and
   a device stated by an older holder, or one left over, keeps it there until its holder states it (the fourth part)
   or it is removed. Commits keep their judging (a key before the break is its person's past word, as a revoked
   key's); revoking what its person does not confirm is the fourth part's. Protocol 20, nothing older synced with.
   A box key replaced (its file damaged) leaves the statement naming the old one until its holder states it again.
   *Each identity renewed once* (d, third part): an identity's log names its **backup key** (`backup`, the X25519
   public half of HKDF-SHA256 over the recovery key's seed, info `kuraa-backup-key`) in each event that commits to a
   recovery key, an inception and a recovery's rotation, never in a move; made alike on a computer (`backupOf`, the
   host) and in a browser (`apps/web/src/recoveryKey.ts`), so an account's browser names it as it makes the account or
   moves it out. An identity held here whose log names none is from before: *Settings › You* asks once to renew it, by
   recovering it with the recovery key (filled in where it is still on the device), keeping the devices that are its
   person's; the rotation gives it a new key and recovery key, so a copy of an older key is worth nothing, and names
   the backup. An account's identity made before is renewed by moving it out, or with the fourth part.
   *What a browser opened, gone* (d, fourth part, begun): the 0583 and 0587 browser half (`you/sealed`, `yours/noted`,
   `yours/opened`, an entry given with a copy, `/api/credentials/copied`, the page's `openedYours.ts`), inert since no
   browser holds a key of yours, removed, a seat asking your computers as before; and the `heldByServer` option a seat
   ran with, as a seat is vouched for as a device: a held mark of before is still judged as it was up to rules 16.
   *Devices confirmed* (d, fourth part): each device says its box key in your settings already (`box:<signing key>`,
   signed by that key, 0454), so the holder needs nothing more from it. *Settings › You* lists, on the holder, your
   devices not stated (a vouch of before, no box), each to tick: one ticked is given a statement (`statement:<signing
   key>` in your settings, the identity's vouch naming the box key it said), which it takes as its vouch, as one given
   by words, and says in each workspace; one left unticked is removed, as *Remove…* does; one whose box key your
   settings lack yet (not opened since) waits, said back. Once every device in a workspace is stated, its owner's device
   raises it to 17. *A seat signs* (d, fourth part): what a page changes in your settings through a seat is signed by
   the seat's own key, a device of yours, as a computer of yours signs its own, so your computers take it; the seat
   still opens nothing sealed in them, which waits for 0073.
4. **No witnesses**: written up first, then removed. *What they were* (0453 H2, 0454 step 6, 0473 H1, H2, M1, M2): each
   device of a person's signed a `witness` record for each change in their identity's log it made or took first; where
   two rotations or two moves met at one place, the one witnessed by more of the keys that were the person's before it
   (vouched for along the log, not revoked, kept by every change, no server's) was theirs, a key witnessing both counted
   for neither, and even or none was a dispute. *Why they went*: each review found a way round them (a thief's keys
   vouched for by a key moved from, a device the thief's recovery kept, a seat's key, a witness counted twice), and with
   one holder and no copies a fork needs a stolen holder, which a count of the person's own devices cannot tell from
   the person. *What stands instead*: a recovery outweighs any move (a rotation below one of two moves is the recovery
   key's word for it); two rotations, or two moves with none below, are a dispute, so the identity is frozen, never
   taken, until its person recovers; and the holder stops a move it never made. *Removed*: making them (each device's
   `Self`, `Identity.witness`) and judging by them (`witnessSettle`, the `settle` of `resolve`); a record of before is
   still read, and kept in a workspace's base as its history is, settling nothing.
5. **Membership**: H5, H6, H7, M12–M15, and M5. *Counted per signer* (H6): a policy judges every operation it holds up
   to `OPERATIONS_KEPT_MOST` (20 000; a batch past it refused whole, as before), and counts toward `OPERATIONS_MOST`
   only those of people neither the owner nor an admin, each such person at most `SHARE_MOST` (1 000): past their share
   or the whole, theirs do not count, so one member flooding it freezes nothing an admin does, their own removal
   included. Many identities at once can still fill what is kept, a limit kept (*Known limits*). *Links closed with
   their computer* (H7, M12): a join by a link whose grant was signed by a key dropped before it counts for nothing
   (`droppedKey`), and no device lets anyone in by one (`refuseGrant`). The link's maker is not held back as another
   welcomer is (0670): tried, a device joining that met only the maker gave its own to no one, for good; a removed
   computer that has not heard of its removal still captures whoever opens a link it made and meets no one else
   (*Known limits*). *A cutoff kept*
   (M13): someone taken out by another comes back by a link for them alone, or an admin's adding them, not by a link
   for anyone (`takenOut`); one who left by themselves, by any. *A group's link* (M14): a group admin's link, not the
   workspace's admin's, puts in its group only someone already in the workspace (`groupLink`). *Where it went on*
   (M15): a `founded` record from a device out is taken only where its person left by themselves (`left`, as the
   policy's `takenOut` tells), its places bounded as group names and IDs are. *Proposals* (H5): spaces still naming
   someone who goes on as a new identity are carried over, and places given back to those who came to a workspace
   founded again, only as whoever may change them accepts (*People*: Accept…), the founder's own devices giving back
   the places they said; never by themselves. *A dispute revokes nothing* (M5): a holder revokes no key of its person's
   while its identity is in dispute (`droppedKeys`), as no vouch counts there. All under the rules as they are: the
   break, not a rules version.
6. **The low findings**, each as its place is touched; M7 and M16 with them. *A key gone from the key store* (M7):
   asked for and not there, the identity's file no longer names it, so the device no longer says it holds the identity
   and the ways back (recovering it, moving it here) are open; said so, in words. *Four pairing words* (M16): the
   nameplate is two words, one of some four million places to meet, so no one can watch them all to spend each offer's
   three tries or answer as a decoy; the secret stays two words, protocol `kuraa-pair/2`. *Low, on this device*: a
   rotation or move keeping more than 1000 keys refused before anything is signed or let go of; keys no longer lent
   from one request to the next (`identityAct` keeps nothing past its act; the approvals that lent them went with 3c,
   and the presence asked before the asker was seen with them); a log read in steps that grow with it, not its square;
   a recovery after either twin of a move seen; a key a server holds no longer raising `rules`; an old folder
   permission's files put in a space of this person's own, never another's; a command a link names always asked,
   whatever *Don't ask again* says; the recovery key removed only once its person says it is them; links handed to a
   server for a workspace at most `HANDED_A_DAY_MOST` a day, its rounds three seconds apart. *Low, on a server*: the
   wake relay takes no more phones than it may, dropping none for one more (a full relay refuses, 503), and writes its
   file at most once a second; the workspaces it gives changed one at a time, so no link is handed to two people nor
   put back once handed, and a link the workspace refused (used, revoked: `LinkRefused`, which the app says as it
   next asks) dropped and another handed, at most `REPLACED_MOST` (3) times for a person; workspaces handed over at
   once each counted against the others' limits (0699) until its join ends; a passkey of another seat's refused before
   a browser is vouched for or approved; nothing said of which identities it keeps before a passkey is used (the
   ask's page names no one and lists no passkeys, and `/remove` answers alike); the counts a limit rests on (wrong
   passcodes, mail sent, tries a minute) never let go of for another's, stale ones dropped and, full still, refused;
   passcodes mailed at most ten an hour from one address and a thousand from all. Already met: a move here of an
   identity kept under another address (refused since M9); the sign-in code in a URL (no code since 3c); seats made
   by a link (one seat a person, by their account). *The recovery key never the server's* (the owner, 2026-12-13: kept
   by its person outside Kuraa, theirs to lose): an account is made only with the recovery key its page made in the
   browser, none made on the server for a page or app that gives none; one a server kept for an account made before
   is dropped, unread, as the server next reads its accounts (the owner: *"drop the old keys"*), so Move… back is a
   move alone. Such an identity's recovery key is then no one's: nothing can rotate it, and its person, losing their
   passkeys, goes on as a new identity (0686).

## Decided after the steps

What was left undecided here, decided by the owner once the six steps were built (2026-12-13):

1. **The owner still reads Only-you files** (0687, 0110) until 0073 is built: *"Wait for 0073. Keep owner full access
   for now."* There the owner reads what they are a reader of, unless the workspace's rule says they read everything.
2. **No device asks its holder to sign an act**: *"Don't do this now. This is, at most, a UX convenience. It doesn't
   actually add anything, and it comes with risks."* An act is done on the holder, or after Move… to the device.
3. **The recovery key is the person's alone, outside Kuraa**: *"Recovery key should always be with the person kept
   outside the kuraa ecosystem. That's fundamental. If they lose it, that's on them, and account continuity is the
   better way forward."* No server keeps it, unsealed for recovery by email or sealed by a passkey (PRF); the device
   where it is made keeps it only until its person says it is saved (0577). Lost with every way back, the identity
   is gone, and its person goes on as a new identity (0686, 0688).
4. **Encrypted spaces** are 0073's, amended 2026-12-13: of it, only its keys came with the break, as a convenience
   (*The break*, steps 2 and 3; the owner: *"add backup keys and device encryption keys to 0702 as a convenience"*);
   sealing itself is additive, a later protocol and rules version, and needs no break. See *Trust in content stays with
   the owner*, below.
5. **The device key in the key store** (0696 step 2): built (*"Yes, move forward with this"*).

## Known limits, kept

*Confirm it is you* asks nothing on Linux, on a Mac without a password, or without Windows Hello, and Windows' and
Linux's key stores let any program of the same user read them; where several people use one login it proves the
login, not the person. All acts rest on the holder, so a weak key store where it runs weighs more than it did.
While a server keeps someone's identity, its admins can act as them; the recovery key bounds that, it does not prevent
it. Commits are judged by the policy as it is now, not as it was when made. A space whose readers
name a group is open to the workspace's admins, who may join any group. A policy keeps at most `OPERATIONS_KEPT_MOST`
operations however many signed them: many identities made to flood it at once still freeze it, as one member no longer
can (H6). A computer removed while offline, stolen say, that has not heard of its removal, still lets in whoever
opens a link it made and meets no other device, and takes what they write (H7): its links refused everywhere else, it
is theirs alone until they meet another device of the workspace, which tells them it is out. Someone an admin let back in by a link for them alone has
their removal's cutoff erased, as before (M13): the admin chose so. Anyone can spend an address's ten wrong passcodes for the day (0694), locking its passcodes,
not its passkeys: the cost of a guess limit by address. Codes and questions waiting (ten minutes each) can still be
pushed out by a flood from many addresses, to be asked for again; and a flood of passcodes asked for from many
addresses holds every passcode back for the hour.

### Trust in content stays with the owner

0702 is about who controls an identity. Trust in content it leaves where it was, on purpose: *"Trust over content is
still concentrated in the workspace owner and, by extension, any server they delegate. This is a known and deliberate
limitation"* (the owner, 2026-12-13). The owner asked whether removing it would take encryption and ownerless
workspaces, each with its own complexity and risk. Both have costs; they answer different trusts, and the second may
not be needed:

- **Encryption (0073)** answers servers' reading, and the owner's. Each space's content key sealed for each device of
  each reader: keys made anew on a removal, protecting only what comes after (git's history cannot be re-encrypted
  without new hashes), and a key lost with its devices losing what it opened, unless someone else keeps a copy, a
  trust again; an established group-key protocol (MLS, RFC 9420) rather than one of Kuraa's own. Encrypting each git
  object would leave the server no deltas, diffs, merges or collection; encrypting where content is stored and synced
  instead (plain repositories on devices, sealed bundles on the server, as git-remote-gcrypt does) leaves git as it
  is. A server that cannot read can neither publish, nor run work (0368), nor serve browser sessions, nor search: a
  fourth relationship, a blind relay that keeps and passes on. Who syncs, when and how much stay seen. Spaces sealed
  for their readers alone, the owner not among them, end the owner's reading of what is not shared with them, Only-you
  files meaning only you, while the owner still governs: so encryption alone answers *individuals decide about their
  own data* for reading.
- **Ownerless workspaces** answer the owner's governing: who is admitted and removed, which servers keep it. Without
  one authority nothing settles two members removing each other at once, but a rule that picks (a vote, seniority) or
  a workspace split in two: the identity's fork again, a workspace wide. Not pursued unless governing, not reading,
  proves to matter.

With encryption, what is left to trust in an owner is availability (they may remove you, or stop keeping the
workspace), not privacy: your own copies stay yours, and your identity was never theirs.
