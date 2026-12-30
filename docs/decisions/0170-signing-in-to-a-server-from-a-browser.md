---
status: in progress
area: servers
---
# 0170 · Signing in to a server from a browser

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0226](0226-what-the-audit-found-next.md), [0382](0382-a-seat-keeps-its-persons-backup.md), [0611](0611-server-held-identities.md), [0702](0702-one-holder-and-devices.md), [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md), [0781](0781-a-server-devices-own-keys.md), [0795](0795-each-server-device-in-a-process-of-its-own.md), [0948](0948-sign-in-by-situation.md) and [0977](0977-this-computer-not-dialled-at-another-devices-word.md).
<!-- /made -->

*Since [0173](0173-each-person-their-own-storage-in-a-browser.md) and [0174](0174-keys-a-server-holds-change-no-one.md):* what the app keeps in a browser is each person's, and a shared computer keeps none; a seat's key changes nothing about the workspace, and someone who only uses a browser has their identity there, not on the server (made, sealed by their passkey and recovered there), signing changes to the workspace there.

**Status: built (the first parts).** It adds to [0099](0099-servers.md) (servers, headless
"until we have a chance to set up a user login infrastructure"), [0035](0035-identities-and-signing-keys.md)
(identities vouch for signing keys, one per person per computer) and [0110](0110-the-owner-reads-everything.md)
(a server reads everything). [0066](0066-permissions-without-a-centre.md) named it as a server's role
to come: "a holder of identities for browser users". `PROTOCOL` is unchanged: a seat is a person's
computer, as devices already know them.

The owner's question:

> "What would it take to allow safe and secure login to a kuraa server by an individual user. The
> idea is that this would be one of their devices, but there needs to be a way for them to
> authenticate their identity. Then, the server would need to share only appropriate files with
> them."

Asked four things, the owner chose:

- **People who only ever use a browser sign in too**: "Yes, this is important."
- **HTTPS both ways**, the server getting its own certificates or behind a reverse proxy, as whoever
  runs it wishes.
- **Always on**: every workspace a server holds offers signing in to its members; nothing to turn on.
- **A signed-in person's signing key lives on the server**: yes.

And then, shown that keys held in the browser could keep the server from changing who is in a
workspace in someone's name: "Let's stick with the server keeping the key for now, but leave the door
open for adding browser-based keys at some point in the future" (on the list before a public release,
[0137](0137-before-a-public-release.md)), and "Move ahead with the rest of the implementation."

## What it is

Someone in a workspace a server holds opens the server's web address, signs in with a passkey, and
works in the app as on their own computer, seeing only what they may read and changing only what they
may change. The server keeps, for them, **a seat**: a computer of theirs on the server, with its own
signing key that their identity vouches for, and its own copy of each of their workspaces.

## A seat is one of their computers

0035 foresaw it: "Several people on one server, each with their own signing key there vouched for by
their identity, fits on this without changing it."

- **Its key.** One signing key per person on the server (as a computer has one per person), in
  `server-data/seats/<seat>/signing.json`, apart from the server's own key. The person's identity
  vouches for it, as for any computer's. Each of their workspaces gets a device key there
  (`devices/`), as on any computer.
- **How it is theirs.** Approved from their own computer, the seat keeps their identity's word for its
  key (`vouch.json`: person.ts `Vouched`, `vouchFor`, `readVouched`), never the identity itself: a
  node given it (`PeerOptions.vouched`) knows whom it is for (`PeerNode.me()`), says the vouch in each
  workspace (`Identity.vouchFrom`), and can neither vouch for keys nor revoke them. This is 0035's
  "approving a new computer from one that has it, without copying", which it left for later; the
  desktop app's own use of it, for another computer, is for later. For someone who only uses a
  browser, the seat keeps their identity (`person.json`, `revoked.json` beside it).
- **Who it is.** The person, as their laptop is: its commits are theirs, its edits in rooms theirs,
  and what it may read and change is what they may. The server's own role is unchanged: it still
  authors nothing (0099), and a seat's key is a person's, never the server's.
