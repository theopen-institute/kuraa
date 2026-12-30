---
status: done
area: people
---
# 0578 · You confirm it is you before your identity signs

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0743](0743-the-keys-in-a-signer-of-their-own.md) and [0971](0971-the-keys-boundary-closed.md).
<!-- /made -->

Builds what [0454](0454-one-place-holds-your-identity.md) decided and its step 4 left (*"Touch ID asked for when the
identity signs"*); adds to [0391](0391-the-platform-for-the-host.md)'s key store (`platform.keyStore` 1.1). Leaves
[0575](0575-pnpm-dev-reads-the-keychain.md) as it says.

> Asked for by the owner (2026-12-09): an act that signs with the identity's key, on a device that keeps it in the
> system's key store, asks for the person's presence first, and the key is not kept in the host's memory between acts.

**Status: built.** Tried by its tests and the app's checks; the system's dialogs are not tried by any test (none can
press Touch ID), so they are left for the owner to try by hand (below). Windows Hello is built and compile-checked, not
run.

## Where it stood

The identity's secret key was in the Keychain (Credential Manager, the Secret Service), as 0454 decided, read by the
host each time it read the person (`readPerson`), so held in its memory nearly always. The Keychain stopped another
program copying it, not the running host using it: any program running as the person could ask the host, over its local
API (its address and token in a file only they can read), to vouch for a device, approve a sign-in or copy the
identity's line, and nothing asked them.

## What is decided

### Asked once, for an act you start

Where the app's key store keeps your identity's key, the host never reads it but for an act you have just started, and
then the app first asks that it is you, the system's own dialog saying what Kuraa is trying to do:

| You do | The dialog says Kuraa is trying to … |
|---|---|
| **Add a device…**, its words typed and **It's mine** | add ‹its name› to your devices |
| **Move your identity…**, its words typed and yes | move your identity to ‹its name› |
| **Keep it only here** | keep your identity on this device alone |
| **Remove…** a device (Settings › You, or one of yours in a workspace's People) | remove a device from yours |
| **Add a device… › A browser, on a server**: its words, then **Approve** | approve a sign-in on ‹the server› (asked once, as its words are looked up; the approval within two minutes uses it) |
| **Copy your identity** (its line) | show your identity's line, to copy it |
| **Sign out of this device…** with your keys deleted | sign out and delete your keys from this device (asked before anything is done) |
| Your servers: **Add an admin…**, **Make owner**, an admin taken off | make words for a new admin of ‹server›, hand ‹server› on to a new owner, take an admin off ‹server› |
| **Confirm…** after renaming yourself (below) | say your name, ‹name›, in your workspaces |

- **Once for the act** (`identityAct` in `person.ts`): read once with your presence, held for that act alone, every
  signature in it made with it (approving a browser signs four things), then let go of. Asking whether a sign-in is
  yours and approving it are two requests and one act: what the first read is lent to the second, for that server's
  code alone, for two minutes at most (as long as the code is good for, 0454).
- **Declined**: the act is refused and nothing done (403, kind `not-confirmed`; the page says *Nothing was done, as you
  did not confirm it was you. Try again, and confirm when your device asks*). Nothing read is kept. Sign out with your
  keys deleted, declined, does not sign out.
- **Acts that need no read** ask nothing: making your identity, a recovery (its key is the recovery key, in hand),
  signing in again or pasting your identity's line (the line's key, in hand for the act), the device your identity moves
  to (its key made there).
- **Not kept between acts**: the key read is held in the act's own map and the copies of the person it signs with; the
  act's end clears the map. JavaScript cannot wipe memory: what is no longer referred to is freed by the garbage
  collector.

### On which devices

- **A Mac**: LocalAuthentication's device-owner check (`LAContext`, `deviceOwnerAuthentication`): Touch ID, else the
  Mac's password (or an Apple Watch). The app (`presence.rs`, through `objc2-local-authentication`).
- **An iPhone or iPad**: the same check, in the app's Swift (`Platform.swift`): Face ID, Touch ID, else the passcode.
  Face ID needs `NSFaceIDUsageDescription` (*Kuraa asks that it is you before it acts as your identity*).
- **Windows**: Windows Hello (`UserConsentVerifier`, its dialog over the window in front through
  `IUserConsentVerifierInterop`): face, fingerprint or PIN.
- **No way to ask** (a Mac with no password, a phone with no passcode, Windows Hello not set up) and **Linux**, which
  has no such check: the key is read as before, without asking.
- **No app** (a server's host, the command line's, `pnpm dev`, the tests' `KURAA_PERSON`): as 0454 says, the key in its
  file, or the identity's line asked for (428).
- **`pnpm dev` on a Mac**: 0575's Keychain is for credentials alone, as 0575 says, and now as it does. Before this,
  `readPerson` read the identity's item from any key store it was given, so `pnpm dev`, given the Keychain through Node,
  read it too, and once Node was let in (**Always Allow**, which a Keychain item keeps in its own access list), any Node
  program could read it without asking. Now `pnpm dev`'s host never reads it (its identity is file-or-ask), and
  `scripts/dev-keychain.ts` refuses an identity's name besides, so Node is never asked for that item and never let into
  it. Where Node was let in before, Keychain Access › the `Kuraa` item named `identity/…` › Access Control takes it out;
  or **Keep it only here** / **Move…** puts the identity on a new key, in a new item.
- **The app gives it no other way**: its key store refuses `get` for an identity's key (`identity/<public key>`, after a
  person's folder) and gives it only by `unlock(name, reason)`, after the check; `{ declined: true }` where the person
  declined (platform-kit's `PresenceDeclined`).
- **The recovery key too**, where it waits in the key store to be saved ([0577](0577-the-recovery-key-in-the-key-store.md),
  `recovery/<public key>`): it can take your identity back from whoever holds its key, so it is given as that key is,
  only by `unlock` (*use your recovery key*), for **Save it…** and recovering here, never held between them. Settings ›
  You's line saying it is on this device reads its public half alone, so opening Settings never asks. `pnpm dev`'s store
  has no `unlock` and refuses it (not "none", which would put its file aside): it is shown there as on this device, and
  saved from the app.

### What runs without you never asks

The host had other uses of the identity's key, made as workspaces sync, at startup or in the background. None may ask.

1. **This device's key said in each workspace** (`syncPerson`'s vouch): said by a vouch for this device's own signing
   key kept beside your identity (`vouched.json`), as a device your holder vouched for keeps its own. Made whenever the
   identity's key is in hand: as it is made, moved here, kept only here, recovered, pasted, and in any act above (made
   again where the key or your name changed since). A device that kept your identity before this has none yet: it is
   taken from a workspace that has its vouch already (`vouchSaid`, `keepOwnVouch`), so a new workspace hears it too.
2. **Your servers asked** (who you are, a new workspace handed over, pairing, leaving one, a recovery told): by this
   device's own key, vouched for, as 0473 W1 lets any device of yours; the three requests a server takes from your
   identity alone are acts, above.
3. **A move or a recovery seen in a workspace** (`adoptLog`): the device letting the key go already has its own vouch.
4. **Keys a recovery dropped, revoked in each workspace for their cutoff**: signed with the recovered key in hand, in
   the recovery itself, for the workspaces it reaches then. Others are not told the cutoff; those keys count for nothing
   there all the same (the recovery's rotation lists the keys kept).
5. **Your name from your settings** (0292: renamed here or on another device): the identity's file renamed; what your
   workspaces show changes once your identity signs the new name: in the next act, or by **Confirm…**, which Settings ›
   You shows beside *Your workspaces still show your old name*. Before, the holder signed it at once.
6. **Browsers approved before their names were signed** (0550), named as Settings › You opens: not where the key store
   keeps the identity.
7. **Keys from before 0454's settings key** (`workspacesKey`, `serversKey`, made from the identity's secret to open
   entries sealed before 2026-12-07): not used where the key store keeps it; each was sealed again with the settings key
   as it was first opened since.

Anything that would sign outside an act refuses without asking (`IdentityNotAsked`), so a path missed here fails
plainly rather than surprising anyone.

### Why a check in the app, not one bound to the Keychain item

A Keychain item can carry its own access control (`SecAccessControl` with `.userPresence`), so the system asks for
every read, whoever reads it. That holds only in the data protection keychain. The `keyring` crate keeps the app's items
in the login keychain (the file-based one), where those flags do not apply; the data protection keychain needs the
`keychain-access-groups` entitlement, which for an app signed with a Developer ID needs a provisioning profile embedded
in it (a Developer ID profile from the team's account, 329R5JWLNS, added to the release's signing), and the items moved
there once. An iPhone has only the data protection keychain, so its items could be bound today, but an item bound to
the passcode is deleted with the passcode, losing the only copy of the identity's key. So both ask before the read,
in the app: the host cannot read the item without it, as `get` refuses it. What it guards against is what was asked:
a program asking the running host to act as you. It does not stop a program that can read the host's memory during an
act, nor one that can already read the login keychain (the Keychain asks *Kuraa wants to use your confidential
information* of any program but the app that made the item, as before).

### The secure chip, later

A P-256 key made in the Secure Enclave (`kSecAttrTokenIDSecureEnclave`, its access control `.privateKeyUsage` and
`.userPresence`) signs inside the chip and asks for Touch ID itself, and cannot be copied. 0454 step 3 made the key log
take P-256 keys (`keyKinds.ts`). It would take: the data protection keychain's entitlement and provisioning profile on
a Mac (above); the platform's key store growing `makeKey(name)` and `sign(name, message, reason)`; `person.ts` signing
through a `Signer` (async) in place of a secret key everywhere it signs; a **Move…** to a key made in the chip; and
Windows' TPM (the Platform Crypto Provider with Windows Hello) on its own. Not cheap: left for its own record.

## Left

- Trying the dialogs by hand, on a Mac, an iPhone and Windows (below).
- The vouch said with the identity in an act, rather than this device's own, is not needed for anything shown; the
  cutoff of keys a recovery dropped, in workspaces not reached in it (item 4). *Known limit.*

### To try by hand

On the desktop app built from this branch, signed (the Keychain, and so the key store, is offered only to the app
bundled):

1. Open Settings › You and a workspace; let it sync. Nothing asks.
2. **Add a device…** with another device's words, **It's mine**: the dialog says *Kuraa is trying to add ‹name› to your
   devices*. Cancel: *Nothing was done…*, and the other device stays unvouched. Again, confirm: added.
3. **Copy your identity**: asked; cancelled, nothing copied.
4. **A browser, on a server**: asked once, as its words are looked up; **Approve** asks nothing more. Approve after
   more than two minutes: asked again (or refused by the server, the code being old).
5. **Remove…** a device: asked once. Removing one of yours from a workspace's People: asked.
6. Rename yourself in Settings › You: nothing asks; *Your workspaces still show your old name* with **Confirm…**:
   asked once; People show the new name.
7. **Move your identity…**, and **Keep it only here** where shown: each asked once.
8. **Sign out of this device…** with your keys deleted: asked before anything happens; cancelled, still signed in.
9. On an iPhone: Face ID with *Kuraa asks that it is you…* the first time. On Windows: Windows Hello over Kuraa's
   window.
