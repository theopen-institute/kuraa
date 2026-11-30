# 0164 · Signing in to a server from a browser (proposed)

**Status: proposed. Nothing here is built.** It adds to [0099](0099-servers.md) (servers, headless
"until we have a chance to set up a user login infrastructure"), [0035](0035-identities-and-signing-keys.md)
(identities vouch for signing keys, one per person per computer) and [0110](0110-the-owner-reads-everything.md)
(a server reads everything). [0066](0066-permissions-without-a-centre.md) named it as a server's role
to come: "a holder of identities for browser users".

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

## What it is

Someone in a workspace a server holds opens the server's web address, signs in with a passkey, and
works in the app as on their own computer, seeing only what they may read and changing only what they
may change. The server keeps, for them, **a seat**: a computer of theirs on the server, with its own
signing key that their identity vouches for, and its own copy of each of their workspaces.

## A seat is one of their computers

0035 foresaw it: "Several people on one server, each with their own signing key there vouched for by
their identity, fits on this without changing it."

- **Its key.** One signing key per person on the server (as a computer has one per person), kept in
  `server-data/seats/<identity>/`, apart from the server's own key. The person's identity vouches for
  it, as for any computer's. Each of their workspaces gets a device key there, as on any computer.
- **Who it is.** The person, as their laptop is: its commits are theirs, its edits in rooms theirs,
  and what it may read and change is what they may. The server's own role is unchanged: it still
  authors nothing (0099), and a seat's key is a person's, never the server's.
- **Shown** under the person's **Computers** ([0111](0111-people-first.md)), named for the server
  (*On server …, in a browser*), with **Block…** like any computer. Blocking it (a `drop` of its key)
  ends every session at once and deletes the seat's copies.

## Only what they may read: a copy each, not filtering

The server's own copy of a workspace holds everything (0110). Serving a person from it, filtering each
request, would mean teaching every route who is asking. The host assumes one person today (whoever
has the token sees everything, `http.ts`), and there are about thirty routes to teach: `/git` (the
whole repository, to a git client), `/api/raw`, search (whose index, 0154, holds every file, and whose
lines would show), history and past versions (commit messages name paths), outputs, rooms, comments,
the permissions list. One forgotten is a leak.

