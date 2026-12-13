---
status: done
area: servers
---
# 0583 · A browser on a server opens your workspaces itself

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0702](0702-one-holder-and-devices.md). Changed by [0673](0673-every-setting-said-by-you.md).
<!-- /made -->

Adds to [0467](0467-a-seat-asks-your-computers-for-your-workspaces.md) (a seat asks your computers for your
workspaces), using [0454](0454-one-place-holds-your-identity.md)'s settings key and [0174](0174-keys-a-server-holds-change-no-one.md)'s
present key. Interprets [0539](0539-a-browser-on-a-server-says-what-is-sealed.md): what is sealed in your settings is
still never opened by a server; a browser of yours may open it.

**Status: built.**

> Asked for by the owner (2026-12-09), on why a browser signed in to a server cannot see the workspace list: *"Would
> there be a way for the server to keep the settings store but encrypted, unlocked only by a passkey?"* Offered the
> smaller of two ways (this, before 0455's vault), the owner: *"write up the small change as a decision record and
> implement it"*.

In a browser signed in to a server (a seat, 0170), your workspaces were offered only by asking your computers (0467):
the list in your settings is sealed with your settings key, which no seat or server has. So one of your computers had to
be on, and connected, every time.

## Decided

### Your settings key sealed to your browser, as to a computer of yours

Each computer of yours says in your settings its box key (X25519), signed by its signing key, and any computer that has
the settings key seals it to every box whose signing key your identity vouched for and no server holds (0454,
`settingsKeys.ts`). A browser's present key (0174) is such a key: vouched for, held by no server. So the browser says a
box key too, and your computers seal the settings key to it **with nothing changed on them**.

- **Its box key is made from its present key** (HKDF-SHA-256 of the present key's secret half, `kuraa-browser-box`),
  kept nowhere of its own: opened as the present key is, with your passkey (and where that key is kept for the tab
  alone, a passkey without PRF, for that tab alone).
- **Said through its seat** (`POST /hub/api/you/box`): the present key's signature over the box (`kuraa-box`, as a
  computer's), checked by the seat (the key one of the seat's present keys, the signature its) and again by each
  computer before it seals.
- **Opened in the browser**: what is sealed to it is libsodium's sealed box, opened by the page as libsodium opens it
  (`@noble/curves`' X25519, `@noble/hashes`' BLAKE2b, `@noble/ciphers`' XSalsa20-Poly1305: `apps/web/src/browserBox.ts`).
  The seat gives the page what is sealed (`GET /hub/api/you/sealed`: the key sealed with now, what is sealed to its
  present keys, their box keys, your workspaces as stored, which it holds), and cannot open any of it.

### The list opened in the browser; the seat given only what it copies

On **Workspaces on your other devices…**, the page opens the settings key, then your workspaces' entries and their
holders (AES-256-GCM, each bound to its setting's name, as `sealing.ts` seals them: `packages/client/src/openedYours.ts`),
and gives the seat the names and where each is (`POST /hub/api/yours/opened`), listed as your computers' answer is
(0467). Copying one gives the seat that one's entry (`POST /hub/api/yours/<id>` with `entry`), which it copies from
your computers as before. Nothing is asked of your computers, so nothing more is confirmed with the passkey than
opening the key.

- **Where nothing is sealed to the browser yet** (no computer of yours has been on since it said its box, or the key was
  made anew since), your computers are asked, as before (0467).
- **As the host offers them**, but for what only a computer knows: not those the seat holds, nor deleted (0545), nor
  marked out; held by a computer of yours, the latest to say so first, one not heard from in a fortnight left out
  where another has been. Not which are connected now, nor which your identity removed (computers take those off the
  list themselves, `noting`).
- **Never kept**: the settings key and the entries are in the page's memory while it is open; the passkey opens the
  key again (0174: for five minutes after).

### What the seat holds, said in your settings by the browser

A seat makes no workspace (servers start seats with `create: false`), but it holds those copied to it and those joined
there by a link, and these were in no list of yours: the seat cannot seal an entry. Now the page does. Each time it
opens the key, and quietly after a workspace is added on the seat (only if the passkey has opened it in the last five
minutes; it is never asked for this), it seals an entry for each workspace the seat holds that your settings lack or
list otherwise (`GET /hub/api/you/sealed`'s `holding`), and the seat as its holder, said again after a day, and gives
them to the seat (`POST /hub/api/yours/noted`). The seat writes them in your settings only for a workspace it holds,
and only itself as the holder; a workspace marked deleted (0545) is left as it is. Your computers then offer it as any
other, held by the seat (0376, 0467).

### What it does not change

- **No server opens anything sealed** (0206, 0454, 0539): the seat holds the settings key only sealed to your
  browser's box. The page it serves could pass on what the passkey opens: a server whose operator wants your secrets
  is not kept from them by this, as it is not from what you type there.
- **Your shared credentials stay unopened** on a seat: the features that use them run in the seat, on the server, so
  using one would give it to the server. Whether a server may use them while you are signed in is not decided.
- **0455's vault** (your identity and settings key, under a password or a passkey, on a server) is not built; it would
  take this in.

## Not decided

- Whether a server may use your shared credentials while you are signed in to it, and how you would say so.
