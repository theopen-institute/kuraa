---
status: done
area: people
changes: [0073, 0170, 0174, 0611, 0643, 0702]
---
# 0709 · A server's keys open only while you are there

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0710](0710-work-on-your-server-runs-to-its-end.md), [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md), [0743](0743-the-keys-in-a-signer-of-their-own.md), [0795](0795-each-server-device-in-a-process-of-its-own.md), [0805](0805-a-passkey-added-by-mail-waits.md), [0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md), [0871](0871-nothing-sealed-to-a-box-key.md) and [0968](0968-the-servers-limits-against-strangers.md).
<!-- /made -->

> Changes [0073](0073-encrypted-spaces.md), whose item 6 (*a server that is your device reads only while you are there*)
> was to be built with carriers and is built ahead of them, for both kinds of server-kept key; [0611](0611-server-held-identities.md)
> and [0643](0643-passkeys-not-passwords.md), whose accounts kept the identity's key where the server alone opens
> it; [0702](0702-one-holder-and-devices.md), whose server made your device kept that device's keys as they are, and whose
> passkeys added by mail now restore an account; [0170](0170-signing-in-to-a-server-from-a-browser.md), whose session
> cookie was SameSite=Lax; and [0174](0174-keys-a-server-holds-change-no-one.md), whose last "held" guards go.

**Status: asked for by the owner (2026-12-13), items 2.1 to 2.3 of the identity review after
[0708](0708-four-holes-in-the-identity-closed.md); built.** The owner chose to build 2.1 now for both accounts and servers
made your device, ahead of carriers, amending 0073's order; to require a PRF passkey where it seals; and then, for
accounts alone, that mail restores everything (below).

## What was there

1. **A server could act as you while you were away.** An account's identity key (0611) was kept in accounts.json,
   sealed by the server's accounts key (0702, M2), which the server reads at every start. A server made your device
   (0702) kept that device's signing key, box key, each workspace's device key and your credentials in its seat's
   folder, as they are. Whoever ran the server, or got into it while running, held keys that sign as you.
2. **Guards for keys "held" by a server** (0174) were left after 0702 removed held seats: refusals that refused nothing
   under rules 17, or repeated judging's cut under 16.
3. **Smaller holes on the server's web side:** an app's ask approved on the page said nothing of where it came from, so
   an ask someone else sent you could be approved as yours; a passkey removed from an account stayed on the seat it also
   signs in to, and the other way round; `/auth/api/info` named a key and a listening key that nothing bound to the
   page; a device's signed account asks could be sent again for five minutes; and the session cookie was Lax.

## What is decided

1. **A vault per holder, opened by passkeys.** Each account and each seat has a vault key of its own, random, which the
   server keeps nowhere it can open by itself. Every key of that holder is sealed by it (AES-256-GCM: `vault.ts`,
   `seatVault.ts`). It is wrapped once for each passkey, by a key derived from that passkey's WebAuthn PRF (the server
   asks each passkey for a secret only it gives, by a salt of the server's), and for each of the account's devices that
   names a box key, sealed to that box key, so that a passkey link a device asks for (0702) can open it too. *Built.*
