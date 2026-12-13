---
status: done
area: people
replaces: [0431]
---
# 0455 · Your identity in a server's vault, which cannot open it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0643](0643-passkeys-not-passwords.md). Changed by [0611](0611-server-held-identities.md).
<!-- /made -->

Takes in [0431](0431-your-identity-kept-on-a-server-under-a-password.md) (proposed: the identity kept on a server under
a password) and [0174](0174-keys-a-server-holds-change-no-one.md)'s browser vault, as the second kind of holder
[0454](0454-one-place-holds-your-identity.md) allows. Uses OPAQUE as [0171](0171-pairing-words.md) and
[0430](0430-pairing-words-opaque-in-the-render-page.md) run it.

**Status: built as [0620](0620-a-vault-the-server-cannot-open.md) (2026-12-10)**, a third way beside
[0611](0611-server-held-identities.md)'s two, which settles its *To decide*; a browser is not yet opened by a passkey.
Was: proposed (2026-12-07), planned, not to be built before [0453](0453-identity-review-of-2026-12-07.md)'s fixes
are in. The owner: *"Let's start planning a server-vault model. If it can be done securely, let's use it for bug fixes
too. Don't write any code yet."* Then, of how it is unlocked: *"yes"*, a password in the app and a passkey in a browser.

## What it is

One of the two places that may hold the identity key (0454): **one device, or a vault on one server**. With the vault,
no device keeps the key: a device opens the vault when the key is needed (adding or removing a device, approving a
browser, recovering), uses the key in memory for that act, and lets it go. The server keeps the vault sealed, and
cannot open it.

## What the server keeps, for each vault

- **A name the person chooses** to sign in by (not the identity's ID, which no one remembers, and which would say who
  keeps a vault there).
- **An OPAQUE record** (`@serenity-kit/opaque`, the server's `serverSetup` its own, kept with its keys): the server never
  sees the password, not even inside HTTPS.
- **The identity, sealed**: AES-256-GCM, with a key made by HKDF-SHA-256 from OPAQUE's export key (which the server
  never has), bound to the identity's ID and the vault's version: `{ identity key, its log, the settings key }`.
- **Each opening**, when and from which device, shown to the person in Settings › You, so an opening they did not make
  is seen.

## How it is opened

- **In the app: a password, by OPAQUE.** It works with any server. A passkey cannot be the app's way in: a passkey
  belongs to the server's domain, and the desktop and phone apps may use passkeys only for domains named when they are
  built (Associated Domains), never a server anyone runs. Doing it in the system's browser and handing the result back
  by a `kuraa://` link would carry key material over a channel easily taken.
- **In a browser: the passkey**, its PRF sealing the identity there, as a browser-only person's is now (0174, step 2):
  their vault is this vault, opened another way.
- **Guesses**: counted by the server per vault and per address, a few, then waits that double (0170's limit). A name
  with no vault is answered as one with one (OPAQUE's login with no record), so the server says nothing of who keeps a
  vault there.
- **Key stretching**: Argon2id, stronger than pairing's (*To decide*: OPAQUE's `memory-constrained` or more), and a
  password of some strength asked for, as the vault is what a stolen disk can be guessed at.

## What it holds against, and what not

| Threat | What happens |
| --- | --- |
| The server's disk or a backup of it taken | Each vault guessed at alone, offline, each guess costing the stretching: a weak password is the risk |
| A server run against its people, opened from the app | It learns nothing: the app runs OPAQUE itself, and a server not the one meant cannot test the password |
| A server run against its people, opened in a browser | It serves the page, so it can take the key: a browser-only person trusts their server (as 0174 says) |
| An old vault served (rolled back) | The app checks the log in it against the longest log your workspaces hold, and refuses an older one; a key no longer the identity's counts for nothing new (0453: H1) |
| The server gone, or refusing | The recovery key, still the last way back (0454: its keeping taken up with this record) |
| Guessing online | Counted, and answered alike for vaults and none |

## Moving to and from the vault (0454's Move…)

- **To the vault**: register, seal, keep it there; **open it once to show it opens**; only then move the identity to a
  new key made for the vault (0454's move event) and remove it from the device.
- **From the vault**: open it, move the identity to a key made on the device (in its secure chip where there is one),
  then delete the vault.
- **Changing the password**: open it, register again, seal again; the old record removed.

## Used by the fixes

What can be used before the vault is built, and what waits for it:

- **C1** (0453): the approval signs the server's key and the code's own key. The vault's openings will sign the same
  way, so the message is made once for both (`kuraa-approve`).
- **H1** (0453): the vault's check against an older log needs it; it is fixed first.
- **M2, M3**: the settings key is sealed inside the vault with the identity, so a device opening it has your settings
  too.

## To decide

1. **Stretching**: OPAQUE's `memory-constrained` (about a second a guess on a laptop) or stronger and slower.
2. **The name signed in by**: chosen by the person, or their email (which the server would then know).
3. **One server's vault or several**: 0454 says one holder; a second vault would be a second holder.
4. **The recovery key in the vault too**, sealed apart (with a passkey, or iCloud Keychain, asked first): the question
   0454 leaves for this record.
