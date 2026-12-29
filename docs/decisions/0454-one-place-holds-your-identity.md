---
status: done
area: people
changes: [0035, 0171, 0206, 0376, 0433, 0435, 0442]
---
# 0454 · One place holds your identity; every other device is vouched for

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0533](0533-a-server-and-its-browsers-one-row.md), [0550](0550-a-browser-named-in-its-vouch.md), [0655](0655-the-settings-key-said-by-your-computers.md), [0660](0660-the-settings-key-kept.md), [0702](0702-one-holder-and-devices.md), [0708](0708-four-holes-in-the-identity-closed.md), [0748](0748-pairing-words-found-when-typed.md), [0755](0755-sealed-to-devices-against-a-quantum-computer.md), [0767](0767-your-devices-each-a-view.md), [0772](0772-your-identity-says-where-it-is-kept.md), [0871](0871-nothing-sealed-to-a-box-key.md), [0916](0916-the-removal-carries-the-secret.md), [0919](0919-the-reactions-in-one-place.md), [1035](1035-reconnect-answered-before-syncing-starts-again.md), [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), [1058](1058-what-only-fraud-asked-for-taken-out.md), [1061](1061-out-without-a-word-said.md) and [1093](1093-a-device-removed-where-it-can-be.md).
<!-- /made -->

Changes [0035](0035-identities-and-signing-keys.md) (the identity taken to another computer), [0171](0171-pairing-words.md)
(which side shows the words), [0206](0206-credentials-and-the-version-timing.md) and
[0376](0376-your-workspaces-on-all-your-computers.md)/[0442](0442-your-servers-take-your-new-workspaces.md) (what your
settings are sealed with), [0433](0433-your-devices-and-a-device-removed-comes-back.md) and
[0435](0435-one-add-a-device.md) (adding, removing, recovering). Follows the review in
[0453](0453-identity-review-of-2026-12-07.md); the server vault is [0455](0455-your-identity-in-a-server-vault.md).

**Status: decided by the owner (2026-12-07); being built, in the steps below (0453's fixes merged first).**

## Why

Every computer and phone added took the whole identity key (`kuraa-id:`), so losing any of them was losing the
identity: only a recovery shut it out, which needs the recovery key (which few keep) and makes every other device sign
in again. And the key was a file, `~/.kuraa/person.json`, which a backup, a synced home folder or any program the
person runs could copy.

## Decided

The owner's words are quoted; the rest is how it is to be built.

### One place holds the identity key

*"Only one device ever holds the personal key. Give users an interface to change where that is, and in this same
interface users can decide to use the (forthcoming) server vault."*

- **Exactly one holder**: one device of the person's, or 0455's vault on one server. Every other device is
  **vouched for**: its own signing key, which the identity signed for, as a seat's is (0170). It never has the identity.
- **Losing a vouched-for device needs no recovery**: it is removed (its key revoked, each of its workspaces a new
  secret), and it has no key that acts as the person beyond its own. What it already holds (copies, the credentials in
  its key store) cannot be unsent; the recovery's clean-up (below) covers what can be changed.
- **What needs the identity key** (adding or removing a device, approving a browser, recovering) is done on the holder,
  or on any device once the holder is the vault, by its password (0455). This is said where the holder is chosen.
- **Settings › You** (improved in place: no new section) says where the identity is kept, *this device*, *Ada's
  MacBook* or *the vault on field-server*, with **Move…**.

### The identity key is never on disk

*"They should not be stored or read from disk."* *"If people don't want to use password managers, they can store the
keys manually."*

- On the holder, the identity key is in the system's key store (0391: the Keychain on a Mac and an iPhone, Credential
  Manager on Windows, the Secret Service on Linux), **this device only**, asking for Touch ID (or the system's
  equivalent) when it is used.
- Someone who declines the key store keeps the identity line themselves and pastes it when it is needed: it is held in
  memory, for that act, and never written.
- **Never synced**: *"b"*, of whether iCloud Keychain may carry it. A synced item would be on every Apple device of
  the account, which is not one holder. iCloud Keychain is kept for the recovery key, asked first, when recovery is
  taken up again with the vault.
- **Signing keys and device keys** may stay in files where there is no key store: *"yes"*. They are one device's own,
  and revocable. Where there is a key store, they go in it.
- **Servers** keep their keys in files, as now: they run unattended and have no key store.
- **Development** (`pnpm dev`, tests) keeps a file under `KURAA_PERSON`, said to be for development only.

### A move makes a new key