2. **Seats: the hub runs only while you are there.** A seat's keys (signing, box, workspaces' device keys, credentials)
   are kept in the seat's own key store, given to its folder while its hub runs (`useFolderKeyStore`); each file keeps
   only its public half. Signing in with a passkey opens the vault key and wraps it by the session's cookie token, so
   the cookie starts the hub again later without the passkey; stopped, nothing of it is open in the process. A seat made
   now is sealed as it is made, its vault key kept ten minutes for the first passkey (the device's link). A seat from
   before is sealed by the first passkey with a PRF that signs in or is added; its other sessions end. A passkey with no
   PRF is refused as a seat's (*Require PRF*). A seat whose keys nothing opens any more (its first passkey never made) is
   removed as its person makes the server their device again. *Built.*
3. **Accounts: email alone restores everything, where the server has a recovery key** (the owner, changing the earlier
   answer *sign in only*). A third copy of each account's vault key is wrapped by **the server's recovery key**, kept
   outside the data folder: `KURAA_ACCOUNTS_RECOVERY_KEY`, or a file (`--accounts-recovery-key-file`,
   `KURAA_ACCOUNTS_RECOVERY_KEY_FILE`) that is refused inside the data folder; `accounts new-recovery-key <file>` makes
   one. A passcode mailed to the account's address that adds a passkey opens the vault by that copy and wraps it for the
   new passkey; a passkey with no PRF is accepted and opens by that copy each time. Without a recovery key, accounts fall
   back to *sign in only*: a passkey added by mail signs in and opens nothing (the page says so), every passkey needs a
   PRF, and the server says so as it starts and in the app's server settings. *Built.*
   **Mail adds a passkey by default there** (the owner): where the server has a recovery key, each account's own choice
   of passkeys added by mail (*A code mailed to … can add a passkey*, 0702) is on until its person turns it off, so mail
   restores an account without the admins choosing it for everyone (`--accounts-email-passkeys` still does, and then no
   account can turn it off). Turned off, a passcode asked for is answered by a note, no code. Without a recovery key it
   stays off until its person turns it on, as 0702 has it. *Built.*
4. **A server made your device keeps *sign in only*.** No mail path: losing every passkey means making the server your
   device again from one of your devices. *Built.*
5. **The held guards gone** (2.2): `answerSeat`, `yourKeysNow`/`yourKeysCut`, and the local refusals in policyMaking,
   inviting, pathRules and members, with the client's hints. Judging and the held data stay until the one-rules break.
   *Built.*
6. **The web side's smaller holes closed** (2.3). *Built, all five.*
   1. An ask approved on the page says when and from what address it was asked, and warns where that is another network
      than the page's.
   2. A passkey removed from an account goes from its person's seat too, and one removed on the seat's page from the
      account too (refused where it is the account's last).
   3. `/auth/api/info` is signed by the server's key, over its origin, its key and where it listens; the app checks it,
      and pins the key of the server keeping your identity as it first proves it (`account.json`).
   4. A device's signed account ask is taken once.
   5. The session cookie is SameSite=Strict, and a request from another site, or a sibling of this one, is refused but
      its person's own navigation (Fetch Metadata).

7. **Moving your identity off deletes what the server kept** (the owner, a promise made explicit and tested). As an
   identity moves to a device of its person's (`moveOutFinish`), or is recovered from the server (`remove`), its account
   is taken out of accounts.json whole: the identity's key in its vault, each passkey's wrap, each device's copy and the
   server's copy, with its address and identity. What the process holds of it goes too: its asks and their approvals
   (an identity's key opened and waiting on a grant is wiped), its proofs and moves. The seat it vouched for here loses
   the account's wrap of its vault key (`account` in vault.json), so only its person's passkeys and sessions open it.
   *Built, tested by reading the file after the move.*

## Moving your identity off

Moving your identity off the server ends the server's hold on it from then on. The server deletes what it kept, and the
key it held no longer signs for you: the move hands the identity to a key on your device, and a key before it counts
for nothing it vouches for after.

Backups made before the move still hold the old, locked copies. They open only with the server's recovery key (or a
passkey of yours that wrapped them): so keep that key out of backups, and let old backups expire.

A seat on the server, a server made your device, follows the move: one whose key the move keeps among yours (its `keep`,
as the device says) runs on as a device of yours, opened by your passkeys alone. **One the move leaves out ends:** at the
server's next look over its seats (once a minute) it sees your identity no longer keeps its key, and removes it, its
passkeys and sessions with it, as one blocked or removed is, without waiting for a device of yours to revoke the key
(`keyLeftOut`, beside `keyDropped` and `keyRevoked`). Never while your identity is in dispute: there no vouch counts, and
a seat is not ended over what you settle by recovering. Built.

## The server's recovery key is not your recovery key

The identity's recovery key (0702) never goes on a server; nothing here changes that. The server's recovery key is the
server's own, for its accounts alone: it opens an account's vault key, never an identity's recovery.

## The cost

Where a server has a recovery key, **the server, whoever runs it, and whoever controls the account's mail can open an
account's key**: the first two by the recovery key, the last by a passcode. A copy of the disk, or a backup of the data
folder, alone cannot, as long as the recovery key is kept outside both. That is the trade 0611 makes for those who want
the server to keep their identity: mail is the way back in. A server made your device has no such path, and is closed
while you are away.

## What whoever runs a server sets up

- **Where the recovery key lives:** an environment variable from a secret store, a key service that writes it at start,
  or a file outside the data folder (the server refuses one inside it).
- **That backups leave it out:** a backup holding both the data folder and the recovery key opens every account. Keep a
  copy of the key apart, as a lost key leaves accounts openable by their passkeys alone.

## Known limits

- **While you are there, the server can act as you**, as before: a running seat, an unlocked approval. Sealing closes the
  time you are away, not the time you are signed in.
- **An ask from a device of yours does not open a seat** (0073's item 7): only a browser session does, so work asked
  from the app on a server made your device waits for you to be signed in there.
- **A seat's credentials not read since it was sealed** stay in their files until read; they are moved at sealing where
  the folder layout is known (`credentials/`).
- **A key pinned on first proof:** the app trusts the first key a server's page proves; one later that differs is
  refused, but the first contact still rests on TLS.
- **`/devices/forget` carries no time** and may be sent again: it only forgets again a device already forgotten. `/you`
  (your settings' workspace handed to the server) is signed with its time and taken once, as the other device asks are,
  so a copy of an old one cannot put back what was handed before (the text it signs is `kuraa-account-you-2`: an app
  from before cannot hand it to a server from after, nor the other way, until both are updated). *Built.*

## Later

- An ask from a device of yours opening its seat (0073's item 7), with sealing. *Done in [0073](0073-encrypted-spaces.md)* (step 4b: the device ask,
  the server device's vault sealed to its person's devices).
- Work started on a seat run to its end, at most a day (0073's item 7, its other half). *Done in [0710](0710-work-on-your-server-runs-to-its-end.md).*
- Setting up accounts from the app asking for the server's recovery key, rather than saying it is missing.
