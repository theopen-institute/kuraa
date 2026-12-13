---
status: done
area: servers
---
# 0451 · A server's owner and admins: identities that configure it from the app

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0456](0456-pairing-makes-a-servers-people.md), [0528](0528-server-people-shown-at-once.md) and [0697](0697-a-server-keeps-its-accounts-workspaces.md).
<!-- /made -->

> Asked by the owner (2026-12-07): *"I would like to associate identities with owners and admins for servers. The
> management concept should be similar to owners and admins of workspaces. This does not change behavior of servers at
> all, but it allows users to do some basic server management work. Specifically, it should be possible to add new
> workspaces to a server without logging in. Only the owner can change who is an admin."* Shown a proposal, they chose:
> admins made by words, as an invite is; owners and admins add workspaces, nothing more; and *"I don't want anything to
> happen to the old add server commandline workflow … it should still be possible to do everything from the
> commandline. If the server doesn't have an owner or admins, that's fine. It works just the way it does now. All this
> adds is some remote configuration."*

**Status: decided by the owner; built.** *Changed by [0456](0456-pairing-makes-a-servers-people.md): a plain `server
pair` makes the owner where there is none, else an admin; `--admin` and 0442's pairings are gone; the owner may
leave.* It adds to [0442](0442-your-servers-take-your-new-workspaces.md) (your
servers, paired by words) and borrows [0070](0070-an-owner.md)'s roles (an owner above the admins). `server join`,
`server pair` and 0442's pairings are unchanged; a server with no owner and no admins behaves exactly as before.
`PROTOCOL` is unchanged, and so is `kuraa-server-add/1`'s name: its messages gain an identity, and new kinds.

## What was there

A server took workspaces two ways: `server join <link>` in its shell (0099), or a link handed over the DHT by a
computer holding a **pairing** (0442), a secret made by `server pair`. A pairing says nothing of whose it is: the
server lists pairings by id, and only its shell ends one. So no one but the shell could say who may hand it
workspaces, or change that.

## Decided

### An owner and admins, by identity

A server keeps, in `people.json` in its folder, **an owner** (at most one) and **admins**, each an identity: its id,
its name, and its log (the key events, as last seen). As in a workspace (0070):

- **The owner and every admin may hand the server workspaces** from any computer of theirs, with nothing typed on it
  and no sign-in: as a pairing lets one (0442), the link still the workspace owner's link for a server, which the
  server joins by as `server join` would. A role lets the server into nothing its workspaces' owners did not invite it
  to.
- **Only the owner makes and removes admins**, and hands the owner's role to an admin (the former owner stays an
  admin). An admin may leave.
- **Nothing else.** What the server does in its workspaces, its updates, its seats, its web side: all as before, and
  on the command line alone.

None of it is needed: with no owner and no admins, the server is the server of 0442.

### Made by words

The roles come in as pairings do, by three words (0171) typed in **Settings › You › Your servers › Pair a server…**:

- **`kuraa-host server pair --owner`** offers words that make whoever types them the owner (an owner before stays an
  admin). **`--admin`**, an admin. The shell is above everyone: it may make anyone either, at any time.
- **The owner, in the app**: *Add an admin…* asks the server for words making an admin, shown to pass on. They last
  ten minutes and allow three tries, as all pairing words do.

The words carry the server's line, as `server pair`'s do (its name, key, and where it listens), with **a claim**
instead of a pairing: a random token, kept on the server by its hash, used once, good for an hour once its words are
taken. The app that takes them asks the server to honour the claim, as its identity (below), keeps the server in your
settings' store (0442: sealed, so every computer of yours knows it) and says which role it now has.

### Said by the identity, over the connection

A computer talks to the server as it does for a pairing (0442: HyperDHT's `connect` to the server's own key, Noise),
and a request carries, beside or in place of a pairing, **`as`**: the identity's name, its log, and its key's
signature over the connection's handshake hash (`kuraa-server-add/1\0as\0`, the hash, the name). The server:

- resolves the log, with the log it kept for that identity (the later wins: a key replaced by recovery, 0433, is not
  taken back by an older log, so a lost computer that never heard of the recovery is refused);
- checks the signature against the identity's key now: the request is that identity's, on this connection alone (a
  signature taken from one connection says nothing on another);
- answers as the role that identity has here.

So no secret for a role is kept anywhere: removing an admin ends what they can do at once, from every computer of
theirs.