*"yes"*, to a key-log event that hands the identity to a new key, and to keys in the secure chip where there is one.

- **A move event** (`t: 'mov'` in `kel.ts`): signed by the identity's key now, naming the next key, **keeping the
  recovery key's commitment** as it was. Each change of holder makes a new key at the new holder and moves to it, so
  whatever the old holder still has is worth nothing from then on, whether or not it really deleted it.
- A thief holding the current key could move it too; the recovery key, unchanged, still takes it back (a rotation after
  the move), as now. Two moves at one place are a dispute, settled as 0453's H2 is to be (the person's own devices as
  witnesses), written here when that is built.
- **P-256 in the secure chip** where the device has one (the Secure Enclave on a Mac and an iPhone, a TPM on Windows,
  StrongBox on Android): the key log takes a second kind of key (noble-curves' P-256 beside Ed25519), so the identity
  signs inside the chip and the key can never be copied. Ed25519 in the key store where there is no chip. The identity
  key signs seldom, so P-256's cost does not matter. A change to `PROTOCOL`.

### Words: the new device shows them

*"Yes, do this. No QRs for now. Let's stick with words."*

- **Adding a device**: the new device shows three words (0171's protocol, unchanged), with its signing key in the offer;
  the holder (or a device that opens the vault) types them and vouches for that key; the settings key (below) goes back
  sealed to it. The other way round is gone.
- **A move**: the device to become the holder shows the words; the holder types them and moves to the new key it sent.
- **A browser on a server** already works this way (0172): the browser shows four words, the app types them.
- **Invites** keep the giver showing the words: it is another person, not a device of yours.

### Approving a device, said plainly

Asked *"Approving a browser can be phished"*, the owner: *"Okay, do that"*.

- Before approving, the app says what is asking: its kind and system (*Chrome on Windows*), the server's name for a
  browser, and how long ago it asked: *Approve only a device you are holding right now. No one from Kuraa will ever ask
  you for these words.*
- A code more than two minutes old is refused at approval.
- A browser's present key (0174) is shown among your devices, by that browser's name, removable as any; signing that
  browser out revokes it.

### Your settings sealed with a key of their own

- A **settings key** of 32 random bytes replaces `you-seal.key` and the keys made from the identity's
  (`workspacesKey`, `serversKey`). Credentials, your workspaces and your servers are all sealed with it.
- It reaches each device of yours sealed to that device (an X25519 key of its own, beside its signing key), kept in
  your settings' store, so no device needs the identity key to read your settings. Any device of yours may make it anew
  and seal everything again; the holder is not needed.
- It is made anew when a device is removed as lost or stolen, and in a recovery.

### A recovery's clean-up

*"Yes, do all this."*

1. **A new settings key**, everything sealed again with it, sent sealed to each device kept (0453: M2, M3).
2. **Server pairings made anew**: each server of yours unpaired and paired again with a new secret, as the lost device
   could read the old ones.
3. **"Lost or stolen" said in the revocation itself**, so every device of every workspace the lost device was in makes
   the workspace a new secret, not only the workspaces open on the computer it was removed from.
4. **What a thief revoked is undone** (0453: H1).
5. **A list to end with**: the credentials that were on the lost device, by service, each with what to do there
   (*GitHub: revoke the token named "Kuraa backup"*). Kuraa cannot revoke them; it can say which.

## What this leaves

- The recovery key's keeping (iCloud Keychain asked first, a passkey, a password): taken up with 0455, the owner:
  *"These options aren't yet useful, but we'll reconsider once server-based identity management (optional) is ready."*
- Existing identities: each device with `person.json` is asked, once, which is to be the holder; the others delete their
  copies and go on with the signing keys they have (already vouched for), and the identity is moved to a new key, so
  any copy left anywhere is worth nothing.
  As merit counts over compatibility (no public use), this is a one-time step, not a path kept.

## Steps

Each a merge of its own, the smallest first, so that what each needs is there before it.

1. **Approvals said plainly** (0453: M6). *Built.* A code is approved only within two minutes of being shown (410 after,
   in the app and from another browser); the page waiting shows a new code every hundred seconds; the app and the page
   say *no one from Kuraa will ever ask you for these words*; a browser's own key (0174) named among your devices by
   what it is and where (*Chrome on Windows, on Field server*: `keyNames` in your settings, written by the app that
   approved it), removable there as any. Signing the browser out revoking its key waits for step 5: a browser holds no
   identity, and a key revoking itself is a record kind of its own, made with the holder's.
2. **The settings key** (0453: M2, M3). *Built.* `settings-key.json` keeps it with the keys it replaced (`you-seal.key`
   taken in as the first); each computer's box key (`box.json`, X25519, libsodium's sealed boxes) said in your store
   (`box:<signing key>`, signed by that key), the key sealed to each (`settings-key-for:<signing key>`) by any computer
   that has it, to signing keys your identity vouched for, not revoked or cut, held by no server; which key is sealed
   with now, `settings-key`. Credentials, your workspaces and your servers open with any key kept and are sealed again
   with the one now (`workspacesKey` and `serversKey` read once, for entries from before, never sealed with). Made anew
   when a device is removed as lost or stolen (Remove… with it ticked, or Block from People) and in a recovery, sealed to
   each computer kept; one asked for while your store is not open is made as it opens. While computers still take your
   identity whole, the `kuraa-id:` line carries the key too; step 5 takes that away.
3. **The move event and P-256** (built): `t: 'mov'` in `kel.ts`, made by `move(log, from, to, keep)` with the key now
   and the key it moves to, both signing; it keeps the recovery key's commitment and lists the signing keys still the
   person's, as a rotation does, so what the key it left vouched for after it counts for nothing, and the recovery key
   takes the identity back from whoever moved it. At one place a rotation is followed over any move; two moves there
   (the key in two hands) leave it in dispute until a rotation from that place. A move to a key the identity had before
   is refused. An identity's key is Ed25519 or P-256 (`keyKinds.ts`, told apart by form: 64 hex digits, or 66 beginning
   02 or 03), checked by `verifyBy` wherever an identity's signature is (its events, vouches, revocations, approvals, a
   server's join and a present key's word); P-256 signatures are ECDSA over SHA-256, compact, and taken only with s low
   (`lowS` makes a chip's so), as an event's hash is taken over its signature. Recovery keys, signing keys and device
   keys stay Ed25519. `PROTOCOL` 17: an older device drops a move or a P-256 key as unreadable, so sees less, never
   more.
4. **The identity key in the key store** (the identity key built): `person.json` the public half alone, with the name
   of its secret half in the key store (`identity/<public key>`, after the person's folder on a device several people
   use), where the app offers one; moved there from a file as it is first read; the key replaced in a recovery or a
   move taken out, an identity kept aside left; taken out with the file when signing out. Where the app has no key store,
   in memory until the host stops (Settings › You says to copy the identity now); one in a file from before stays there
   until there is a store, as moving it to memory would lose the only copy. A host with no app (a server's, the
   command line's, `pnpm dev`) and development (`KURAA_PERSON`) keep it in the file. Where a device has it nowhere (beside
   the app that keeps it, as `pnpm dev` is), an act that needs it is answered 428 (`needIdentity`), and the page asks for
   the identity line and asks again with it (`x-kuraa-identity`), held for that request alone (`withIdentityLine`).
   Windows keeps each credential `Local`, not roaming with a domain profile. Not yet: signing and device keys in the
   store (since [0576](0576-this-devices-keys-in-the-key-store.md): the signing key, the box key and the settings keys),
   and Touch ID asked for when the identity signs (the keyring crate cannot; with the secure chip in step 5).
5. **One holder**: devices vouched for, the new device showing the words, **Move…** in Settings › You, existing
   identities asked once which device holds them.
   - *Built*, the new device showing the words: a pairing code of an answered kind (`device`, `move` in
     `pairing.ts`) carries a request; whoever types the words replies under the same key, and the offerer answers
     with a last word, acknowledged. A new device offers `kuraa-device:` (its signing key, or one made for the request
     where an identity is kept here, taken up only once vouched for, the identity here put aside; its name); the
     holder, in **Add a device…**, types the words (`/api/person/devices/add`, asking for the identity line first where
     it has not the key) and replies with its vouch and your settings' workspace; the device keeps the identity's
     public half and `vouched.json`, which it says in each workspace (`vouchFrom`), and signs nothing as the identity.
     The welcome, **Sign in here as you from another device** and **Sign in again** show this device's words, with
     the identity line pasted as the other way (which holds the identity here). The holder no longer shows words for
     its identity, and `/api/person/arrived` (0453, L2) is gone with them.
   - *Built*, **Move…**: on a device vouched for, **Keep your identity on this device…** shows `kuraa-move:` words (a
     key made there for it, its signing key and name; refused where there is no key store, as the key would live only
     in memory); on the holder, **Move your identity…** types them (`/api/person/move`), and answers with the move to
     that key, signed by its key now (`moveBody`, `moveText` in `kel.ts`), and the log it goes on from, keeping your
     signing keys the workspaces know, but those revoked, and the new holder's. The new holder signs it too, keeps the
     key and the log (`takeMove`), and answers with the event; the old holder vouches for its own signing key with
     the key it is letting go of (a vouch that counts, the move keeping that signing key), then keeps the public half
     alone (`movedAway`).
   - *Built*, the copies let go of: a device whose person's log a workspace says goes on from its own (a move, or a
     recovery made on another device, taken in as gossip brings key events, or as it says its key) takes it in, and
     where the identity's key is another now lets its copy go the same way (`adoptLog`), in place of 0066's
     "copy it here again".
   - *Built*, existing identities asked once: `person.json` says `only` where the identity was made, moved or
     recovered here; one copied before is asked in Settings › You to be **kept only here**, a move to a key made
     there (`keepOnlyHere`, `/api/person/keep-here`), and the others let theirs go as above. Which device keeps it is
     said in your settings (`identityHolder`, its signing key: a word your devices say, not a proof), written by the
     device keeping it alone, and shown in its row (*keeps your identity*) and in the others' Settings › You.
   - Pasting the identity's line on a device vouched for holds it there, where it is the identity's key now; a line
     from before a move or a recovery is refused there, saying so.
   - *Built*, a browser signed out revokes its present key: one kept in that tab alone (a shared computer, a passkey
     that cannot seal) signs its own revocation as the page signs out (`revokeKeyText`, `/auth/api/signout`); the
     server takes it off the seat and keeps it in the seat's `revoked.json` (`retirePresent`), and the seat says it in
     each workspace. A key's revocation by its own word counts (`who.ts`), as it gives no one anything; it is taken,
     as any revocation, only from a device of the same person. One sealed by a passkey is kept on the server sealed,
     never in the browser after it closes, and is the next sign-in's with that passkey: it stays, removable as any
     device among yours.
