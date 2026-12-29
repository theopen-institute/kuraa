---
status: done
area: people
changes: [0578, 0743, 0802]
---
# 0971 · The keys' boundary closed: the app's key store, the signer's own keys, the settings key made anew

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1079](1079-a-phone-open-for-seconds-still-syncs.md).
<!-- /made -->

> Changes [0743](0743-the-keys-in-a-signer-of-their-own.md) (step 2: *`get` gives none of them*, now `unlock` and `set`
> too; step 5: *one of this device's own signing keys*, now told by where it came from),
> [0578](0578-you-confirm-it-is-you-before-your-identity-signs.md) (`unlock`, for the recovery key alone) and
> [0802](0802-sealed-to-a-device-for-what-it-is.md) (*`xwing-1` still read*, now as a lockbox alone). From the security
> audit of 2026-12-20, its keys group: crypto-keys CK-1 to CK-5, apps-native N-1.

## Why

0743 keeps the identity's key, and this device's signing, box and X-Wing keys, in a signer apart from the host, so that
a fault in the host, a component or a library cannot copy them, and has the identity sign, in an act, only what the
person confirmed. The audit found the boundary open in four places, and the settings key's renewal broken in a fifth:

- **CK-2, N-1 (Medium).** The app's key store still gave the host any secret by name through `unlock`, the identity's
  among them, after a dialog whose words were the host's (on Linux, and where the device has no password, no dialog at
  all); and `unlockHold` held the identity's key for no act where the host declared none (a TRANSITION for hosts from
  before 0743 step 5, overdue), so it signed every kind the identity signs. `set` and `remove` took any name. The iPhone
  had the same gaps.
- **CK-5 (Low, once CK-2 is closed).** The Rust signer counted any signing key it held for no act as *this device's
  own*, which any act may vouch for and name an X-Wing key for: a key the host gave it (`ADOPT`), or read from the store
  or a file under a name it did not match. So in any act the person confirmed, the identity could be had to vouch, as
  one of the person's devices, for a key whose secret the host kept.
- **CK-3 (Low).** `xwing-1`, sealed before 0802, binds no purpose, and both signers still opened it for any purpose (its
  TRANSITION due at 0.33): an epoch's lockbox sealed so opened through `open` as a *settings key*, handing the host a
  space's key, which 0743 keeps in the signer.
- **CK-4 (Low).** A commit's SSH signature was read leniently: characters base64 skips, bytes after the signature, the
  reserved field, any wrapping. The signature covers the commit without its armor, so anyone holding a signed commit
  could make twins of other ids that verified; a twin of a device's sealed tip, taken first, kept a reader from that
  device's chain until its next whole pack.
- **CK-1 (Medium).** Making the settings key anew (a device removed as lost, a recovery) sealed it to a computer's box
  key wherever one computer of the person's said no X-Wing key, and nothing is sealed to a box key since 0871: it threw,
  every time, after the new key had already turned the ring. Tried again each minute, the ring turned each time, and
  after nine the key the store still said fell out of it: that computer could no longer open the person's sealed
  settings.

## What is decided

1. **`unlock` gives the recovery key alone** (`recovery/<public key>`, its one use left: saving it as words, and a
   recovery), in the app's own words, *use your recovery key*, whatever the host says (the words the host gave are the
   same today). Any other name is refused before anything is asked. The identity's key is read only into the signer,
   for an act. *Built* in the desktop app (`keystore.rs`) and the iPhone's (`Platform.swift`). So a host that
   signs itself has no use of the app's key store, and the iPhone's host no longer starts without the app's signer
   (it went on before, signing itself, where the two pipes could not be made; the desktop app's never did). *Built*
   (`Host.swift`), not compiled here.
2. **`unlockHold` needs an act**, one that parses: none, or not one, is refused before the person is asked. The
   TRANSITION for hosts from before step 5 is gone. *Built* in both.
3. **What `set` and `remove` take.** What the host legitimately keeps in the store: credentials (`features.…/…`,
   `online/…`), the settings keys (`settings-key`), each workspace's device key (`device/<public key>`), the identity's
   key as it is made, moved here or recovered (`identity/<public key>`), the recovery key as it is made
   (`recovery/<public key>`), and, on the iPhone before `keyStore` 1.3, its X-Wing key. What it takes out: each of these
   as it is replaced, and every key of the person's as they sign out with *Delete my keys* (0402). So:
   - **`set`** refuses the names of the keys the signer holds (`signing/…`, `box/…`, `xwing/…` on a computer; `signing/…`,
     `box/…` on the iPhone): only `make` puts a key there, so a key read by its name is one the host never had (5). An
     identity's or a recovery key's name is written only where nothing is kept under it, or the same secret (compared in
     a time that does not say where it differs): one kept is never written over. A key kept in its file from before
     0576 is no longer moved into the store by the host; it stays in its file, as where the store refuses it.
   - **`remove`** takes any name, as before: see *Not decided*.
   *Built* in both.
4. **Names told in lower case**, as the audit's unconfirmed note on Windows asked (Credential Manager may not tell
   `Identity/…` from `identity/…`): `get`, `hold`, `unlock`, `unlockHold` and `set` read what a name is from its lower
   case. *Built* in both.
