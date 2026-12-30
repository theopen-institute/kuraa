---
status: done
area: people
changes: [0611, 0642]
replaces: [0455, 0620]
---
# 0643 · Passkeys, not passwords: an account approved on its server's page; no vaults

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0694](0694-six-digit-codes.md), [0702](0702-one-holder-and-devices.md), [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md), [0805](0805-a-passkey-added-by-mail-waits.md), [0913](0913-an-account-made-from-the-sign-in-page.md) and [0948](0948-sign-in-by-situation.md).
<!-- /made -->

> Changes [0611](0611-server-held-identities.md)'s accounts (no password: a passkey, used on the server's page) and
> [0642](0642-people-added-by-a-servers-owner.md)'s mail (an invitation makes the account on the page; a passcode's
> mail carries no link). Undoes [0620](0620-a-vault-the-server-cannot-open.md): no vaults. Keeps
> [0170](0170-signing-in-to-a-server-from-a-browser.md)'s *no password* for every server, accounts or not.

**Status: accepted; built; its code six digits since [0694](0694-six-digit-codes.md).** Asked for by the owner (2026-12-11), on whether a vault solved a problem people have:
*"To me, a password seems less secure than the trust required towards a server. If people don't trust servers, they
can always just use a locally stored identity. Are vaults solving a problem that doesn't exist?"*, then *"Yes, let's
get rid of vaults. No passwords anywhere, just passkeys. Implement it."* And earlier: *"directing to the website for
signin is fine, if that allows us to use passkeys."*

## Why

A vault (0620) kept the identity sealed by a password, so the server could not use it. But a password is the weaker
secret: guessed, reused, phished, forgotten. Someone who does not trust a server keeps their identity themselves (0454),
which needs no server at all; someone who trusts it gains little from a password that the server's own page asks for.
So two ways to keep an identity remain, as 0611 had them: **your own control**, or **a server's account**. And an
account is signed in to by a **passkey**, not a password.

A passkey belongs to the server's web address (its *relying party*), so the app cannot make or use one itself: the
server's page does, in the person's browser, and tells the app what was approved.

## How it goes

**An ask, approved on the page.** Where the app needs the account (to sign in, to lend the identity's key for an act,
to move an identity in or out, to change its address), it makes a secret, sends the server only its SHA-256 with what
it asks for (`/auth/api/account/ask`), and opens the page the server names: `/auth/app#ask=…`. The page says which
device asks, for what, and (for an identity named) whose account it must be. The person approves with their passkey
(user verification required); the page is given an eight-digit code, and sends it back to the app by
`kuraa://account?ask=…&code=…` (with `&person=` where the ask names an identity, so the desktop app gives it to that
person's window), and shows it to type there too. The app then gives the server its **grant**: the ask, the code and
the secret. The grant is used once, within ten minutes; five wrong codes end the ask. The secret never leaves the app
that asked, so someone who sees the page or the code, or who sends the person a page of their own asking, gains
nothing. An act needing the identity's key carries the grant in `x-kuraa-account-grant` (the `ask.code.secret` line),
where 0611 carried a password.

**A passkey made by an address proved.** An account is made, or given a new passkey (one lost, a device new to it, or
an account from before this), on the page: the address is proved by a passcode mailed to it (as 0611), then a passkey
is made (resident, user-verified, with PRF as a seat's: 0174). The page's passcode proves whichever the address is:
one with an account (a passkey added; the address mailed so) or one without (an account made, with a name), unless
accounts are by invitation (0642) and it was not invited. A new address for an account is proved by a passcode of its
own kind (`address`), which makes no account, so it cannot pass by an owner's invitation. An account keeps up to twenty
passkeys.

**Moving an identity here** is approved by the address the account will have and the passkey made for it there,
never by an existing account's passkey; the passkey is kept once the move is made.

**An invitation** (0642) opens the page at `/auth/invitation#…`: a name, and the account is made with a passkey on
that device. Then the person signs in to it in Kuraa (Settings › You › **Sign in with a server account…**, the page's
**Open Kuraa** link opening it with the server's address), or in the browser once a workspace there has them in.

**A browser signing in by its account** (*I have an account here*): the account's passkey (or one made by its address)
approves the browser's code as the identity kept there, as the app approves one (0170, 0474), and that passkey signs in
to the person's place on the server from then on: one passkey for a person there, not two. An account's passkey used at
the seat's own sign-in before that is refused with a message to use *I have an account here* the first time.

**What goes.** Passwords and their scrypt, wrong-try counting and resets (a passkey is not guessed, and a lost one is
replaced by the address); vaults, OPAQUE on the server for them, *Who can open it*, *Opened lately* and their mail; the
host's create, reset, password and invitation routes for accounts, and 0642's links that filled in an address, an
invitation or a passcode in the app. A passcode's mail carries no link: the passcode is typed where it was asked for.
OPAQUE stays for pairing words (0171, 0430).

## For those who had them

There is no public use yet (merit over compatibility). An account made
with a password keeps its identity; its person makes a passkey by their address the first time the page asks. A vault
is let go of with this release: its person recovers their identity with their recovery key, which was always theirs
(0620), and keeps it in their own control or moves it to an account.

## Not decided

- **Listing and removing an account's passkeys**, in Settings › You or on the page. Today a lost device's passkey stays
  until twenty newer ones push it out; the account's address is mailed whenever one is made. *Done in [0702](0702-one-holder-and-devices.md).*
- **A link back reaching the wrong window**: on a device where several people are signed in, an ask for no identity
  (signing in) goes to the main window; elsewhere the code is typed. *Known limit.*
- **Passkey-sealed identities**: the identity's key sealed by the passkey's PRF, so the server holds it unread, as a
  browser's keys are (0174). Possible later, without a password. *Decided against: 0702, a server holder signs and keeps no key sealed by a passkey.*
