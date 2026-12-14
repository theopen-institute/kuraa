---
status: done
area: people
changes: [0152, 0169, 0454, 0484, 0657, 0767]
---
# 0772 · Your identity key, and where it is kept; settings' heads simpler

**Status: asked for by the owner (2026-12-14); built.**

## Why

Your identity in Settings › You began *Signed in as Peter Graif on Laptop.* The owner: *"Why does the identity panel say
'Signed in as...'? Is that a property of identity? Shouldn't we perhaps be saying where the identity is stored?"*

It is not. Signing in is the device's: who uses it now, among the people who may (0402, 0479), and signing out is in
Your devices. An identity is not signed in anywhere; its key vouches for each of your devices' signing keys. What it has
is a name and a place: the device or server keeping its key (0454). That place was said only where it was unusual (kept
in memory, on another device, by a server, gone from here: four lines of their own), and not at all in the usual case,
this device's key store, where only the *keeps your identity* tag in Your devices hinted at it.

And *Add a device…* in Your devices was a row with › (a subpanel link), the same shape as the devices above it, which
are things to open; it is an act, and the owner asked for it as a button.

## Decision

1. **Your identity key's first line is whose it is and where it is kept, in every case**: *Your identity key, for Peter
   Graif, is kept on this device, Laptop, in its key store.* Or: in a file readable by your account (outside the app, or in
   development); only until Kuraa closes, with *keep your recovery key safe* (no key store); on another device of yours,
   by name, where adding or removing a device is done; by a server, for your account's address, with *Change its
   address…*; or that this device kept it and no longer has its key, with the ways back (0748). The four lines that
   said these apart are gone; *This device has no key store, so its keys are kept in files* is said wherever it is so.
   The (?) beside the line keeps what 0767 put there. Built.
2. **"Signed in" is said only where signing in happens**: Sign out…, the People menu, a server's sign-in. Built.
3. **Add a device… and Move your identity key… are buttons**, not rows with ›: Add a device… under the list of your devices,
   Move your identity key… (or Keep your identity key on this device instead…) beside Recovery options…. Built.
4. **Sign out… is beside You's name**, at the head of the section, as Rename… is beside the workspace's (the owner's
   ask), not under Your devices (0484): signing out is the person's, not one of their devices'. Shown, as before, where
   the device keeps people (0402). Built.
5. **No (?) beside a settings section's name** (You, Host, Components, …). It said whom the section applies to and where
   its settings are kept (0169, behind a (?) since 0152 and 0657); the owner: *"useless. Get rid of it."* The section's
   name stands alone; what a setting does is said beside that setting. Built.
6. **"Your identity key", not "Your identity"**, in the section's heading and wherever the app, the server's pages and
   its mails say what is kept, moved, recovered or lost: *Move your identity key…*, *keeps your identity key*, *My
   identity key is lost for good*, *Their new identity key*. The owner: *"'Your identity' is confusing and grandiose."*
   What the section shows is one key: where it is kept, moving it, and the recovery key that replaces it. Where a key was
   said to be given a new key, it is now *replaced with a new one*. The records, the code, and what a server's owner
   reads (its command's help, its log) keep *identity*: an identity is still a stable ID whose key can change (0702).
   Built.
