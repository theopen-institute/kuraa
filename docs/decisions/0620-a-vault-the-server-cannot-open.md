---
status: done
area: people
---
# 0620 · A third way to keep your identity: in a vault the server cannot open

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0643](0643-passkeys-not-passwords.md).
<!-- /made -->

Builds [0455](0455-your-identity-in-a-server-vault.md)'s vault as a third mode beside
[0611](0611-server-held-identities.md)'s two (your own control; a server's account), and settles what 0455 left to
decide. Uses OPAQUE as [0171](0171-pairing-words.md) and [0430](0430-pairing-words-opaque-in-the-render-page.md) run it.

**Status: undone by [0643](0643-passkeys-not-passwords.md) (2026-12-11): no vaults, no passwords.** Was: asked for by the owner (2026-12-10); built. After 0611 was built, the owner chose, of what was left: *"Start
the vault (0455)"*. 0611 had set it aside: *"We can explore other identity management modes later, but now we have two:
user control, and server control."*

## Three ways

| | Who holds the identity's key | A forgotten password | Who could act as you |
| --- | --- | --- | --- |
| **Your control** (0454) | One device of yours | (no password: the recovery key) | Whoever has that device unlocked |
| **The server's** (0611) | The server, in an account | Reset by a passcode mailed | Whoever runs the server, or reads your mail |
| **A vault** (this) | No one: sealed on the server, opened on your devices by your password | Not resettable: the recovery key takes the identity back | Whoever has your password (and the server, only by guessing it offline, a second a guess) |

A vault is chosen where an account is: **making an account** (Settings › You, *Sign in with an email address…* › *No
account yet?*, and the welcome) and **moving your identity to one** (*Move your identity to a server account…*) ask,
where the server offers vaults, **Who can open it**: *The server*, or *Only you: a vault the server cannot open*. Signing
in asks nothing: the device tries a vault at the address, then an account.

## What the server keeps

`vaults.json` beside `accounts.json`, by the address (proved by a passcode, as an account's is; one address keeps an
account or a vault, never both):

- **The OPAQUE record**, under a random name of the vault's own, and the server's OPAQUE setup (made once, kept there).
  The server never sees the password, not even inside HTTPS.
- **The identity's key, sealed on the device**: AES-256-GCM, with a key made by HKDF-SHA-256 from OPAQUE's export key
  (which the server never has), bound to the identity's ID and the sealing's version (one more at each new password).
- **The identity's log, its name, and the public half of the key sealed**: so the server can say whose it is, and check
  the move into it and the log that ends it.
- **Each opening**, when and for what (signing in, an act, a move, a password changed), the last twenty. Each mailed to
  the address, whatever the device said it was for (anyone with the password could say anything), but the one that
  shows a vault being made opens. Shown in Settings › You, under the vault's line (*Opened lately*), to a device of the
  person's that asks for them signed with its key, vouched for by the key in the vault (`kuraa-vault-openings`: the
  server, the identity, the device's key, when, within five minutes): so an opening the person did not make is seen.
  A vouch by an earlier key of the identity's counts too, where every change since kept the device (as a workspace
  counts it), so devices vouched for before the identity last moved into the vault still see them.
- Your settings' workspace (0611's), as a device of yours handed it, for devices that sign in after: checked by that
  device's vouch from the key sealed in the vault.

Not the recovery key (0455's *To decide* 4): it stays yours, the way back from a forgotten password, a vault deleted,
or a server gone.

## How a vault is used

- **Made**, from a device holding the identity (moved in), or with an identity made on the device for it (an account
  made with *Only you*): a key made for the vault, registered and sealed; **the vault opened once, to show it opens**;
  the move to its key signed by the identity's key and by the vault's (0454's move); the server shown the log, which
  keeps the vault from then on (until then it waits five minutes, then is let go of); then the device lets its key go
  and goes on vouched for by the vault's key.
- **Signing in** on another device: OPAQUE's login, the vault opened there, the device's key vouched for by the key in
  it, the key let go of.
- **An act needing the identity's key** (adding a device, approving a browser, removing a device, a new name): the
  vault's password asked for where an account's would be (0611's lent key), the vault opened for that request alone,
  the key never written.
- **A new password** (*Change its password…*, under Your identity): opened with the one it has, registered and sealed
  anew with the new one.
- **A new address** (*Change its address…*): opened, then the new address proved by a passcode.
- **Taken back** (*Keep your identity on this device instead…*): opened, the identity moved to a key made on the
  device; the server shown the log, which deletes the vault. No new recovery key: the vault never had yours.
- **Recovered** by the recovery key on a device of yours: the vault, worth nothing then, deleted on the log that shows
  it. A forgotten password asked to be reset is answered by mail with just this.

## What holds what

- **Wrong passwords** counted per address, as an account's are, and shared with them (five, then waits that double, up
  to a day): a login begun counts as wrong until it is finished. A device signing in tries a vault first, then an
  account, and names the login it began, so the account's check takes that count back and counts the try once.
- **An address with no vault is answered as one with one**: OPAQUE's login with no record, under a name made from the
  address with a key of the server's.
- **Stretching** (0455's *To decide* 1): OPAQUE's `memory-constrained` Argon2id (64 MiB, three passes, about a second a
  guess on a laptop), as each device must run it at each opening, phones included; `rfc-recommended` (2 GiB) is too much
  for them. The setting is kept with each vault, so a stronger one can come later. A password of ten characters at
  least, as an account's.
- **The server's OPAQUE key** is kept by the device (`opaqueKey` in `account.json`) as it first knows it, and another
  refused: a server swapped in cannot be the one opening your vault.
- **An older vault served** (0455's rollback): the key opened must be the identity's key now, as this device's log says
  it; an older one is refused. A device signing in for the first time has only the server's log to go by, and takes it.
- **On an iPhone**, OPAQUE's steps run in the render page, as pairing words' do (0430).

## Decided here, of 0455's *To decide*

1. Stretching: `memory-constrained`, kept per vault (above).
2. The name signed in by: the **email address**, proved, as 0611's accounts are: one way to sign in, a vault's openings
   and changes mailed, the address said in the mail that answers a reset. The server knows the address, as it knows an
   account's.
3. One server's vault: one holder, as 0454 says.
4. The recovery key stays yours, not in the vault.

## Not done yet

- **A browser** signs in to a vault's person as to anyone's in their own control: by an approval from one of their
  devices (0170), which asks the vault's password for it. Not by the address and password on the server's page (0611's
  *I have an account here*): that page is the server's, so it could take the password, and with it the vault.
