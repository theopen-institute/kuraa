---
status: done
area: servers
changes: [0376]
---
# 0442 · Your servers: paired once, they take your new workspaces with nothing typed on them

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0454](0454-one-place-holds-your-identity.md), [0456](0456-pairing-makes-a-servers-people.md), [0507](0507-add-a-server-one-dialog.md), [0645](0645-a-servers-name-follows-the-server.md), [0647](0647-your-servers-as-people-are-listed.md), [0661](0661-what-a-seat-writes-said-by-your-computers.md) and [0718](0718-a-server-added-to-several-workspaces.md).
<!-- /made -->

> Asked by the owner (2026-12-06): *"I want to be able to create new workspaces quickly. I want to be able to have it
> automatically connected to my server. I want it to be synced across all my devices and browsers. Is this realistic?
> Is there a good way to set defaults for things like servers?"* Shown a proposal (a server paired with your identity
> once, listed in your settings so each computer of yours knows it, ticked in New workspace by default, and an *Add*
> for a workspace you have; it changes 0376's "servers do not follow you"): *"Yes, write the decision record and build
> it."*

**Status: decided by the owner; built.** *Changed by [0456](0456-pairing-makes-a-servers-people.md): its anonymous
pairings are gone; pairing makes you the server's owner where it has none, else an admin (0451's roles).* It changes [0376](0376-your-workspaces-on-all-your-computers.md) (*Not
servers*) and adds to [0099](0099-servers.md) (a server comes in by an invite link for a server, which its operator
runs `server join` with) and [0171](0171-pairing-words.md) (pairing words, now carrying a server too). `PROTOCOL` is
unchanged: what a workspace's devices say to each other is the same.

## What was there

- **A workspace made on a computer of yours** syncs from the start and is listed in your settings' store, so your
  other computers offer it (0376). One click each, never copied unasked.
- **A server** came into each workspace by hand: *People › Add a server…* made an invite link for one server, which
  someone with a shell on the server then gave to `kuraa-host server join`, one workspace at a time. Servers did not
  follow you (0376): a server is not one of your computers, and reads none of your settings.
- **A browser signed in to a server** (a seat, [0170](0170-signing-in-to-a-server-from-a-browser.md)) copies each
  workspace of yours that server holds, and makes none itself. So a new workspace reached your browsers only once the
  server step was done by hand.

The server step was what kept a new workspace from being everywhere at once.

## Decided

### A server paired with you, once

On the server, its operator (you, on your own server) runs **`kuraa-host server pair`**. It shows three pairing words
(0171), for ten minutes. In the app, **Settings › You › Your servers › Pair a server…** takes them. The words carry a
line from the server to your computer, `kuraa-server:…`, holding:

- the server's name (its `--name`, else its web domain, its public address, or its computer's name), and its key;
- where to reach it: a DHT key of its own for this (below);
- a **pairing**: an id, and a secret of 32 random bytes made for it.

