---
status: done
area: people
---
# 0576 · This device's keys in the key store

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0660](0660-the-settings-key-kept.md) and [0743](0743-the-keys-in-a-signer-of-their-own.md).
<!-- /made -->

Builds what [0454](0454-one-place-holds-your-identity.md) left in its step 4 (*"Not yet: signing and device keys in the
store"*): *"Signing keys and device keys may stay in files where there is no key store… Where there is a key store, they
go in it."* Follows the review of the key store and sealed settings of 2026-12-09.

**Status: built.**

## Why

Only the identity's key and the credentials were in the system's key store. `~/.kuraa`, which a backup (Time Machine)
copies whole, still held in plain files this device's signing key (`signing.json`), its box key (`box.json`, which opens
the settings key sealed to it in your settings' store) and the settings keys themselves (`settings-key.json`, or
`you-seal.key` from before 0454), which open every credential, workspace list and server sealed in your settings. So a
copy of `~/.kuraa` opened every credential that travels, though they were "in the Keychain".

## What changed

- **Three keys moved**, as the identity's key is: the file keeps what it said but the secret, and the secret's name in
  the store (`keyStore`); under the service `Kuraa`, after the person's folder on a device several people use
  (`people/<folder>/`, as 0402 and 0479 name theirs):
  - the signing key, `signing/<public key>` (`signing.json` keeps `publicKey`);
  - the box key, `box/<public key>` (`box.json` keeps `publicKey`; the public half is made from the secret again as it
    is read, and checked);
  - the settings keys, the one sealed with now and those it replaced, as one item, `settings-key` (`settings-key.json`
    keeps the name and a digest of what is kept, so a copy held in memory is known to be the one now).
- **Where**: as the identity's key goes (`identityHome`): under the device's app with a key store, this device only (the
  Keychain, Credential Manager kept `Local`, the Secret Service, the iPhone's Keychain `AfterFirstUnlockThisDeviceOnly`:
  nothing new in `keystore.rs` or `Platform.swift`; the largest item, the settings keys, is under 700 characters, within
  Credential Manager's limit). A key found in its file is moved over as it is first read, `you-seal.key` too. Where the
  store refuses, the file keeps it, as before. A server, the command line's host and development (`KURAA_PERSON`, the
  tests) keep files alone, as 0454 says.
- **Read once**: these keys are used often (the signing key signs every change), so a secret the store gave is held in
  memory by its name, and no store is asked again for it. A pair's name is only ever its key's, so it is never stale.
- **A store that fails is not "no key".** Where the file names the store and it fails to answer (a phone's, locked until
  it is first unlocked; a prompt declined), or the host is given none, the read is refused (`KeyStoreUnavailable`), said
  in the log, and asked again next time: no new signing key, box key or settings key is made in place of the device's
  own, and the files are left as they are. Where the store answers that it has not the key (a file restored onto another
  device, whose store did not come with it), that key is lost here: the signing key's file is put aside
  (`signing.json.replaced-<time>`) and a new key made, as for a new device; a new box key, which your other computers seal
  the settings key to again; the settings keys taken again from them.
- **Taken out with their files**: every path that deletes one of these files takes out the item it names
  (`forgetKeyFile`, which the identity's file uses too): signing out with the keys (`deleteKeys`, which takes the copies
  put aside and the half-written too), signing in again and a recovery (each a new signing key), another identity
  replacing this one's, a device vouched for in another identity's place (the key it asked with kept, the one before let
  go of), a settings key made anew (the ring rewritten under its one name). A name is in one file and its copies only,
  and each person's begins with their folder, so nothing takes out an item another person or another file names.

## `pnpm dev` and the command line

- **`pnpm dev` on a Mac** is given the Keychain (0575), so it reads the keys the app has moved there, from the same
  items, as it already reads the identity's key where `person.json` names one. It is not the app, so it moves nothing:
  a key it makes stays in its file (the app moves it as it first reads it), and a key it changes that the app had moved
  (the settings keys made anew) goes back to the Keychain, so the two read one copy.
- **`pnpm dev` with `KURAA_KEYCHAIN=off`, on Windows or Linux, and the command line's host** (`kuraa-host`) are given no
  store: on a `~/.kuraa` whose keys the app has moved, they refuse to sign, saying the key is in the key store the app
  reads. Give them an identity of their own (`KURAA_PERSON`), as the tests do.

## Left in files

- **The workspaces' device keys** (`.git/kuraa/device.json` in each copy): a copy's key on the network, kept with the
  workspace's secret, which is in its git config anyway, and read by any host that opens the folder (`kuraa-host
  --dir`, a server). Moving the one without the other gains nothing.
- **`recovery.json`** (the recovery key until you say it is saved elsewhere): its own decision, 0577.
- **Not secrets**: `person.json`'s log and public half, `vouched.json` (a vouch anyone may see), `revoked.json`
  (signatures), the recovery marks (`recovery-saved.json`, `recovery-made.json`), invite links' records.
