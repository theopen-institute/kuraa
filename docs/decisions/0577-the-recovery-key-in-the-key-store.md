---
status: done
area: people
---
# 0577 · The recovery key in the key store, and said first until it is saved

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0760](0760-the-recovery-key-said-under-your-identity.md) and [0949](0949-a-recovery-key-not-saved-waits-for-you.md).
<!-- /made -->

Adds to [0576](0576-this-devices-keys-in-the-key-store.md) (this device's keys in the key store) and to 0453's M4 (the
recovery key's state in Settings › You). Follows the review of the key store and sealed settings of 2026-12-09.

**Status: built.**

## Why

The recovery key beats the identity's key: with it, anyone can take your identity. Until you say it is saved elsewhere,
it waited in `~/.kuraa/recovery.json`, in a plain file beside everything 0576 moves into the key store, so a copy of
the folder (a backup) held it. And while it is only on this device, losing the device loses it too; Settings › You said
so in one line under your devices, where few look.

## What changed

- **Kept as this device's keys are** (0576, `storedKeys.ts`): the recovery key waiting to be saved, and a recovery's
  next key (`recovery.next.json`) until it takes `recovery.json`'s place, kept in the system's key store as
  `recovery/<public key>` (after the person's folder on a device several people use) where the app has one; the file
  keeps the public half and the name. One in its file from before is moved over as it is first read (Settings › You
  reads its state as it opens). Files alone where there is no app (a server, the command line, `KURAA_PERSON`);
  `pnpm dev` on a Mac reads it from the Keychain where the app put it.
- **Everything that reads it works as before**: its state (*on this device only*, *saved elsewhere*, *missing*) is read
  from the public half alone, so a store that cannot give it now (locked) still says it is here; **Save it…** and
  recovering with it here read the secret, and are refused while the store cannot give it, never shown as another. A file
  whose key the store has not (a file from another device) is put aside, and it reads as missing.
- **Taken out with its file**: *I have it saved* (Settings › You, Sign out…, Remove…'s last step) takes the store's copy
  out too; a recovery lets go of the key it used (its secret is the identity's key now, kept as that) and keeps the next;
  signing out with the keys takes it, and any copy put aside, out. An identity replaced by another keeps its recovery key
  aside, its item with it: it may be the only copy.
- **Said first, where you look, until you save it**, without a new section and without a dialog in the way: at the top of
  Settings › You, above your devices, a warning line (the one 0454's *keep it only here* uses): *Your recovery key is on
  this device only. If this device is lost, your recovery key is lost with it, and with it the way to get your identity
  back.*, with **Save it…** opening Copy recovery key and I've saved it in place, their answers said there. Under Your
  identity, the short line as before. The welcome, where the identity's recovery key is on this device only, says it
  once: *Kuraa made you a recovery key, kept on this device only. Save it somewhere else from Settings › You: if this
  device is lost, your recovery key is lost with it.*

## Left

- Where else to keep it (iCloud Keychain, a passkey, a password, the vault), as 0454 left it, with 0455. *Settled by [0702](0702-one-holder-and-devices.md).*
- No reminder outside Settings › You and the welcome (a notice after some days, a badge on You): to be asked for if the
  line is not enough. *Done in [0949](0949-a-recovery-key-not-saved-waits-for-you.md)*: the window's sign, Save recovery key.
