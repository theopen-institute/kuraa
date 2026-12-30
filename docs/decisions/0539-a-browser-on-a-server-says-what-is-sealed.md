---
status: done
area: servers
---
# 0539 · A browser on a server says what is sealed, and that it is not here

> Asked by the owner (2026-12-08): *"Why is there no 'your servers' on the website?"* Told why (what your computers
> keep sealed in your settings, [0454](0454-one-place-holds-your-identity.md), is never opened on a server, whose
> page's code the server sends), and what is sealed now, they chose to keep it so for now: *"where those settings would
> be, provide as much info as is safe and provide an indication that the particular function isn't available while
> signed into a server."*

**Status: built.** It extends [0384](0384-a-seat-keeps-your-settings.md) (a seat keeps your settings, and opens nothing
sealed) as [0467](0467-a-seat-asks-your-computers-for-your-workspaces.md) did for your workspaces: said why, where it
cannot be done.

## Why sealed stays sealed

A browser signed in to a server (a seat, [0170](0170-signing-in-to-a-server-from-a-browser.md)) runs the code the
server sends it: whatever the page could open, the server could take. So the settings key stays on your computers
(0206's choice B, 0454), and with it what it seals: the credentials your computers share (0440), the workspaces you
are in with their secrets (0376), your servers with their pairings (0442). A seat opening them would give one server
the keys to every workspace of yours and to your other servers. Not changed here; see *Not decided*.

Until now a seat said nothing of them: Settings › You had no *Your servers*, and a feature's key a seat does not keep
(Header art's Unsplash key) was not listed, its picker sending you to a panel that was not there.

## Decided

What a seat may know is what its server could read in your settings anyway: which credentials are sealed there (their
names), and which servers (their keys). Never what any holds (`YouKeeper.seen`).

### Your servers

Settings › You › **Your servers**, in a browser on a server, shows:

- **the server you are on**, as its pairing words name it (`kuraa-host server pair`), tagged *this server*, with your
  role there as it counts you (*owner*, *admin*; *not paired* where your settings list it and it counts you as
  neither), from the server itself (`HubOptions.seatServer`, from its people, 0451);
- **how many others you paired** (*One more server paired with you: its name is in the Kuraa app on your computers.*),
  counted by their keys in your settings: their names, addresses and pairings are sealed;
- *Not available while signed in to a server: pairing, removing and handing servers your workspaces is done in the
  Kuraa app on one of your computers…*, and why.

`GET /hub/api/servers` on a seat answers `{ servers: null, seat: { here, others } }`; the rest of the family stays the
hub owner's (403).

### Credentials

`GET /api/credentials` on a seat (`HostOptions.seatSees`) gives each credential `seat: { here, onComputers }`:

- **one a seat does not keep** (a feature's that does not say `seat: true`; every feature's where the server runs with
  `--no-seat-credentials`) is listed too, with nothing to add: *Your computers share one.* or *None of your computers
  shares one.*, and *Not available while signed in to a server: it is kept sealed in your settings, for your computers
  alone, so this server cannot read it, and Header art here goes without it. Add or change it in the Kuraa app on one
  of your computers.* Its feature's row says *Not available while signed in to a server.* Adding one is refused, as
  before.
- **one it keeps** (a backup's token, 0382; a tablet's pairing, 0385), where *Use on all my computers* would be: *Kept
  for this server only…*, saying too where your computers share one of their own.

Features a seat does not load at all (Zotero, the cloud voices: a computer's, 0427) have no row there, as before.

### Your workspaces

Unchanged: 0467 already says why and asks your computers.

## What the server learns

Nothing new: the names of sealed credentials and the keys of your servers are in your settings' store, which it holds
(0384); your role on it is its own record.

## Not decided

- **A server you own made one of your computers**: an opt-in, per server you own, giving it the settings key, so its
  browsers open what your computers do, saying that the server can then read your shared credentials and reach your
  other servers. Offered; not wanted yet. *Settled by [0702](0702-one-holder-and-devices.md).*
- **Your other servers' names**, asked of your computers as 0467 asks for your workspaces' (confirmed with your
  passkey). Little use while nothing can be done with them in the browser. *Known limit.*

## Tests

`packages/host/test/seat-yours.test.ts`: a seat with two servers in Ada's settings names the one it is on, her role and
paired, counts one other; People and pairing refused there. `packages/host/test/broker-hooks.test.ts`: in a seat, the
credential it keeps and the one it does not, each saying whether her computers share one; in a seat keeping none, both
said not here.
