# 0610 · A server keeps accounts: an email address and a password

Takes up [0455](0455-your-identity-in-a-server-vault.md) (your identity in a server's vault, planned, not built) and
answers its second question: the name signed in by is **your email address**. Adds what a conventional account has
beside a password: the address proved by a **passcode** sent to it, and a way back by it. Changes
[0170](0170-signing-in-to-a-server-from-a-browser.md)'s *no open sign-up, no password, no email* for a server whose
operator turns accounts on; one that does not is as before.

**Status: proposed (2026-12-10); recoverable accounts decided by the owner; steps 1 and 4 (the server's side of
accounts and of resets) built on its branch.**

> The owner (2026-12-10): *"I would like to investigate the possibility of using servers as identity management
> platforms. This would allow people to use more conventional email+password/passcode combinations to create and
> recover accounts. Investigate what would be involved with this and begin work on making it possible."*
>
> Then, of recovery by email needing a server that could open the account: *"yes, recovering an account from a
> password reset is a less secure way forward and requires trust in the server. That's why this is an optional
> implementation, not a requirement. Please go forward with that anyway."*

## What there is now

Your identity is a key log ([0066](0066-permissions-without-a-centre.md)) held in one place
([0454](0454-one-place-holds-your-identity.md)): one device, in its key store. A new device gets in by three words
typed on the holder ([0171](0171-pairing-words.md)); a browser on a server by four words approved from the app, then a
passkey ([0170](0170-signing-in-to-a-server-from-a-browser.md), [0174](0174-keys-a-server-holds-change-no-one.md));
a lost holder is taken back with the recovery key. Nothing asks for an email address or a password, and someone who
loses their only device without keeping the recovery key has lost their identity. 0455 planned the vault for this,
under a password, and left four questions; nothing of it was built.

## What an account is

An **account** on a server is the 0455 vault, found by an email address:

- **Its name: your email address**, lower-cased, one account per address on a server. The server learns the address;
  it is no secret, and the server needs it to write to you.
- **The address proved** before anything is kept under it: the server mails a **passcode** (eight digits, ten minutes,
  five tries), and only a request carrying the proof it was typed may make or reset an account. No one can make an
  account under an address that is not theirs, or find out from the server whether an address has one (below).
- **Its password, by OPAQUE** (`@serenity-kit/opaque`, as pairing runs it, 0430): the server keeps a record made from
  it and never sees the password, not even inside HTTPS; a login gives the device an *export key* the server never
  has.
- **The vault**: the identity key, its log and the settings key (0455), sealed with a **vault key** of 32 random
  bytes; the vault key sealed with a key made from the export key (HKDF-SHA-256). The server keeps both sealed boxes
  and opens neither. Two layers so that a new password seals the vault key again and the vault stays as it is, and so
  that a recoverable account (below) can hold the vault key apart.
- **Bound to the identity**: the device making the account sends the identity's log and a signature by its key over
  the server, the address and the OPAQUE record (`kuraa-account`), so an account is only ever kept for an identity
  by whoever holds it, and the server can say whose an account is without being able to open it.

### Signing in

Address and password, on a new device: OPAQUE's login; the server answers an address with no account as one with one
(OPAQUE's login with no record, made from a secret of its own, so the answers do not differ), and gives the sealed
boxes only once the login's last step proves the password. The device opens the vault key, then the vault, and goes on
as the holder would: vouches for its own signing key, gets the settings key, is offered your workspaces (0387); then
lets the identity key go (0454: the vault is the holder). OPAQUE checks the password on the device, so the server
never hears of a wrong one: what it counts is logins begun, five at an address without signing in, then waits that
double, up to a day, alike for addresses with an account and without; and each network address, as signing in is
(0170). Someone can make your address wait by guessing at it; they cannot get in by it.

### Passwords and passcodes

- **A password**, which the device stretches (Argon2id) before OPAQUE: this is what a taken copy of the server's files
  can be guessed at, one account at a time. A long one is asked for, and six words offered (`randomWords`: 66 bits,
  as easy to type as pairing words).
- **A passcode is never the way in.** A code mailed to you proves the address: to make an account, to start a reset,
  to change the address. Signing in by a mailed code alone (as some services do) would give whoever reads your mail,
  or runs the server, your identity at once: it is not offered.
- **A short numeric passcode in place of a password** (a PIN) is not offered either: a server's files would give it up
  in seconds. A PIN is safe only where hardware limits the guesses (as Signal's recovery does in secure enclaves); a
  server anyone runs has none.

## The one hard limit: recovery by email

A sealed vault opens only with the password. **No email can bring back a forgotten password**: if the server could
give your identity back for a passcode, it could also use it, and so could anyone who takes its files or your mail.
Conventional services accept that: the provider can always act as you. Kuraa so far never has. So there are two kinds
of account, the person choosing:

| | **Sealed** (the default) | **Recoverable** (where the operator offers it) |
| --- | --- | --- |
| Who can open it | Only the password | The password, or the server after a reset by email |
| Password forgotten | Back by another device of yours or the recovery key, then a new password; else the account is deleted by a reset by email, after the same wait, and you start again | A reset by email: a passcode, then a **wait** (48 hours unless the operator says) during which the address is told, with a link that stops it, and signing in with the password stops it too; then the device that began it opens the account and sets a new password |
| What the operator could do | Nothing with it; guess at weak passwords from its files | Act as you, as any conventional provider can |
| Against an operator gone bad | Holds | Your recovery key, if you kept it, still takes the identity back (it is never in the escrow); the wait gives your devices time to see it |

A recoverable account keeps the vault key, besides the password's box, sealed with a key the server keeps apart
(`accounts-escrow.key`, beside `accounts.json`), released only at the end of a reset's wait. The choice is said
plainly where it is made: *The server's operator could open a recoverable account. Choose it only on a server you
trust as you would your email provider.* It is the person's, at making the account or later (a new sealing with
the key, or without it), and can be undone: a sealed account's server keeps nothing that opens it.

### A reset, as built (step 4)

- **Asked**: the address and a passcode, as for making an account (`/reset`, then `/confirm`). An address with no
  account is mailed so, and answered as one with one. The passcode's mail says what a reset does to this account:
  opens it after the wait, or deletes it.
- **Begun** (`/reset/start`): the device that began it is given a token to finish it with; the address is mailed when
  it can be finished and a link that stops it (`/auth/account/stop?t=…`: a page with a button, as mail scanners open
  links; the token in the link is what allows it). One reset at a time, so asking again cannot put one off.
- **Stopped**: by that link, by the device that began it, or by signing in with the password; the address is told.
- **Finished** (`/reset/finish`), after the wait and within a day of it: a recoverable account is opened (its vault
  key, its sealed boxes and log, and a session to set a new password by, which ends the reset); a sealed one deleted.
  Early, 425 and when.
- **The vault's form** is fixed by this step, as the server checks that a recoverable account's key opens it:
  AES-256-GCM, the nonce (12 bytes), the text and its tag, base64url, bound to the identity
  (`kuraa-account-vault\0<identity>`). A key that does not open the vault is refused, and a new vault sealed with a
  new key must bring that key, or make the account sealed: a reset never ends on a key that opens nothing.
- **Devices told** of a reset (*That wasn't me* on any of them) comes with the app (step 2): the server now tells the
  address alone.

## Mail

A server with accounts sends mail (`--smtp smtp://user:password@host:587`, `--mail-from`), by Nodemailer, as
established and as widely used as any. What it sends: the passcode; a mail when an account is made; a mail when someone
asks to make one under an address that has one already (*you have an account here: sign in, or reset your password*),
so the server's answers are alike for both; a reset asked for at an address with none; a reset begun, stopped and
done; an account made recoverable or sealed again. Each address gets at most one mail a minute and
ten an hour, and each network address its share (0170's limit), so the server cannot be used to flood a mailbox.

## Which servers offer it

Off unless whoever runs the server says so (`--accounts`, with a web side and `--smtp`), as roles are (0451): a
server that does not is unchanged. `--account-domains example.org,…` keeps it to addresses at those domains (an
institute's own server); with none, any address. Recoverable accounts are a second choice of the operator's
(`--account-recovery`); `--account-reset-wait <hours>` sets the wait (48 unless said, 1 to 720). An account is kept until deleted (by its holder, by a sealed reset, or `server accounts
delete <address>` at the shell); `server accounts` lists them, by address and identity, nothing else.

## What it holds against, and what not

As 0455's table, with:

| Threat | What happens |
| --- | --- |
| Someone with your mail, on a sealed account | They can only delete the account by a reset (you are mailed as it starts, and it waits as a recoverable one does); your identity stays with your devices |
| Someone with your mail, on a recoverable account | A reset, seen by your devices and your mail for 48 hours, stopped by any of them |
| Finding out who has an account | Sign-up, login and reset answer alike; only the address's owner is mailed |
| A server not the one meant, in the app | Learns nothing of the password (OPAQUE) |
| A server's page, in a browser | Serves the code, so can take the password as typed: a browser-only person trusts their server (0174, 0455) |

## Steps

1. **The server's side** (built, this branch): `accounts.ts`, kept in `accounts.json` with its OPAQUE setup;
   passcodes mailed (a `Mailer`; Nodemailer for `--smtp`, or `KURAA_SMTP`); `/auth/api/account/…`: `passcode`,
   `confirm`, `register/start`, `register/finish` (by a proof: a new account; by a session: a new password; the
   identity's signature, `kuraa-account`, checked against its log, which the server keeps and only adds to),
   `login/start`, `login/finish` (the sealed boxes given; a session for ten minutes, made from OPAQUE's session key on
   both sides, never sent), `seal` (the next version only), `DELETE` (the account); limits; answers alike;
   `/auth/api/info` says whether accounts are offered; `--accounts`, `--account-domains`, `--smtp`, `--mail-from`.
   Asked by the app (no Origin) or the server's own page; a page elsewhere refused. Left for 1b: `server accounts`
   and `server accounts delete <address>` at the shell (`Accounts.list`, `removeAddress` are there).
2. **The app**: 0454's *Move…* gains *To an account on a server…* (address, passcode, password; the vault sealed;
   opened once to show it opens; then moved to a new key, as 0455 says); *Change password…*; the welcome and *Who is
   using Kuraa?* gain **Sign in with an email address**. The OPAQUE client in the host, and on an iPhone in its
   render page (0430).
3. **Browsers**: the server's sign-in page takes an address and password beside the passkey, for a browser-only
   person, whose identity is then their account's.
4. **Recoverable accounts and resets** (the server's side built, this branch): the escrow, the wait, the reset's
   calls and the page that stops one; `--account-recovery`, `--account-reset-wait`. The app's side (choosing it, the
   reset, *That wasn't me*) comes with step 2.
5. **The server as a directory** (later, its own record): People › Add by email address: an invite mailed by the
   server to an address, which finds the person's identity where they have an account.

## To decide (the owner's)

1. ~~Recoverable accounts at all~~: yes, offered by the operator and chosen by the person (above). The wait: 48
   hours unless the operator says.
2. **Who may make an account** on a server that offers them: anyone with an address (proposed, `--account-domains` to
   narrow it), or only people already in its workspaces or invited by email.
3. **The stretching**: OPAQUE's `memory-constrained` Argon2id (64 MiB, about a second on a laptop; proposed, as a phone
   must run it) or stronger.
4. **Short passwords**: refused under 12 characters (proposed), or warned of.
5. **Several servers**: an account on more than one server would be more than one holder (0454); proposed, one, with
   *Move…* to change it.