6. **A recovery's clean-up** (its five parts) and two recoveries settled by your devices as witnesses (0453: H2).
   - *Built*, the new settings key: in step 2, made anew in every recovery and sealed to each computer kept.
   - *Built*, your servers told, in place of pairings made anew: since 0451 a server checks who asks by your identity,
     with no shared secret the lost device could have read. A recovery asks each server of yours once at once
     (`tellAll`, in `yourServers.ts`), so each takes the identity's log as it checks who asks and refuses the key the
     recovery replaced from then on, not only once you next use it; one not reached is told the next time.
   - *Built*, "lost or stolen" said in the revocation: `lost` in a `revoke-key` record, signed with it. Every device
     that takes such a record makes the workspace's secret anew where a device signs with that key, unless a secret was
     made since (`lostHere`); one made later by another device wins everywhere, as any secret does. A hub says it to
     each of its workspaces where the person is.
   - *Built*, what the replaced key revoked undone: the recovery lists the keys your identity's key revoked (by the key
     it replaces, where the identity is on this device; all of them where it is not), none ticked, with the names of the
     devices that signed with them (*if you did not remove one, whoever had the key may have*). A key ticked is listed
     among those the recovery keeps, and as a later event keeps it, its revocation counts no more (`revocationCounts`);
     it is no longer said from this device either (`forgetRevoked`).
   - *Built*, the list to end with: the credentials kept beside your identity (`/api/person/credentials`, by name and
     account, never the credential), each with what to do where it was made (`credentialAdvice`: reMarkable, Zotero, a
     backup's site, a voice service, any other by its name), after a recovery in Settings › You and in Remove…'s last
     step. The token's name in the decision above was an example: a backup's token is named by the person who made it.
   - *Built*, two recoveries settled by witnesses (0453: H2): each device witnesses the changes in its person's log as
     it has it (`witness` records, signed by its signing key over the identity and the event's hash, `witnessMessage`).
     Where two changes meet at one place, the one witnessed by more of the person's signing keys is followed
     (`witnessSettle` in `who.ts`, the `Settle` given to `resolveAll`): keys a key of the log before that place vouched
     for, and none of those revoked. A key that witnessed both counts for neither; an even count, or none, is a dispute,
     as before. So a thief with the recovery key alone, or with one device, cannot outweigh the person's other devices.
     Its limit: any key the identity's key vouched for counts, so a thief with the identity's key as well as the
     recovery key can vouch for keys of their own and outnumber the person's devices; nothing in the log tells those
     apart from hers. Those two keys are kept apart (the recovery key away from your devices) for that reason.

