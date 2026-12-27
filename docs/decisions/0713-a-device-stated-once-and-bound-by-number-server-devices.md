---
status: done
area: people
changes: [0170, 0550, 0611, 0643, 0702, 0709]
---
# 0713 · A device stated once and bound by number; server devices, one store each

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0918](0918-an-operation-names-its-person.md) and [1052](1052-a-persons-devices-are-the-persons-to-say.md).
<!-- /made -->

> Changes [0702](0702-one-holder-and-devices.md) and [0550](0550-a-browser-named-in-its-vouch.md), whose statement and
> key name are two words of the identity's, each chosen among others by its maker's clock; the `signs` record, whose
> proof names only the device and is chosen by its maker's clock; [0170](0170-signing-in-to-a-server-from-a-browser.md),
> whose server-made device is called a seat; and [0611](0611-server-held-identities.md), [0643](0643-passkeys-not-passwords.md)
> and [0709](0709-a-servers-keys-open-only-while-you-are-there.md), whose account keeps passkeys and a vault
> of its own beside its person's server device.

**Status: asked for by the owner (2026-12-13), items 4.3 and 4.4 of the identity review after 0708. Built, all five
steps.**

## What is there

A device's keys reach the others in three records: `signs` (this workspace's device key signs with this signing key,
with the device's name and its log in the base), signed by the signing key over the device key alone, so its proof is
reused with any name and log; `vouch` (the identity's word that a signing key is its person's, naming its box key, the
statement of 0702); and the key's name and kind beside it (0550), a second text the identity signs. Of several, the
latest by the time its maker wrote on it counts: a device whose clock ran ahead once has its later changes ignored
until real time passes it, a record dated ahead waits and then wins, and anyone passing an older statement on with a
later time brings back a box key its person replaced.

On a server, your identity's account (0611) and the device it makes you there (0170's seat) keep two passkey stores
and two vaults, joined by hand: a passkey added to one is added to the other, removed from both. And the code, the
server's folders, its settings and its flags call that device a seat, a word left from the model 0702 removed.

## What is decided

The owner chose (2026-12-13):