So each seat holds **its own copy of each of its person's workspaces**: its own repository and object
store, synced from the server's copy over the peer protocol, as any computer of theirs syncs. It then
holds exactly what their laptop would, because the boundary devices already keep decides
(`Policy.mayRead`, what a device is sent: the workspace's own branch and the spaces its person reads),
the one checked over random histories ([docs/policy.md](../policy.md)). What they change is signed by
the seat's key and judged by the write gate on the server's copy, as work from any device is.

- **Its own host process** for each copy in use, started at sign-in and stopped a while after the last
  session closes. A plain single-person host, with what any host open to the network turns off
  (0047: settings, opening folders, the online copy), and running no code (a server runs none).
- **Its own object store, never shared** with the server's copy (no git alternates): a shared store
  would answer for any object by its hash, private ones too.
- **Its own folder**, its user's alone, as all of `server-data` is (0700). Confining each seat's
  process to its own folder (Landlock on Linux, the sandbox on macOS) is a later step of its own: a
  bounded, in-host confinement, not Podman.
- **What it costs**: disk for a copy per person per workspace, and memory for each seat in use.

## The gateway

The server's web side is one process in front of the seats: it serves the sign-in page and the app,
checks each request's session, and passes it, HTTP and WebSocket, to that person's seat with the
seat's own access code, which never reaches the browser. A person sees the workspaces on this server
whose policy has them in, and no others. Anything without a session is refused but the sign-in page,
its passkey routes, and opening an invite link.

## Signing in: passkeys

Passkeys (WebAuthn), through an established library (SimpleWebAuthn): nothing to phish, nothing for
the server to leak that signs anyone in. No passwords, and no email: a password's reset is a way to
take someone's identity, and email checks were removed ([0078](0078-restrictive-wins.md)).

- **Someone with the desktop app** (their identity on a computer). The sign-in page shows a short code;
  on their computer, **Sign in on a server…** (Settings › You) asks for the server's address and the
  code, shows the server's name and key to confirm, and their identity vouches for the seat's new key.
  The browser then makes a passkey. This is 0035's "approving a new computer from one that has it,
  without copying", which it left for later.
- **Someone with only a browser.** The server keeps their identity in their seat (below). They sign in
  with the passkey made when they joined.
- **Another browser**: a passkey the platform syncs (iCloud Keychain, Google Password Manager, a
  password manager) signs in there too; otherwise the same short code, approved from a browser already
  signed in, or from their desktop app. Making a second passkey is offered after the first sign-in.
- **Sessions**: a `__Host-` cookie, HttpOnly, Secure, SameSite, with idle and longest lifetimes; the
  Origin checked on whatever changes something. **Sign out everywhere**, and the passkeys with
  **Remove…**, in Settings › You. Each sign-in is listed in the person's view (when, which browser).
- **Tries limited** by address and by person.

## People who only use a browser

- **Joining.** An invite link opened in a browser, where the workspace has a server, opens that
  server's page (the link carries the server's web address; one made for no server says to open it in
  the app). The person gives their name and makes a passkey. Their browser makes the **recovery key**
  and sends only its hash; the server makes their identity with its first key, committed to that hash
  (`kel.ts`'s inception), and their seat's signing key, vouched by it; and they join by the link's
  grant, as anyone does. The browser shows the recovery key to save (printed, or in a password manager)
  and forgets it: **the server never has it.**
- **The identity's key is on the server**, in their seat, as `person.json` is on a computer.
- **A lost passkey**, where none is synced and no other browser is signed in: the recovery key, typed
  into the sign-in page. The browser signs the rotation with it (a rotation is signed by the key it
  reveals, so the server is never given the recovery key), with a new recovery key's hash, and a new
  passkey is made. No one else can do this for them, the owner included: there is no centre. The owner
  can only invite them again, as someone new.
- **Taking their identity to a computer later**: installing the app, they approve it from a signed-in
  browser with the short code, which vouches for the computer's key. Moving the identity off the server
  altogether, so the server keeps only the seat's key, is **Keep my identity on this computer…**.
- **Leaving the server for good**: recovering with the recovery key anywhere rotates the identity's key
  away from the server's. What the server holds of them then no longer counts for anything new.

## HTTPS: either way

Passkeys and Secure cookies need HTTPS, and passkeys a fixed domain (their *relying party*). The
server's web side never starts on plain HTTP open to the network.

- **The server gets its own certificates**: `--web-domain docs.example.org --tls auto` takes them from
  Let's Encrypt (ACME, through an established library such as `acme-client`), keeps them in
  `server-data`, and renews them itself. It listens on 443 (`install --service` gives it leave to, on
  Linux), and on 80 for the challenge where needed.
- **Certificates of one's own**: `--tls-cert` and `--tls-key`, read again when they change.
- **Behind a reverse proxy** (Caddy, nginx, a hosting company's): `--web-domain … --behind-proxy`
  listens on this computer only, in plain HTTP, and takes the client's address and scheme only from a
  proxy on this computer (or the one `--trust-proxy` names). The README gives examples.

In each, the domain is the one `--web-domain` names, never taken from a request's `Host`. Changing it
loses every passkey, so the server says so, and people sign in again with the short code or their
recovery key.

The peer port (5872, 0099) is unchanged: the web side is a port of its own.

## Always on

Every workspace a server holds offers signing in to its members, with no setting. There is no open
sign-up: an account exists only for someone a workspace's policy has in, or who opens an invite link.

## What the server can do as you, said plainly

The owner accepted that a seat's key is on the server. So whoever runs the server can sign as anyone
with a seat, in every workspace on it, and, for people who only use a browser, vouch for keys in their
name too. It cannot keep their identity against them: their recovery key, which it never sees, takes
it back. This is what 0110 already says of a server (whoever runs it is trusted with everything in the
workspace); signing in limits what each *person* sees, not what the server holds.

Said where it matters: once, when a seat is made (*This server keeps a key that signs as you. Whoever
runs it could make changes in your name*), and in a seat's line under Computers.

## The policy and the protocol

A seat's key is a signing key an identity vouched for, and its devices are in as their person is
(0072): no new operation, and the server's own rules (0099) stand. Showing that a key is a seat (for
the line under Computers) may need a field in its vouch; if older devices would refuse a vouch with
one, that is a `PROTOCOL` change and a minor release.

## Order of work

1. **The web side**: HTTPS (all three ways), the gateway, the app served behind it, seats with their
   own copies, and signing in for people with the desktop app, approved by the short code.
2. **People with only a browser**: joining from a link in a browser, the identity in the seat, the
   recovery key made and used in the browser, a second passkey, signing in on another browser.
3. **Hardening**: each seat confined to its folder; tries limited; the sign-in list; browser tests that
   a member's browser cannot reach a space they do not read by any route (`/git`, `/api/raw`, search,
   history, versions, outputs, rooms, permissions), and that the seat's copy holds none of it; a
   review from outside before a public release ([0137](0137-before-a-public-release.md)).
4. **Later**: keys held in the browser, so that changes to the workspace itself (who is in, admins,
   permissions, the owner) need a key the server does not hold, while the seat's key goes on signing
   edits. The owner chose (2026-11-30) to keep the key on the server for now and leave room for this:
   it is on the list before a public release ([0137](0137-before-a-public-release.md)). And holding
   spaces sealed (0073), so the server need not read them.

## Open

- **Live editing with people on their own computers.** A seat's rooms need a link to their devices:
  through the server's own presence on the network (0099's "one presence", left for later) or each seat
  announcing itself.
- **A server taken out of a workspace**: its seats there lose the copy they sync from. Whether they
  then reach members directly, or stop, saying why.
- **How many seats at once** a small server holds, how long one waits before it stops, and whether
  copies have a limit on disk.