- **Shown** under the person's **Computers** ([0111](0111-people-first.md)) by its device's name,
  *On &lt;server&gt;* (as device names are shown: `on-field-server`), with **Block…** like any
  computer. Blocking it (a `drop` of its key) removes the seat whole within the minute (the server
  looks each minute: `Seats.sweepNow`, `Hub.keyDropped`), its copies, passkeys and sessions with it.

## Only what they may read: a copy each, not filtering

The server's own copy of a workspace holds everything (0110). Serving a person from it, filtering each
request, would mean teaching every route who is asking. The host assumes one person (whoever has the
token sees everything, `http.ts`), and there are about thirty routes to teach: `/git` (the whole
repository, to a git client), `/api/raw`, search (whose index, 0154, holds every file, and whose lines
would show), history and past versions (commit messages name paths), outputs, rooms, comments, the
permissions list. One forgotten is a leak.

So each seat holds **its own copy of each of its person's workspaces**: its own repository and object
store, synced from the server's copy over the peer protocol, as any computer of theirs syncs. It then
holds exactly what their laptop would, because the boundary devices already keep decides
(`Policy.mayRead`, what a device is sent: the workspace's own branch and the spaces its person reads),
the one checked over random histories ([Policy in full](../wiki/Policy-in-full.md)). What they change is signed by
the seat's key and judged by the write gate on the server's copy, as work from any device is.

- **The first copy** comes from the server's own device of the workspace, on the same computer, with no
  invite link (`copyFromDevice`; `Hub.source`, `Hub.copyFrom`): the seat's copy is given the
  workspace's id, secret, genesis and records (each signed in itself, every member's to hold), dials
  the server's device over TCP on this computer, shows its person's vouch in its hello, and is sent
  what that person reads. A member's hello taken here is not yet this one's taken there, so the copy
  asks again for a while (the other is weighing the vouch). Its first copy is taken as it comes: the
  device it copies from is the server it is on, which could serve the seat anything in any case.
- **A workspace joined from a link** in the seat (someone who only uses a browser, or a link for a
  workspace the server holds) is joined as any computer joins (`Hub.join`), as the seat's person, never
  as the server's computer's.
- **A hub of its own, in the server's process**, started when its person signs in and stopped fifteen
  minutes after their last request with no room open (`Seats`, `seats.ts`). Its person's workspaces on
  the server are copied in as it starts, and looked for again every five minutes; copies under way are
  listed as opening (the app asks again until they are here). A seat's hub has no owner's features
  (`HubOptions.owner: false`: settings, opening folders, the identity, the online copy) and makes no
  workspace (`create: false`), runs no code (a server runs none), and is no computer's own: its own
  person and key, never `KURAA_PERSON`'s, and a computer of its own to the others in the process
  (`computer: seat:<id>`), finding no one on a local network.
- **Its own object store, never shared** with the server's copy (no git alternates): a shared store
  would answer for any object by its hash, private ones too.
- **Its own folder**, its user's alone, as all of `server-data` is (0700). Running each seat in a
  process of its own, confined to its folder (Landlock on Linux, the sandbox on macOS), is a later step:
  a bounded, in-host confinement, not Podman.
- **What it costs**: disk for a copy per person per workspace, and memory for each seat in use.

## The gateway

