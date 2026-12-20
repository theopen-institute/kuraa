---
status: done
area: people
changes: [0643]
---
# 0913 · An account made from the sign-in page

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0947](0947-sign-in-by-situation.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-18); built.** Looking at kuraa.theopen.institute's sign-in page, which keeps
accounts open to anyone: *"how do i create a new account from the front page? Everything there seems to assume I've
already got an account"*, then, on the proposal, *"yes, build the Make an account button"*.

## What was there

An account was made in three ways: from the Kuraa app (Settings › You › *Sign in with a server account…*, or the
welcome), which opens the server's page to approve its ask ([0643](0643-passkeys-not-passwords.md)); by an invitation's
link ([0642](0642-people-added-by-a-servers-owner.md)); or by moving an identity there. The sign-in page's first screen
offered *I use the Kuraa app* and *I have an account here*. Someone without an account learned how to get one only once
they had chosen the second, typed their address and the passcode mailed to it: *There is no account at this address…
Make one in the Kuraa app, or with the link in your invitation.*

## What is decided

- **Make an account** on the first screen, under *First time here?*, wherever the server keeps accounts, above *I have an
  account here*. It goes as the app's sign-in does where the address has no account: the address, proved by a passcode
  mailed to it (said to be at the server's domains, where it keeps accounts only for those), then a name, then the
  passkey, then the recovery key made in the browser and saved there. It ends as an invitation's link does, the account
  made: *Get Kuraa*, and *Open Kuraa* to sign in to it there; without the invitation's line that its link keeps working.
- **The server is unchanged**: a passcode for an address with no account already proves it to make one, and a passkey
  made by that proof, with a name, already makes it (the invitation's page used both). Where accounts are by
  invitation, the server mails an address not invited so, as before.
- **Where accounts are by invitation, the screen says so** at once, with no address asked: ask whoever runs the server
  to invite you, and use the link in its mail. Shown to everyone, as the server's `/auth/api/info` already says it.
- **Not on a shared computer** (*This is a shared or public computer* ticked): the screen says to make the account on a
  device of your own, as the passkey stays where it is made; as *I have an account here* makes no passkey there.
- **An address with an account already**: where a passcode may add it a passkey, the page says so after the passcode,
  and sends them to *I have an account here*; where not, the server mails no passcode but that its account adds passkeys
  only from a device of theirs, as it does for *I have an account here* (0702). The page never says whether an address
  has an account before its mail is read.
- **Signing in in the browser waits for a workspace, as before**: the browser signs in by an account only once a
  workspace on the server has its person in, so the account made goes on to the app, as an invitation's does.

Built, with a browser test (`signin.spec.ts`).