5. **This device's own keys are told by where they came from.** The signer counts as its own only the signing keys it
   made for the key store (`make_stored`) or read from it under their own name (`hold_stored`): never one given by the
   host (`ADOPT`), one read from a file the host could write (`HOLD_FILE`: a server's and the command line's, where no act
   is ever held), or one that did not match the name it was read by. A key read by a name it does not match is not held
   at all now, and a key held before (this device's own, the identity's for an act) is held as it was (`hold_matching`);
   `unlockHold`'s likewise. So an act vouches, beyond what it names, only for keys whose secret never left the signer and
   the store. The host's own check (`ownSigningKeys`, identityActs.ts) was narrower already. *Built* in `core/signer`,
   the desktop app and the iPhone's bridge (`signer_ios.rs`).
6. **`xwing-1` opened as a lockbox alone**, into the signer, which keeps the epoch's key; never through `open`, for any
   purpose, in either signer. Not dropped outright though its TRANSITION is due: nothing seals an epoch's lockboxes
   again as `xwing-2`, so a space whose current epoch was made before 0802 would no longer open on a device holding only
   that lockbox. What else was sealed `xwing-1` (a settings key, a vault) is sealed again as it changes: a server
   device's vault each time it stops; a settings key at its next renewal. A computer that has not taken the settings key
   said now, sealed to it before 0802, waits for its next renewal. The shared vectors say so
   (`fixtures/signer/vectors.json`). *Built.*
7. **A commit's signature in one form.** Read only as `sshSign` writes it, and has written it since its first version
   (the same code, unchanged, in every commit of `signing.ts`): armored in lines of 70 between its markers, re-armored
   and compared, each field its exact length, the reserved field empty, nothing after the signature. `ssh-keygen -Y sign`
   writes the same form, so a commit git signed is read as before. *Built* (`signing.ts`).
8. **The settings key made anew is sealed to X-Wing keys alone, and turns the ring once.** As `sealedFor` seals: to
   each computer whose X-Wing key the identity named, and to the others nothing until it is (said in the log). The new
   key is made in memory and kept in the ring only once every sealing is done; one kept by a try whose store change then
   failed is sealed again at the next, while it is the ring's now. *Built* (`settingsKeys.ts`).

## Not decided

- **Removing an identity's or a device's key from the store with the person's word.** `remove` still takes any name:
  a host that is not what it should be can delete the identity's key from this computer (the person then recovers it
  with the recovery key, or moves it here from another device), or this device's keys. That is destruction, which a
  broken host can do in other ways (the person's files, their workspaces), not a copy or a signature, which are what
  0743 guards. Every legitimate removal (signing out with *Delete my keys*, a moved or recovered identity's old key, a
  key replaced, a race lost) comes with no act the signer could check: the act of signing out has ended by the time its
  keys go. Asking the person (*remove your identity's key from this computer*) would be a new dialog. Recommended: leave
  it; if wanted, the removal of an identity's key alone asks, in the app's words.
- **The server-device act vouches for any key** (apps-native U-4, crypto-keys' unconfirmed note): *make <server> one of
  your devices* names the server in the host's words and vouches for whatever key comes, for the act's 15 minutes.
  Binding the act to the server device's key (shown short, as `add` shows its key) would close it, but 0743 step 5 says
  that key *is not known before it is given*; whether the flow can know it first is a design question for its record.

## Later

- **`xwing-1` lockboxes dropped**, once each space's epoch made before 0802 has been followed by one made since (a new
  reader, a removal), or a carry seals each such lockbox again as `xwing-2`. Its TRANSITION stays marked
  (`signer.rs`, `signerCore.ts`, `spaceKeys.ts`). *Decided against: kept for good and unmarked, as dropping it would lose
  the epochs' keys sealed so ([1000](1000-what-the-review-of-21-december-found.md) S7).*
