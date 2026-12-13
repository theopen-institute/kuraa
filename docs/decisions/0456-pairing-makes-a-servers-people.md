---
status: done
area: servers
changes: [0442, 0451]
---
# 0456 · Pairing with a server makes you one of its people: its owner where it has none, else an admin

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0697](0697-a-server-keeps-its-accounts-workspaces.md).
<!-- /made -->

> Asked by the owner (2026-12-07), building 0451 the same day, on seeing 0442's pairings beside it: *"Will this be
> redundant to that?"* Told that an anonymous pairing and a role now gave nearly the same power, two ideas for one
> job, they first ruled out any owner made by default: *"This is an opt-in feature. A server with no owner or admins
> is controlled from the command line like now, by whoever can access that commandline."* Then: *"If somebody
> explicitly pairs with a server … yes, make them owner."* Asked for *"the simplest and most coherent approach"*, they
> were shown one kind of pairing (`server pair` makes whoever takes the words the owner where there is none, else an
> admin; no anonymous pairings; Remove… leaves, the owner too) and said: *"yes, build it"*.

**Status: decided by the owner; built.** It changes [0442](0442-your-servers-take-your-new-workspaces.md) (its
pairings, an id and a secret, are gone) and [0451](0451-a-servers-owner-and-admins.md) (`server pair` without
`--owner` now makes a role; `--admin` is gone; the owner may leave). `PROTOCOL` is unchanged; `kuraa-server-add/1`
keeps its name, losing `unpair` and the pairing in `add`.

## What was there

Two ways for the app to hand a server workspaces, both by three pairing words typed in **Settings › You › Your
servers › Pair a server…**:

- **A pairing** (0442, `server pair`): an id and a secret, kept by the app, the server keeping the secret's hash. It
  said nothing of whose it was: the server listed pairings by id (`server paired`), and only its shell (`server
  unpair`) or Remove… on a computer holding it ended one.
- **A role** (0451, `server pair --owner|--admin`, or the owner's Add an admin…): an identity kept in the server's
  `people.json`, proved over each connection, listed by name, managed from the app by the owner.

The pairing was a weaker copy of a role: the same power, with no name and no way to manage it from the app.

## Decided

### One kind of pairing

- **`kuraa-host server pair`** shows words that make whoever types them the server's **owner where it has none,
  else an admin**. Which is decided as the claim is honoured, not as the words are shown, so two people pairing at
  once cannot both become owner. One who already has a role keeps it.
- **`server pair --owner`** makes whoever types them the owner (the owner before stays an admin), as in 0451.
- **The owner's Add an admin…** makes an admin, as in 0451.
- **`--admin` is gone**: a plain `server pair` on a server with an owner does it.

The words carry the server's line with a claim (0451), never a pairing. Every request to the server says whose it is
(the identity's key signed over that connection); `add` is for its owner and admins alone.

### Opt-in, nothing made by default

A server no one has paired with has no owner and no admins, and is run from its command line alone, by whoever can
reach it, as before 0442. Nothing makes an owner or an admin but pairing words or the shell (`server owner`,
`unadmin`).

### Leaving

**Remove…** in Settings › You takes you off the server where it is reached, **the owner too**: the server is then
left with no owner (its admins stay), and its command line changes the rest. Nothing is made in the owner's place; a
later `server pair` makes its next owner. 0451's "the owner stays: make someone else the owner first" is gone.

### Pairings made before

0442's pairings stop working: the server deletes `paired.json` as it starts, and the app reads no pairing in a line or
a stored entry. A server kept from then shows in Your servers with *not paired* beside its name: pairing it again
makes you its owner (or an admin). Nothing was in public use (no server had been paired over the public DHT).

## As built

- `packages/server/src/people.ts`: a claim's role may be `person` (the owner where there is none, else an admin),
  decided in `claim`; `remove` lets the owner go.
- `packages/server/src/paired.ts`: pairings, `paired.json`, `unpair` and the `/hub/api/server/paired` routes gone;
  `offer` always makes a claim (`person` by default, `owner`, or `admin` for the owner's words); every request is an
  identity's; anyone may take themself off.
- `packages/server/src/cli.ts`, `index.ts`: `server pair [--owner]`; `paired`, `unpair` and `--admin` gone.
- `packages/host/src/peers/serverLine.ts`, `serverAdd.ts`: a line carries a claim, never a pairing; every request
  carries `as`; `unpair` and `unpaired` gone.
- `packages/host/src/yourServers.ts`: `pair` honours the claim and keeps the role; `give` as the identity (a refusal
  for want of a role kept as no role, shown *not paired*); `remove` leaves, answering `{ left }`.
- The client: `YourServersSetting.vue` and `strings.ts` (the role beside every server, *not paired* where none; Remove…
  warns the owner the server is left with none).
- The wiki: *Servers* says it as one story.
- The proof: `packages/server/test/paired.test.ts` (the first to pair its owner, the next an admin; one with no role
  refused; its people kept across a restart, `paired.json` gone; the owner leaving, and the next to pair its owner) and
  `your-servers.test.ts` (paired in the app, its owner; removed, she leaves and it has none).
