---
status: withdrawn
area: people
---
# 0431 · Your identity kept on a server, under a password

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0455](0455-your-identity-in-a-server-vault.md).
<!-- /made -->

*Taken into [0455](0455-your-identity-in-a-server-vault.md): the vault as the one place that holds the identity ([0454](0454-one-place-holds-your-identity.md)), not a copy of it beside the devices.*

A way back into Kuraa with nothing but a server's address and a password, beside the ways there are: another device
of yours ([0171](0171-pairing-words.md), [0386](0386-welcome-signs-you-in-from-another-device.md)) and the recovery key
([0035](0035-identities-and-signing-keys.md)). Fills the gap [0402](0402-signing-out-of-a-device.md)'s option C names
(signing back in needs another device online or the recovery key). Stands beside [0174](0174-keys-a-server-holds-change-no-one.md)'s
passkey vault, which it does not replace. Uses OPAQUE as [0430](0430-pairing-words-opaque-in-the-render-page.md) runs it.

**Status: withdrawn: taken into 0455's vault, which went with every password ([0643](0643-passkeys-not-passwords.md)).** The owner (2026-12-06), shown what OPAQUE adds beyond pairing words (the server keeps a record,
never the password; an export key the server never sees), asked for a draft. Four questions are the owner's (*To
decide*, at the end).

## The gap

Your identity is keys. They reach a new device from one that has them (pairing words, or a pasted line), or from the
recovery key. Someone who has lost or wiped their only device, or signed out of it with *Delete my keys* (0402), and
did not keep the recovery key line where they can find it, has no way back: their identity is gone, and with it their
place in every workspace. A browser-only person has their passkey (0174), but a passkey reaches only browsers, and
only on a domain: the app's own window needs Associated Domains (0402), untried, and a security key without PRF
cannot keep keys at all.

A password is what people expect to have for this, and can carry in their head.

## What OPAQUE gives that a password usually does not

- **The server never sees the password**, not even inside HTTPS: it keeps a record made from it. A stolen disk or
  backup holds no password to try on other sites, and nothing worked out in advance for every server helps: each
  record has to be guessed at alone, at the cost of its key stretching.
- **An export key**: logging in gives the client a secret made from the password, which the server never sees. Your
  identity, sealed with it, can sit on the server unreadable by it.
- **A server that is not the one you meant learns nothing** from a login: it cannot test the password against
  anything.

## How it would work

**Keeping it there.** Settings › You › **Keep my identity on a server…**: choose one of your workspaces' servers with a
web address (0170), and a password. The device registers with the server by OPAQUE (the server's `serverSetup` its
own, kept with its keys), gets the export key, makes an AES-GCM key from it (HKDF-SHA-256, as 0174 makes one from a
passkey's secret), and seals the identity line with it: the same line pairing words carry and *Sign in from another
device* reads (`exportPerson`), so your settings' seal and your name come with it. The server keeps three things for
the account: the OPAQUE record, the sealed line, and the identity's ID (public already). Nothing it holds opens
without the password.

**Signing in with it.** The first-run welcome, and *Who is using Kuraa?* after a sign-out, gain a third way beside the
words and the recovery key: **Sign in with a server**. Type the server's address, the account's name (*To decide*),
and the password. The device logs in by OPAQUE, gets the sealed line and the export key, opens the line, and goes on
exactly as if it had been pasted: `importPerson`, a new signing key for this device, your settings and workspaces
offered (0387). The line is never on the server in the clear, and the server is not told whether the password was
right until the client's finish proves it.

**Guesses.** Each wrong login is the server's to count, per account and per address, as signing in is limited now
(0170): a few, then waits that double. An account that does not exist is answered as one that does (OPAQUE's
`startLogin` with no record), so the server says nothing of who keeps an identity there. Only someone with the
server's files can guess offline, one account at a time, each guess costing the key stretching (Argon2id; *To
decide*: `memory-constrained`, about a second a guess on a laptop, or stronger and slower).

**Changing, removing.** Changing the password registers again from a device that has the identity, replacing the
record and the sealing. **Remove it from this server** deletes both. Keeping it on several servers is one account on
each, each its own registration. When the identity is rotated (recovery, 0174), its sealed copies are of the old
key: they are deleted, and the person asked to keep it again.

**Where OPAQUE runs.** Servers run Node, which runs the library. The app on computers runs it in the host; an
iPhone's host hands the steps to its render page (0430), whose WebKit runs the stretching too. In a browser (a seat's
welcome) the page runs it.

## What it does not protect against

- **A weak password, once the server's files are taken.** A passkey's secret cannot be guessed; a password can, given
  the record. The dialog asks for a long one, and offers one made of words (`randomWords`, six words: 66 bits, as easy
  to type as pairing words). *To decide*: refuse short ones, or only warn.
- **A server taken over, in a browser.** The page's code comes from the server, so a server under someone else's
  control can serve a page that captures the password as it is typed. The app's own window does not take its code
  from the server: there the guarantee holds. This is the same limit 0174's passkey vault has, and is said where the
  browser offers it.
- **Forgetting it.** A forgotten password loses nothing: the recovery key and your other devices still work, and from
  one you register a new password. Signing out with *Delete my keys* counts a kept identity as a way back (0402's
  warning where there is none).

## Against the passkey vault (0174)

The passkey vault stays the way a browser-only person keeps their keys, and is the stronger one. The password vault is
for where a passkey does not reach (the app's own window, any device, a security key without PRF) and for a person who
would rather remember than carry. A browser seat could use it in place of a passkey to open its present key (*Not
yet*): it would make changes to the workspace confirmable with a password, which is weaker than a passkey, so it is
left for the owner to want.

Credentials stay settings (they come with your settings' store, opened by the seal key the line carries); the vault
holds the identity line alone.

## Order of work

1. The server's side: the OPAQUE setup kept with its keys; `/auth/api/identity/register` (start, finish) for a signed-in
   device of the person's (the request signed by the identity, so no one else keeps a line under it), `/auth/api/identity/login`
   (start, finish; the sealed line given with the login response, opened only with the export key); limits; accounts
   that do not exist answered alike; removal.
2. The app: Settings › You › Keep my identity on a server…, change, remove; the password's strength, words offered.
3. Signing in with it: the welcome's third way, and *Who is using Kuraa?*; 0402's sign-out counting it.
4. Rotation: sealed copies of an old key removed, and the person asked again.

## To decide

1. **The account's name**: the email in your settings (people know it; it is not secret), a name chosen for the
   server, or the identity's short ID tag (0292: unique, but nothing anyone remembers).
2. **Short passwords**: refused under a length (say 12), or warned of and allowed.
3. **The stretching**: `memory-constrained` (Argon2id, 64 MiB, about a second per login on a laptop, more on a phone)
   or stronger (2 GiB, many seconds; a phone may not have the memory).
4. **Which servers offer it**: every server with a web address, or one whose operator turns it on (a server option),
   since it keeps something for people who may not be in any of its workspaces by then.
