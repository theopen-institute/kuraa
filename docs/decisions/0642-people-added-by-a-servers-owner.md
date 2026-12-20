---
status: done
area: servers
changes: [0502]
---
# 0642 · People added by a server's owner, and mail whose links open Kuraa filled in

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0643](0643-passkeys-not-passwords.md) and [0952](0952-accounts-by-who-and-new-accounts.md).
<!-- /made -->

> Builds on [0611](0611-server-held-identities.md)'s accounts and [0620](0620-a-vault-the-server-cannot-open.md)'s
> vaults, from [0638](0638-a-servers-settings-from-the-app.md)'s **Settings…**; narrows
> [0502](0502-links-to-settings-and-documents-by-id.md)'s links to Settings, which never carry a secret.

**Status: accepted; built; changed by [0643](0643-passkeys-not-passwords.md)** (the account made on the server's page with a passkey; a passcode's mail carries no link). Asked for by the owner (2026-12-11): *"I'd like it to be possible for server owners to add
users directly"*, and *"Can the emails that go out from the server have links that open up Kuraa automatically with the
correct identity information?"*, then *"Yes. We'll revisit the password/passkey flow after that."* to the proposal
below.

## What it was

A server with accounts let anyone with an address it allowed (`--account-domains`) make one, proving the address by a
passcode mailed to it. Its owner could not add anyone, see who had an account but by `kuraa-host server accounts` on its
computer, nor keep accounts to the people they chose. The passcode had to be typed into the app by hand.

## What it is now

**Seen and added from the app.** Under **People with accounts**, in a server's **Settings…** (0638): its accounts (each
address, name, devices, since when), its vaults and the invitations it waits on, to its owner and admins (the `accounts`
request). Its owner has **Add a person…**: an address and, if they like, a name (`invite`, needing the owner's identity
as changing settings does); and on each invitation **Send again** (a new link; the old one no longer works) and **Call
off** (`resend-invite`, `cancel-invite`).

**An invitation** is mailed at once to the address, from the server's mail: who invites them, a link, and how to get
Kuraa if they have none. The server keeps it in `accounts.json` for **fourteen days**, its token by its hash alone;
it is let go of once an account or a vault is made at the address. An address with an account already is refused, as is
one outside the domains allowed; mail to one address at most once a minute, as passcodes are.

**Only people invited** (*Only people the owner invites*, in Accounts; `--accounts-by-invitation` on the command line):
an address not invited is mailed that accounts here are by invitation, in place of a passcode, and answered in the app
as an address invited is (the server says no more about who has an account or an invitation than before). Signing in to
an account that is there already, and resetting its password, go on as before.

**The link in the mail** goes to the server's own page (`https://<domain>/auth/invitation#…`, `/auth/passcode#…`),
which opens `kuraa://settings?section=you&open=sign-in&server=…&email=…` with the invitation (`invite`) or the passcode
(`id`, `passcode`, `for`) after it, says what to do if Kuraa is not on that computer, and shows a passcode to type as
well. What follows the `#` is never sent to the server by the browser. In the app:

- **An invitation** opens the account's form with the address filled in, the name the owner gave, and the address
  proved by the invitation (`/invitation`, which gives the same proof a passcode does): the person chooses a password
  (and, where vaults are offered, who can open it) and makes their account. Nothing is made until they do.
- **A passcode** opens the form at the address with the code filled in: the account made, or its password reset, as
  they choose and confirm.
- Opened where **someone is signed in already**, the link is not acted on: the window says so, and offers to move that
  identity to an account there (an invitation), or to use *Someone new* (on the desktop's menu) to sign in as the person
  invited. In the welcome, it fills in the welcome's form.
- The same on an iPhone, which takes `kuraa://` links (0391); a link the app parses that is not as the server makes it
  (a token of 16 to 64 letters, digits, `-` or `_`; a code of eight digits; an address) is left out, and the rest
  opened.

## Why

- **An invitation is the address proved** by the person reading the mail, as a passcode is; the owner never sees or sets
  a password, and the identity is made on the person's device or by the server only when they choose.
- **A secret in a link, narrowly** (0502 said none): a link that signed someone in, or acted, could be sent by anyone
  to anyone. These fill in a form whose secret proves only what the mail already proves, the person reading it; nothing
  is done until they choose a password and confirm, in a window they are looking at.
- **Through the server's page**, not `kuraa://` in the mail: mail programs drop or mangle links to apps, and a page can
  say what to do without Kuraa.

## Not decided

- **Removing an account by its owner**: deleting an account the server made deletes that identity, with all its
  devices; for later, with a way to warn and a time to take it back.
- **Workspaces given with an invitation**: a server cannot invite to a workspace (its owner does, 0451); a person
  invited is invited to a workspace as now, once they have an identity. *Done in [0698](0698-workspaces-a-server-gives.md).*
- **Passkeys in place of passwords**: the owner's next question. Signing in by the server's web page (the app opening it
  and taken back by a one-time `kuraa://` link) would let accounts use passkeys; whether vaults (0620) stay, sealed by a
  passkey's PRF in place of a password, or go, is for that record. *Done in [0643](0643-passkeys-not-passwords.md).*