1. **Two records, each ordered by a number its signer signs, never by a clock** (4.3). A statement cannot carry what
   changes without its holder (each workspace's device key, the base's log, the device's name), and the holder is
   often away ([0578](0578-you-confirm-it-is-you-before-your-identity-signs.md)). So:
   - **The statement**, once a computer, by the identity: its signing key, its box key, its person's name, and its own
     name and kind (0550's key name joined in), numbered by the identity (`n`). Of an identity's statements for a
     key, the one under its latest key wins, then the higher number; a statement from before carries none and counts
     as 0. Passing an old one on brings nothing back.
   - **The binding**, once a workspace, by the signing key: this workspace's device key, its log in the base, and the
     device's name, numbered by the device (`n`, past the highest it holds of its own, and no less than its time then). The higher number
     wins, then the signature. No proof is reused: a new log or name is a new binding, signed for.
   Protocol 24, the oldest synced with too.
2. **A seat is a server device, by every name** (4.4): in the code, the words, the records (`seat` in the statement
   becomes its kind), the server's folder (`seats/`, moved once as the server starts), its settings and flags, the
   page's answers and the browser's storage scope. The vault's sealing labels stay as they are, so the vaults made
   open.
3. **One passkey store and one vault for a person on a server** (4.4): the account is your server device that also
   holds your identity. A passkey that signs your browser in approves your identity's acts too (with user
   verification, as now), mail restores as in 0709; no second store to keep in step.
4. **Account calls stay on HTTPS** (Later): the page, passkeys and the first sign-in need it anyway.

## Steps

1. **The statement.** `kuraa-device-2` (key, person, name, box, key name, kind, `n`), made by every path that states a
   device (a holder in hand, words, Settings › You's confirm, a server device); read with 0702's `kuraa-device` as
   `n` 0; ordered by the identity's log, then `n`. Protocol 24. *Built:* `n` is the holder's time as it signs, past
   any it knows it signed for the key; the key's own proof stays over 0702's `kuraa-device` text, which neither a
   number nor a key name changes, so naming a key (Settings › You) is a statement anew the identity signs, the key's
   word carried over. A vouch naming no box key (held, or a browser's present key) keeps the old texts, its key name
   by a proof of its own.
2. **The binding.** `kuraa-signs-2` (device key, log, name, `n`), signed by the signing key; `latestBy` for `signs` by
   `n`; the record store keeps the highest. *Built:* one from before is bound anew as the device next says its key.
3. **Server devices.** The rename, and the server's folder moved. *Built:* `serverDevices.ts`, `ServerDevices`,
   `ServerDeviceEntry` and the rest; the statement's and key name's `seat` is `server` (a vouch from before read so);
   the server's `seats/` is `server-devices/`, moved once as it starts, each one's list of workspaces told where they
   are now; its settings `deviceBackups` and `deviceCredentials` (the names before read from `settings.json`), its
   flags `--no-device-backups` and `--no-device-credentials` (`--no-seat-devices` gone); a credential's
   `serverDevice: true`; the page's, `/auth/api/me`'s and `/hub/api/servers`' `serverDevice`. Kept as they were, so
   what was made still opens: the vault's sealing labels (`kuraa-seat-vault`, `seat\0<id>\0…`) and its keys' names in
   the sealed store (`seat/<id>/…`); the browser's storage, named by the server device's id alone; and the browser's
   `browser-seats` list.
4. **One store.** The account's passkeys and vault folded into its person's server device. *Built:* an account's
   person's passkeys are kept once, in the account (`accounts.json`), and their server device signs in by them
   (`PasskeyStore`): its own `passkeys.json` is only for a person with no account here. Each passkey is one record with
   its wrap of the account's vault key (which seals the identity's key) and, once it has signed a browser in, its wrap of
   the server device's vault key (which seals that device's keys). The two keys stay apart, the first opening the second
   as before: a session's cookie opens the server device's keys, so a cookie that opened the identity's would let a
   running server act as you whenever your page is open, where today it needs your passkey (or, where the server keeps a
   recovery key, mail). So nothing opens more than it did, and no copy is kept in step: a passkey added on the server's
   page is the account's (the address mailed so), approving for the identity by the server's copy where the server keeps
   a recovery key, else signing in only until a device of theirs adds it; one removed, on the page or from the app, is
   gone from both and signs out where it signed in. A passkey without a PRF is still only an account's, where the server
   keeps a recovery key: the server device's page asks a PRF of each it adds, and one without signs a browser in only by
   *I have an account here*, the account's key opening the server device. The server device is still made at the first
   sign-in in a browser by the account, its identity's statement needing a passkey used with user verification; until
   then the account is the person's one store. The server device's own `passkeys.json` is joined to the account's once,
   as the server starts (merged by passkey, the wrap and the later use kept, then the file removed and logged), and as an
   identity moves here; as an account goes, its passkeys are written to its server device's folder first, each with its
   wrap of that device's vault key, then the account is deleted. A server started with its accounts off gives each
   account's person's passkeys that open their server device back to its folder (read from `accounts.json`, where
   passkeys are written as they are), so they still sign in, their ids noted (`passkeys-given.json`); turned on again,
   they are joined to the account again, and one removed on the page meanwhile (a lost device's, most often) is removed
   from the account too, its sessions ended, never brought back.
   **The vault stays two keys, chained:** the account's opens the server device's, never the reverse, as a session's
   cookie opens the server device's and must never open the identity's.
5. **One of each.** `serverOrigin`, the `/info` fetchers, `AccountAct`, and the two ways a server device is made.
   *Built:* one `serverOrigin` and one `serverInfo` (serverAccount.ts), which `serverAt` (serverDevice.ts) asks; one
   `deviceAsked`, the two asks that make a server one of your devices, by its address or over its pairing (yourServers.ts);
   `AccountAct` in the kernel (`@kuraa-writer/kernel/account`), for the host, the server (through the host) and the
   server's page; `kuraa-account-ask` and `kuraa-server-info` with the other signed texts in the kernel's `signed.ts`.

## Later

- Account calls over the DHT link the app has to that server (Not now, the owner, 2026-12-13): its handshake proves
  the device, and the time-and-once guard would go; the page and passkeys stay on HTTPS.