The server's web side (`web.ts`) is in front of the seats: it serves the sign-in page and the app,
checks each request's session, and passes it, HTTP and WebSocket, to that person's seat with the
seat's own access code, which never reaches the browser. The app's page is given who is signed in, as
a tag the server adds to it (`<meta name="kuraa-signed-in">`: no script of the server's own), so the
web shell knows it (`Shell.signedIn`): Settings › You says *Signed in to … as …*, with **Your
sign-in…** and **Sign out**, and no host address or access code to change. The page sends a stand-in
access code, which the gateway replaces.

- **Rooms**: the app's live rooms authenticate with the access code inside their own messages, which
  the gateway cannot rewrite; it puts the seat's code in the upgrade request's `Authorization` header,
  which no page can set, and a host takes a room whose upgrade carried its code there
  (`SessionHooks.authenticate`'s `authorization`).
- Anything without a session is refused (401; a page, sent to `/auth/`), but the sign-in page, the
  client's own files it uses (nothing private), and the sign-in API.
- **From this server's page alone**: whatever changes something must come with this server's origin
  (`Origin`), or is refused (403); the rooms' WebSocket too.
- Every answer says not to be framed, sends no referrer, and, over HTTPS, HTTPS only from then on
  (HSTS). The sign-in page has a policy of its own: only its own script, talking to this server alone.

## Signing in: passkeys

Passkeys (WebAuthn), through an established library (SimpleWebAuthn, on the server and in the page):
nothing to phish, nothing for the server to leak that signs anyone in. No passwords, and no email: a
password's reset is a way to take someone's identity, and email checks were removed
([0078](0078-restrictive-wins.md)). Passkeys are found by the browser itself (no name to type).

- **Someone with the desktop app** (their identity on a computer). The sign-in page shows a short code
  (four words, `maple guitar sunset ocean`, for ten minutes: [0172](0172-sign-in-codes-as-words.md)); in the app, **Settings › You › Sign in on
  a server** (`SignInOnServer.vue`) takes the server's address and the code, asks the server which key
  to vouch for (`/api/person/server/ask`, its host asking the server's `/auth/api/approve/<code>`),
  shows the server's name, domain and key, says what approving means, and, approved, its identity
  vouches for the seat's key (`/api/person/server/approve`). Only someone a workspace on the server has
  in. The browser then makes a passkey, and is in.
- **Someone with only a browser.** The server keeps their identity in their seat (below). They sign in
  with the passkey made when they joined.
- **Another browser**: a passkey the platform syncs (iCloud Keychain, Google Password Manager, a
  password manager) signs in there too; otherwise **I use the Kuraa app** there, its code approved from
  the app, or from a browser signed in (**Your sign-in… › Approve a browser**).
- **Sessions**: the cookie `__Host-kuraa` (HttpOnly, Secure, SameSite=Lax, this host alone), its token
  kept hashed in the seat (`sessions.json`), for fourteen days unused and sixty at most, kept across
  the server's restarts. **Your sign-in…** (`/auth/account`) lists the passkeys (what made each, when
  last used), adds and removes them (never the last), approves another browser, signs out, and signs
  out everywhere else.
- **Tries limited**: sixty requests to the sign-in API a minute from one address (the proxy's word for
  it taken only from the proxy).

## People who only use a browser

- **Joining.** On the server's sign-in page, **I have an invite link**: the link, for a workspace the
  server holds, and their name. They make a passkey; their browser makes the **recovery key**
  (`apps/web/src/recoveryKey.ts`, noble's Ed25519) and sends only its public half; the server makes
  their identity committed to it (person.ts `createPersonFor`) and their seat's key, vouched by it, and
  their seat joins by the link, as any computer does. The browser shows the recovery key, once, as the
  line the app shows on a computer (`kuraa-recovery:…`), to copy or download, and opens the app only
  once they say they have saved it: **the server never has it.**
- **The identity's key is on the server**, in their seat, as `person.json` is on a computer.
- **A lost passkey**, where none is synced and no other browser is signed in: **Use your recovery key**.
  The recovery key, given, becomes the identity's key, which the server keeps, as it kept the one
  before; the next recovery key is made in the browser, and only its public half is sent
  (`recoverPersonFor`). Every passkey and session of the seat is dropped (whoever had the lost one is
  signed out), a new passkey is made, and the new recovery key shown, once. (The proposal had the
  browser sign the rotation, so the server never saw the key used; but that key becomes the identity's,
  which the server keeps for someone who only uses a browser in any case. The next one is what must
  never reach it.) No one else can do this for them, the owner included: there is no centre. The owner
  can only invite them again, as someone new.
- **Leaving the server for good**: recovering with the recovery key on a computer rotates the
  identity's key away from the server's. What the server holds of them then no longer counts for
  anything new.

## HTTPS: either way

Passkeys and Secure cookies need HTTPS, and passkeys a fixed domain (their *relying party*). The web
side is on wherever `--web-domain` is given, and never on plain HTTP open to the network.

- **The server gets its own certificates**, with neither of the next: from Let's Encrypt (ACME,
  `acme-client`; `tls.ts`), kept in `server-data/tls/`, renewed a month before they end (looked at each
  day). Let's Encrypt asks on port 80 (`--http-port`), where the server answers it and sends anything
  else to HTTPS. `--acme-email`, and `--acme-staging` to try it out. It listens on 443 (`--web-port`).
  Ports below 1024 need leave on Linux (`sysctl net.ipv4.ip_unprivileged_port_start=80`, or a proxy);
  the server says so where it is refused.
- **Certificates of one's own**: `--tls-cert` and `--tls-key`, looked at again each minute and taken
  when they change, without a restart.
- **Behind a reverse proxy** (Caddy, nginx, a hosting company's): `--behind-proxy` listens on this
  computer only (port 4323), in plain HTTP, and takes the client's address only from a proxy on this
  computer (or those `--trust-proxy` names). Its pages are at `https://<domain>`, or `--web-origin`.

In each, the domain is the one `--web-domain` names, never taken from a request's `Host`. Changing it
loses every passkey; people sign in again with the short code, or their recovery key. `--name` is what
the server is called to people (default: the domain). The web client it serves is the one it came with
(`--static`). The peer port (5872, 0099) is unchanged: the web side is a port of its own.

## Always on

Every workspace a server holds offers signing in to its members, with no setting. There is no open
sign-up: a seat is made only for someone a workspace's policy has in, or who opens an invite link for
a workspace the server holds.

## What the server can do as you, said plainly

The owner accepted that a seat's key is on the server. So whoever runs the server can sign as anyone
with a seat, in every workspace on it, and, for people who only use a browser, vouch for keys in their
name too. It cannot keep their identity against them: their recovery key, which it never sees, takes
it back. This is what 0110 already says of a server (whoever runs it is trusted with everything in the
workspace); signing in limits what each *person* sees, not what the server holds. Said where someone
approves a server from the app (*Approve only a server you trust. It keeps a key that signs as you
there…*), and in Settings › You when signed in.

## Order of work

1. **Done**: the web side (HTTPS all three ways), the gateway, the app behind it, seats with their own
   copies, signing in for people with the desktop app approved by the short code, from a browser signed
   in, or with a passkey; people with only a browser (joining from a link, the identity in the seat,
   the recovery key made in the browser, recovering with it); sessions; blocking a seat; tries limited.
2. **Hardening**: each seat in a process of its own, confined to its folder; browser tests that a
   member's browser cannot reach a space they do not read by any route (`/git`, `/api/raw`, search,
   history, versions, outputs, rooms, permissions), beyond the seat's copy holding none of it (tested:
   `seat-copy.test.ts`); a review from outside before a public release ([0137](0137-before-a-public-release.md)).
3. **Later**: keys held in the browser, so that changes to the workspace itself (who is in, admins,
   permissions, the owner) need a key the server does not hold, while the seat's key goes on signing
   edits: on the list before a public release ([0137](0137-before-a-public-release.md)). Someone who
   only uses a browser taking their identity to a computer (approved from a browser signed in), and
   **Keep my identity on this computer…**, so the server keeps only the seat's key. Holding spaces
   sealed (0073), so the server need not read them.

## Tested

`seat-copy.test.ts`: a seat joined by a link, and one copied from the server with its key vouched for
from its person's computer, each holding what its person reads and nothing of a space they do not;
the latter's change reaching the others as its person's. `web.test.ts`, with passkeys from a software
authenticator (`softAuthenticator.ts`): pairing approved from the app's host, signing in, the app's
page and API through the gateway, no owner's features, requests from elsewhere refused, another
browser, signing out everywhere else, a blocked seat removed; joining from a link, recovering, the old
passkey and recovery key refused. `recoveryKey.test.ts`: a key made in the browser taken by the host.
`signin.spec.ts`, in Chromium with its virtual authenticator: the sign-in pages, joining, the recovery
key, editing live through the gateway, signing out and in, and the app's Settings approving a browser.

## Open

- **Live editing with people on their own computers.** A seat finds members' devices as any device
  does (the DHT, as its server is told to); a room between a seat and a laptop is not yet tested.
- **A server taken out of a workspace**: its seats there lose the copy they sync from. Whether they
  then reach members directly, or stop, saying why.
  *Settled by [0702](0702-one-holder-and-devices.md): a server device is its person's own device and syncs by
  itself.*
- **How many seats at once** a small server holds, and whether copies have a limit on disk.
