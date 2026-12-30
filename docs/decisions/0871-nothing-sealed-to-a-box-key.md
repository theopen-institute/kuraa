---
status: done
area: people
changes: [0454, 0709, 0755, 0777, 0802, 0806, 0870]
---
# 0871 · Nothing sealed to a box key, now: X-Wing alone, and devices signed in with an account name theirs

> Builds [0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md)'s step 3 now rather than at 0.33, as the
> owner chose (2026-12-17) with backwards compatibility not a priority: no waiting, no carrying old devices across. The
> next release is a minor one for it. No `PROTOCOL` bump: what an older device sends is read as before; what it is sent
> changes.

**Status: built.**

## What was found

0870 planned the end of X25519 sealing on the word that every device names an X-Wing key by then (0755). Checked as it
was built, two do not:

- **A device signed in with a server account** (0611) was vouched for with its box key alone: the identity on the
  server named no X-Wing key for it, and no device holds that identity to name it later (0755's naming runs where the
  identity's key is). Its account vault ([0709](0709-a-servers-keys-open-only-while-you-are-there.md)) was sealed to its
  box key alone too.
- **A backup key whose X-Wing half was never named** ([0806](0806-the-recovery-key-opens-and-finds.md)): an identity
  made before 0806 step 4 whose recovery key is on none of its person's computers
  ([0862](0862-an-owner-who-lost-everything-and-what-comes-back.md)'s carry names it only where it is).

## Decided

1. **A device signing in with an account says its X-Wing key**, with its signing key's word for it, and the identity on
   the server names it in the same act, as a holder does for a device added by its words (0755, 0779). The account's
   vault is sealed to it, `xwing-2` for `kuraa-account-vault` (0802). The server keeps it (`AccountDevice.xwing`); a key
   newly said seals the vault again. *Built.*
2. **Nothing is sealed to a box key.** Both signers (signerCore.ts, core/signer) refuse `lockboxSeal` to a box key, and
   refuse `open` from one: an X25519 box binds no purpose, so the host could otherwise be handed a space's key by asking
   for a lockbox as something else (0802). `sealToKey` seals to X-Wing keys alone; `sealTo` is gone. So lockboxes go to
   each reader's devices' X-Wing keys and their backup keys' X-Wing halves alone; your settings key to each computer's
   X-Wing key as your identity named it (none named, nothing, the rest sealed all the same); a server device's vault, and
   a meeting point's answer (0806), to X-Wing keys alone, or not at all. *Built.*
3. **What was sealed to a box key before still opens where the key stays in the signer.** `lockboxOpen` opens an
   X25519 lockbox as before: the space's key never reaches the host, so it carries none of the risk, and older epochs stay
   readable on devices that never had an X-Wing lockbox for them. Nothing else sealed so is opened: a settings key, a
   server device's vault or an account's vault sealed to a box key is sealed again to the X-Wing key as it is next sealed.
   *Built.*
4. **What a box key covered meanwhile, covered otherwise.** A box key was the seal a device always had, before its
   X-Wing key was known: two places leaned on it. A device sealing a space's key for itself (from an invite link's key,
   0757, or after a recovery) seals it to its own X-Wing key, named or not yet (`sealOfMine`): it opens it all the same.
   And a reader whose X-Wing key a device learns only after it made a space's latest epoch (one who just joined) is
   sealed that epoch as the members change (`sealToNamed`, as [0777](0777-a-readers-key-carried-once-its-x-wing-key-is-named.md)
   did for what was sealed to box keys), not only at the next sealing, which may be long in coming. *Built.*
5. **A device left out says so.** One signed in with an account whose X-Wing key no statement names here
   (`PersonInfo.xwingUnnamed`) shows, in Settings › You, that new keys to sealed spaces and to your settings can't reach it,
   and *Sign in again with your passkey…*, which names it (signing in again is allowed for it, as for a device removed). A
   backup key with no X-Wing half named is asked for already (Settings › You, 0806): until then the recovery key opens no
   epoch made after. Health, which is a workspace's for its owner and admins, does not say a device's own state. *Built.*
6. **0870's markers go**: there is nothing left to drop at 0.33. *Built.*

## Not done

- **Naming the X-Wing key of a device signed in before, without asking.** The device could hand the server its key with
  its word for it, and the server name it the next time its person's passkey unlocks the identity there; a protocol, a
  store and a fetch for a handful of devices. Asking them to sign in again does it at once. *Known limit.*
- **Dropping box keys.** They still name a device (a statement's box, a lockbox's `for`, your settings' entries), and
  open what was sealed to them before inside the signer.
