---
status: done
area: servers
changes: [0174]
---
# 0384 · A seat keeps your settings

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0673](0673-every-setting-said-by-you.md) and [1089](1089-only-what-is-checked-is-deleted.md).
<!-- /made -->

> Answers [0205](0205-your-settings-kept-in-step.md)'s part 3 (*Seats*), which waited on a question for the owner; uses
> [0206](0206-credentials-and-the-version-timing.md)'s rule that a seat is given your store but never its sealing key.
> Changes [0174](0174-keys-a-server-holds-change-no-one.md) for one operation: a seat's genesis. `PROTOCOL` and the
> contracts are unchanged.

**Status: built.** The owner asked whether personal settings could reach a browser on a server, after
[0379](0379-folds-follow-you.md) made folds one of them. Shown the question 0205 left (for someone who only uses a
browser there is no store to copy, and the seat's key, held by the server, changes nothing about a workspace), the owner
chose: *"Yes, let the browser create it."*

## What changed

A seat on a server now keeps its person's settings: their name, colour, formatting as they type, the features they
hid, each feature's settings for them (folds among them, 0379). Every browser they sign in from sees the same ones,
and, where they also have the Kuraa app, the same as on their computers.

### Approved from your computer: taken from it

- **The approval carries your store.** Settings › You › Sign in on a server sends the server, with its vouch for the
  seat's key, your settings' store as your computer knows it (`forSeat`): its id, secret, genesis and records, and the
  computer to take it from, by its key. **Never** the key what you share among your computers is sealed with (0206),
  nor the computer's address on its own loopback (on the server that would be another program's). Kept beside the
  seat (`seats/<id>/you-source.json`) until it is approved again.
- **The seat takes it from your computer** as your other computers do (`YouKeeper.join`, `copyFromDevice`), by its key
  over the network, and keeps it in step from then on (`seats/<id>/you/`). Your computer off, it tries again each minute
  while the seat runs.
- **It never founds one of its own.** You have a store already; a second would never merge with it. A seat approved
  before this, or from a computer that keeps no store, keeps none: its pages keep your settings in the browser, as
  before, until you approve it again from one that does.

### Only a browser: founded by your browser's key

- **Founded as your page first asks**, not as the seat starts: the page asks for your settings as it opens, and the
  seat founds the store then, its genesis signed by **your browser's present key** (0174, step 3), once you confirm with
  your passkey: *"Keep your settings on this server, the same in every browser you sign in from."* Never by the key the
  server holds.
- **Not confirmed** (cancelled, or not in time): nothing is kept, no store without its policy is left behind, and the
  seat does not ask again while it runs (it stops 15 minutes after its last page closes, 0170); the page keeps your
  settings, as before.
- **Why the browser's key.** 0174 has a key the server holds change nothing about a workspace; a genesis was not among
  the changes it named, so the seat's own key could have founded it. The owner chose the browser's: a store founded
  without the person there would be the server's word that it is theirs. So `Identity.makePolicy` signs a genesis with
  the present key wherever the device's key is held by a server and it has one; seats found no other workspace
  (`create: false`).

### What a seat does not do with it

- **Opens nothing sealed** (0206): no shared credentials are taken in or sealed on a seat (`YouKeeper.sealed`,
  `changeSealed`, and the hosts' `youCredentials`, all none there). A seat's backup tokens stay its own (0382).
- **Hands it on to no one**: a seat gives no source for another computer to copy.
- **Lists no workspaces** (0376): your computers say which workspaces they hold; a seat holds copies of the server's.
- **Renames no identity** (0292): a seat keeps no identity of yours to rename.

### The page

A page signed in on a server (`Shell.signedIn`) asks its seat for your settings, as a page of the desktop app asks its
own hub; the seat answers `/hub/api/you` to the person whose seat it is, whose pages alone reach it through the
server's sign-in.

## What it costs

The server holds your settings' store, as it holds everything on it (0110): it can read your name, colour and the rest,
and the sealed entries it cannot open. A seat from before 0174 (`held`, the server keeping the identity) keeps none.

## Left open

- **Someone who only used a browser installing the app**: their identity comes to the app from the browser; carrying the
  store with it (as the `kuraa-id:` line does between computers) is not done here. *Dropped: no identity is kept only in a browser since 0702.*
- **Seats on two servers**, for someone who only uses a browser, found two stores. *Dropped: since 0702 a seat is a device of yours, in your one settings workspace.*