When the line is taken (the words' exchange ends `paired`), the server keeps the pairing (`paired.json` in its folder,
the secret's hash only), and your computer keeps the line in your settings' store. Nothing about the server's
workspaces changes: a pairing only lets whoever holds it hand the server invite links for a server.

`kuraa-host server paired` lists its pairings (when each was made, and when last used and by whom), and
**`kuraa-host server unpair <id>`** ends one. **Remove…** in Settings › You ends it too, on the server as well where
the server is reached, and off every computer of yours.

### Your servers follow you, in your settings' store

Each paired server is a setting of its own in your store, `server:<server key>`, sealed (AES-256-GCM, bound to its
setting's name) with a key made from your identity's secret key (HKDF-SHA256, `kuraa-your-servers`, `seal/1`), as
0376's entries are with theirs: each computer of yours holds that key, and no seat, server or backup does. It holds
the line's contents and one choice of yours, **New workspaces** (on when paired). Removed: null, so the later of
adding and removing wins on every computer, as every setting does (0205).

So every computer of yours knows your servers, a phone as much as a desktop (no special cases), and a computer that
signs in later gets them with the rest of your settings.

### Added by a word from any computer of yours

To add a server to a workspace, a computer of yours makes an invite link for a server there (the owner's, for one,
for a week: as *Add a server…* makes it, so only the workspace's owner can), and hands it to the server itself, with
the pairing's id and secret:

- **Reached over the DHT, by a key of its own.** The server listens on the DHT (the one its devices use, with its
  bootstrap) under a key pair made from its signing key (HKDF-SHA256 of its secret key, `kuraa-server-add/1`,
  `listen/1`, as the seed): the same at each start, with nothing kept. Your computer connects to it by that key (HyperDHT's `connect`,
  Noise): only the server can answer as it, and no one else reads what is said.
- **One message each way** (`kuraa-server-add/1`, JSON on a Protomux channel): `add` with the pairing and the link,
  answered `joining` (the server has begun to join, as `server join` would) or `refused` with why (no such pairing,
  a wrong secret, a link that is not one for a server: what the join refuses within four seconds is said; what fails
  later, in its log); `unpair`, answered `unpaired`. A server answers one request a connection, ten a minute from one
  address, and each connection lasts at most twenty seconds.
- **It joins as it always has**: by the link, as itself (0099). The workspace's devices check the link as for any
  server: the owner's, for one, not used. A pairing cannot let a server into anything its owner did not invite it to;
  a pairing in someone else's hands could only make the server join workspaces they own.

The server's command port (4322) stays on its own computer. Nothing needs a shell on the server after the pairing.

### Where it shows

- **New workspace**: under the name, a checkbox for each server of yours, *Add “Studio server”*, ticked where its
  **New workspaces** is on. Made, the workspace syncs (0376) and each ticked server is handed a link. Where one is not
  reached, or refuses, the workspace is made all the same, and the dialog says so (the server's name and why) with
  **Open the workspace**; People has *Add “…”* to try again. A link a server never got is taken back.
- **Workspace settings › People › Servers**: beside *Add a server…*, an **Add “Studio server”** for each server of
  yours not yet in, for the owner. Handed, it says *Studio server is joining*, and the server then shows in the list
  as any server does, once its join reaches the workspace.
- **Settings › You › Your servers**: each server by name, with its **New workspaces** box and **Remove…**; and
  **Pair a server…**. Shown where your settings are kept here, as *Your workspaces* is. In the You section that is
  there, not a section of its own.

So: make a workspace on any computer of yours, and your server holds it within moments; your browsers signed in to it
see it there, and your other computers offer it.

## What it changes for safety

- **A server reads everything in each workspace it is in** (0110). With New workspaces on, each workspace you make is
  read there unless you untick it. That is why it is a ticked box in the dialog, not a silent default, and why the
  switch is per server.
- **The pairing's secret** is as good as a shell on the server for one thing only: having it join a workspace by an
  owner's link for a server. It is kept sealed in your store (your computers alone read it) and hashed on the server.
  A lost computer is blocked as before (0068); its pairings are then ended with **Remove…**, or `server unpair` on
  the server, if wanted. Pairing again makes a new one.
- **Your identity's line is worth one step more**: whoever takes it gets your settings' store (0205), and so your
  servers' pairings, as they already get your workspaces (0376).
- **A server's operator** stays in charge: no pairing is made without `server pair` run there, each can be ended
  there, and a server with none behaves as before.

## As built

- `packages/host/src/peers/serverAdd.ts`: the line (`serverLine`, `readServerLine`), the DHT key pair
  (`addKeyPair`), the server's side (`listenForAdds`) and a computer's (`askServer`).
- `peers/pairing.ts`: the kind `server` (`kuraa-server:`).
- `you.ts`: `readServers`, `changeServers` (`server:<key>`); `youStore.ts`: `servers()`, `changeServers()`, committed as
  *Change which servers your computers know of*; `yourServers.ts`: the key (`serversKey`), sealed and opened, and
  `YourServers`, the hub's side (pair, list, set, remove, add to a workspace).
- `hub.ts`: `GET /hub/api/servers`, `POST /hub/api/servers/pair`, `PATCH`/`DELETE /hub/api/servers/<key>`,
  `POST /hub/api/servers/<key>/add/<workspace>`; `create` takes the servers to add.
- `packages/server/src/paired.ts`: the pairings (`paired.json`), the words offered, the listener; its routes under
  `/hub/api/server/pair` and `/hub/api/server/paired`; `cli.ts`: `server pair`, `server paired`, `server unpair`.
- The client: `YourServersSetting.vue` (Settings › You), `AddWorkspaceDialog.vue` (the boxes), `DevicesSection.vue`
  (Add “…”); `HubApi`'s `yourServers`, `pairYourServer`, `setYourServer`, `removeYourServer`, `giveToYourServer`.
- The proof: `packages/server/test/paired.test.ts` (paired by words; a link handed over the DHT joined; a wrong
  secret, a pairing ended, a link not one, a link for a member refused; kept across a restart, by its hash) and
  `your-servers.test.ts` (two computers of Ada's: paired on one, known on the other; a workspace made there with the
  server ticked held by it; one handed from People; removed, unpaired on the server).
- Where it was wrong (fixed 2026-12-07): a hand-off that failed took back every link made since it began, an admin's
  made in People meanwhile too; now only its own (`your-servers.test.ts`). And a server whose listener did not start
  (no DHT) still offered pairing words, so every hand-off then said it was not reached; now `server pair` tries to
  listen again and, failing, answers that it is not listening (`paired-listening.test.ts`).

## Not decided

- **Servers on networks that block UDP.** A computer reaches a server here by the DHT alone, as pairing words do. A
  computer on such a network cannot hand a server a link this way; it can still make one by *Add a server…*. Reaching
  the server's public address over TCP for this too can come if it is missed.
- **A browser making a workspace.** A seat still makes none (0170). With a server of yours paired, a seat could ask its
  server to found one for it; for later.
- **Workspaces you are in but do not own** are not offered to your servers: only the owner invites a server. *Decided against: only the owner invites a server.*
- **Your identity's key replaced** (its recovery key, `kel.ts`): the entries sealed under the old one no longer open,
  and nothing holds them open to seal again (as 0376's are, from what each computer holds). Each server is paired
  again; its old pairing ended there with `server unpair`. *Settled by
  [0454](0454-one-place-holds-your-identity.md): your servers are sealed with your settings key, not one made
  from your identity's, and a rotation or a recovery seals them again with the new one (yourServers.ts, `reseal`); each
  server takes your identity's longer log (0473), so none is paired again.*
- **The People list's offer is the owner's alone**, as *Add a server…* is; a server of yours shown there is one not in
  the workspace's list of servers. One taken out before is offered again: handing it the workspace invites it back. *Decided against: the owner's alone, as Add a server… is.*