### Requests

To 0442's `add` (with a pairing, or now with `as` alone) and `unpair`:

- **`claim`** (a claim's token, `as`): answered `claimed` with the role.
- **`people`** (`as`, the owner or an admin): the owner and admins, by id and name, and the asker's role.
- **`admin-words`** (`as`, the owner): words making an admin, answered `words` with them and when they end.
- **`remove-admin`** (an id, `as`): the owner's, for anyone but themself; or an admin's own, to leave.
- **`owner`** (an id, `as`, the owner): that admin made the owner.

Refused with why where the role does not allow it, as 0442's refusals are.

### On the command line

Everything stays possible there: `server pair --owner` and `--admin`; **`server people`** (the owner and admins);
**`server owner <id>`** (an admin made the owner, the owner before an admin); **`server unadmin <id>`** (anyone taken
off, the owner too, leaving a server with admins and no owner, which only the shell then changes).

### In the app

**Settings › You › Your servers** says your role beside each server's name (*owner*, *admin*; nothing where you only
paired it). **People…** asks the server who its owner and admins are; the owner has **Add an admin…** (the words to
pass on), and **Make owner…** and **Remove…** on each admin. An admin sees the list. **Remove…** on a server of yours
also leaves the admin's role; the owner stays the owner (make someone else the owner first, or `server unadmin` on the
server).

## What it changes for safety

- **An identity is now as good as a pairing**: whoever holds an owner's or admin's identity (every computer of
  theirs, 0376) can have the server join a workspace by its owner's link for a server. As with a pairing, nothing
  joins that its workspace's owner did not invite.
- **Words making the owner** are worth guarding as `server pair`'s are: whoever types them first gets the role. The
  shell, which shows them, can always take it back.
- **The owner's word over admins** is the server's own record; nothing in its workspaces changes with it.

## As built

- `packages/host/src/peers/serverAdd.ts`: `as` signed over the handshake hash (`identityProof`, `checkIdentity`), the
  new kinds, `askServer`'s `as`; `serverLine.ts`: a line with a claim (`claim`) or a pairing.
- `packages/server/src/people.ts`: `people.json`, claims, the roles' rules; `paired.ts` answers with it, offers words
  with a claim (`offer(role)`), and its routes: `POST /hub/api/server/pair` with `role`, `GET /hub/api/server/people`,
  `POST /hub/api/server/people/<id>/owner`, `DELETE /hub/api/server/people/<id>`; `cli.ts`: `pair --owner|--admin`,
  `people`, `owner`, `unadmin`.
- `yourServers.ts`: a line with a claim honoured as it is paired; `as` sent with every request; `people`,
  `adminWords`, `removeAdmin`, `makeOwner`; `hub.ts`: `GET /hub/api/servers/<key>/people`,
  `POST /hub/api/servers/<key>/admin-words`, `POST /hub/api/servers/<key>/owner/<id>`,
  `DELETE /hub/api/servers/<key>/people/<id>`.
- The client: `YourServersSetting.vue` (role, People…, Add an admin…, Make owner…, Remove…); `HubApi`'s
  `yourServerPeople`, `yourServerAdminWords`, `yourServerOwner`, `yourServerRemoveAdmin`.
- The proof: `packages/server/test/paired.test.ts` (the owner by words, its claim used once; an admin by the owner's
  words; an admin hands over a workspace with no pairing; an admin refused the owner's acts; the role handed on; the
  shell making the owner and taking an admin off; taken off, refused), `your-servers.test.ts` (the same through the
  app's routes: the owner's words typed in Pair a server…, Add an admin…'s words on another person's computer, their
  new workspace held, Make owner…, Remove… leaving the admins), and `packages/host/test/server-identity.test.ts` (a
  signature over another connection, another name or another key refused; an older log than the one kept refused).
  0442's own tests pass unchanged.

## Not decided

- **More for admins**: listing the server's workspaces, its status, having it leave one. For later, if missed.
  *Built by [0638](0638-a-servers-settings-from-the-app.md)*: its owner and admins see its status and workspaces, and
  its owner has it leave one and changes its settings. *Done in [0638](0638-a-servers-settings-from-the-app.md).*
- **A seat's identity** (a browser signed in to the server) has no role of its own: a seat makes no workspaces (0170). *Decided against: a seat makes no workspaces (0170).*
