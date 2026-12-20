---
status: done
area: people
changes: [0755, 0743]
---
# 0802 · Sealed to a device for what it is, and to whom

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md), [0871](0871-nothing-sealed-to-a-box-key.md) and [0968](0968-the-keys-boundary-closed.md).
<!-- /made -->

> The architecture review of 15 December ([0792](0792-what-the-architecture-review-of-15-december-found.md), F2):
> `xwing-1`'s associated data is the constant `kuraa-xwing-1`, binding neither the recipient nor the purpose.

[0755](0755-sealed-to-devices-against-a-quantum-computer.md) said that what is sealed to a device's X-Wing key carries
"its context (what it is, and for whom) as associated data". It was built with a constant. So what was sealed for one
thing opened as anything: the signer's ask that opens what was sealed to a device and gives it to the host (`open`,
for your settings key or a server device's vault) opened an epoch's lockbox too, handing the host a space's key that
[0743](0743-the-keys-in-a-signer-of-their-own.md) keeps in the signer alone (`lockboxOpen` holds it there, and gives the
host only its name). Where the signer is apart from the host (the desktop app's, the iPhone's, a server's program), a
host at fault could have had every space's key so.

## Decided

- **`xwing-2`**: the same bytes as `xwing-1` (X-Wing's ciphertext, a nonce, XChaCha20-Poly1305 under X-Wing's secret),
  its associated data `kuraa-xwing-2`, NUL, the purpose, NUL, then the recipient's X-Wing public key (its 1,216 bytes).
  A purpose holds no NUL. So it opens only with that key's secret, as what it was sealed as.
- **Purposes:** an epoch's lockbox, `kuraa-lockbox:<epoch's name>` (the name hashes the workspace, the space and the
  key, so a lockbox for one epoch opens as no other's); and what `open` gives the host, each named:
  `kuraa-settings-key`, `kuraa-server-device-vault`, `kuraa-account-vault` (signerRoles.json's `opens`, read by both
  signers). `open` asks for one of these by name; any other, a lockbox's among them, is refused, not opened. The
  signers' channel's `open` ask carries the purpose as a third field (host, app and server program are released
  together).
- **Written only as `xwing-2`; `xwing-1` still read** (`// TRANSITION(0802, until 0.33)`), as lockboxes, settings keys
  and vaults sealed so are kept: what opens as `xwing-1` opens whatever it is asked for. A lockbox says `xwing-2`; one
  saying `xwing-1` is opened, kept and carried as before.
- **PROTOCOL 29.** A Kuraa from before opens nothing sealed `xwing-2` (a lockbox, your settings key, a vault), and does
  not carry such lockboxes: it waits for its key and is told a newer Kuraa is out, as with 0761. MIN_PROTOCOL and
  SEALED_PROTOCOL stay: it syncs as before.

## Steps

1. **Both signers:** signerCore.ts (`xwingSeal`, `xwingOpen`, `openRefusal`) and apps/signer (signer.rs, roles.rs,
   wire.rs), which the desktop app and the iPhone's signer are built from and a server runs as its program; the shared
   vectors (fixtures/signer/vectors.json) hold what is sealed for each purpose, for another, to another key, for
   another epoch's lockbox, and `xwing-1` from before, opened alike by both. *Built.*
2. **The callers:** lockboxes (spaceKeys.ts), your settings key (settingsKeys.ts), a server device's vault (the
   server's serverDeviceProcess.ts, yourServers.ts), a server account's (serverAccount.ts). *Built.*

## Not decided

- **X25519 sealed boxes bind nothing.** libsodium's sealed box has no associated data, so a lockbox sealed to a box
  key (a device with no X-Wing key named, a backup key) still opens through `open` as a settings key would: the host
  is handed that epoch's key. It ends as box keys are let go of for sealing (0755's *Not decided*, *When X25519 seals
  go*), or a sealing of our own over X25519 with associated data could replace the sealed box first. *Settled by
  [0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md): X25519 sealing goes at 0.33, its places marked.*
  *Done in [0871](0871-nothing-sealed-to-a-box-key.md): nothing sealed to a box key, nor opened from one for the host.*
