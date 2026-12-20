---
status: done
area: people
changes: [0170, 0455]
---
# 0611 · Two ways to keep your identity: in your control, or in a server's

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0643](0643-passkeys-not-passwords.md), [0694](0694-six-digit-codes.md), [0697](0697-a-server-keeps-its-accounts-workspaces.md), [0702](0702-one-holder-and-devices.md), [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md), [0767](0767-your-devices-each-a-view.md) and [0951](0951-accounts-by-who-and-new-accounts.md).
<!-- /made -->

Adds a second kind of holder to [0454](0454-one-place-holds-your-identity.md) (one place holds your identity; every
other device is vouched for): **a server, by an account with an email address and a password**. Changes
[0170](0170-signing-in-to-a-server-from-a-browser.md)'s *no open sign-up, no password, no email* for a server whose
operator turns accounts on; one that does not is as before. Sets aside, for now, [0455](0455-your-identity-in-a-server-vault.md)'s
vault that the server cannot open: a third way, perhaps, later.

**Status: changed by [0643](0643-passkeys-not-passwords.md): a passkey on the server's page, not a password; and by [0694](0694-six-digit-codes.md): a passcode of six digits, ten wrong a day for an address.** Decided by the owner (2026-12-10); built and merged (the server's accounts, the app's routes, Settings › You
and the welcome); then the identity's key lent for an act, and the operator's list.**

> The owner (2026-12-10): *"I would like to investigate the possibility of using servers as identity management
> platforms. This would allow people to use more conventional email+password/passcode combinations to create and
> recover accounts."*
>
> A first design (OPAQUE, a vault the server could not open, a reset that waited 48 hours) was judged too much: *"I'm
> looking to create an alternative account pathway. The current system uses decentralized, user controlled login. I'm
> looking to create a second, server-centric model. All this 48h wait stuff seems really unnecessarily complicated.
> Shouldn't it be possible to just have the key stored somewhere and login to fetch it?"*
>
> Then: *"yes, rebuild it this way. it creates a trust dependency on the server operator and securiyt, but that's okay.
> It's opt in. We can explore other identity management modes later, but now we have two: user control, and server
> control. Make sure whatever you build has the "bridge between the two modesl" move option."*

## Two modes

- **Your control** (as before, 0454): one device of yours holds your identity's key, in its key store; others are
  vouched for by three words typed on it; a lost holder is taken back by your recovery key.
- **A server's control** (new, opt-in): the server holds your identity's key, and the recovery key where it made the
  identity. You sign in on any device with your email address and a password; the server vouches for that device's own
  signing key, as the holder does when its words are typed. A forgotten password is reset by a passcode mailed to the
  address, at once.

**The trust it asks for is said where it is chosen**: whoever runs the server, or can read your mail, or breaks into the
server, can act as you. That is the price of signing in like everywhere else, and it is opt-in.

Fetching the key at login (the owner's words) is done as 0454 would have it: the key stays on the server, which is the
identity's one holder, and each device keeps its own key, vouched for. Nothing changes for workspaces, which see a
device vouched for as before; and the key is never kept on devices, so signing out of one, or losing it, leaves
nothing behind that could act as you.

**An act that needs the identity's key** (adding a device by its words, approving a browser's sign-in, removing a
device, saying a new name) asks, on a device whose identity a server keeps, for the account's password where it would
ask for the identity's line: the host asks the server for the key with it (`/auth/api/account/key`), and holds it for
that one request, never written, as a line pasted is held (0454). Fetching the key at login, as the owner put it, done
per act; nothing of each act is built a second time on the server.

## The bridge between them: Move…, both ways

0454's Move… moves the identity between two of your devices: the new holder makes a key, the old one signs the move to
it, the new one signs it too, and the old one lets its key go. The same, with a server at one end:

- **To a server account** (Settings › You › *Move your identity to a server account…*, on the device holding it): the
  address proved by a passcode, a password chosen; the server makes a key, this device signs the move to it (keeping
  your devices' signing keys), the server signs it too and keeps the identity, and this device lets its key go, going
  on as a device vouched for. **Your recovery key stays yours**: with it you can always take the identity back, even
  from a server that will not give it.
- **Back to a device** (*Keep your identity on this device instead…*, on any device of yours signed in with the
  account): the password; the server gives the device the key it holds, and the recovery key where it made the
  identity. The device rotates to that recovery key first, committing to a recovery key made here (yours to save, as
  after a recovery), then moves the identity to a key made here. **Nothing the server kept is worth anything after.**
  The device sends the server the events; it checks that the identity's key is none it held, and deletes the account.
  Where that last call fails, the device says so (the server's copy is worthless all the same).

## How an account works

- **Made**: the address proved by an eight-digit passcode mailed to it (ten minutes, five tries); then a name and a
  password (ten characters at least: a few words). The server makes the identity, keeps it, and vouches for the device.
- **Signed in**: the address and password; the server vouches for the device's key, mails the address when a new
  device signs in, and gives the device your settings' workspace ([0205](0205-your-settings-kept-in-step.md)) as the first
  device of yours handed it there, signed by that device's own key. Never the key your computers seal shared
  credentials with ([0206](0206-credentials-and-the-version-timing.md)): that stays on your devices.
- **A password reset**: a passcode, then a new password, at once; the address is mailed that it changed.
- **A new address** (Settings › You, *Change its address…*): proved by a passcode as to make an account, then the
  password; both addresses mailed. The person's other devices, which knew the old one, find the account by their
  identity's id (the password asked all the same, wrong tries counted against the account) and keep the new address
  the server answers with.
- **Leaving a server** is taking your identity back (*Keep your identity on this device instead…*), which deletes the
  account. There is no deleting an account otherwise: where the server made the identity it holds its recovery key
  too, so an account deleted would be an identity lost. But **an identity recovered** with its recovery key (one moved
  to an account, whose recovery key stayed its person's) leaves the account's key acting as no one: the device that
  recovered it shows the server the log (`/auth/api/account/remove`), and the server deletes the account where that log
  takes the identity from every key it kept, and mails the address (2026-12-11; a vault's is deleted the same way, 0620).
- **Kept** in `accounts.json` beside the server's own keys, readable only by whoever runs it; passwords by scrypt
  (2^15, 8, 1), as 0432 chose for published pages.
- **Answers alike**: making an account where one is, or resetting where none is, mails the address instead of a
  passcode, and answers the same; a wrong password and an address without an account are refused alike, and as slowly.
- **A device removed** (a revocation, signed by the lent key) is told to the server too, signed by the identity
  (`/auth/api/account/devices/forget`): it is no longer among the devices the account vouched for. Signing in again with
  the password there, it does so with a new key, as signing in again does in your own control.
- **A browser** signs in to the server keeping the account with the address and password (its sign-in page: *I have
  an account here*, where the server keeps accounts): the identity held there approves the browser's code itself, as
  the app does (0170), vouching for its seat's key and for the browser's own key for changes (0174); then a passkey,
  or on a shared computer signed in for that visit (0173), as after any approval. The address is mailed that a browser
  signed in. Tries count against the address, as signing in does, and against the network address.
- **Limits**: five wrong passwords at an address, then waits that double, up to a day; mail to an address at most once
  a minute and ten an hour; the server's limits per network address as for its other calls; the app's calls refused
  from another page's origin.
- **Offered** by whoever runs the server: `kuraa-host server --accounts --smtp smtp://… --mail-from …`, optionally
  `--account-domains example.org` (only those addresses). `kuraa-host server accounts` lists them (address, name, how
  many devices, since when), never a key or a password.

## In the app

- **Settings › You**: where this device has no identity, *Sign in here as you from another device* offers *Sign in
  with an email address…* (sign in, make an account, or a forgotten password). Where it holds your identity: *Move your
  identity to a server account…*. Where a server keeps it: *Your identity is kept by …, for …*, and *Keep your identity
  on this device instead…*. Subpanels of You, no new section.
- **The welcome** (0386), for someone who already uses Kuraa: *Sign in with an email address* beside the words and the
  pasted line.
- The device remembers which server keeps its identity, by which address (`account.json` beside its person's file).

## Not decided

- A third mode, 0455's vault the server cannot open, as the owner said: *"We can explore other identity management
  modes later."* Built since as [0620](0620-a-vault-the-server-cannot-open.md). *Decided against: built as 0620, then no vaults by 0643.*
