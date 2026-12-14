---
status: done
area: people
changes: [0206, 0454]
---
# 0655 · The settings key said by your computers, not by the store

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0661](0661-what-a-seat-writes-said-by-your-computers.md) and [0755](0755-sealed-to-devices-against-a-quantum-computer.md).
<!-- /made -->

> Amends [0454](0454-one-place-holds-your-identity.md)'s settings key (which key is sealed with now, and the key sealed
> to each computer's box) and holds [0206](0206-credentials-and-the-version-timing.md) to what it says: what is sealed
> in your settings is never readable by a seat or a server.

**Status: found in a review of the keys (2026-12-12), fixed at the owner's word ("start on 1 and 2"); built.**

## Where it stood

Your settings' store says which settings key is sealed with now (`settings-key`: its id, and the signing key that said
so), each computer's box key (`box:<signing key>`, signed by that key), and the settings key sealed to each box
(`settings-key-for:<signing key>`). A computer took whatever the store said: where `settings-key` named a key it did
not have, it opened what was sealed to its box and, finding the id matched, sealed everything with it from then on.
Nothing checked who wrote those two entries. Sealing to a box needs no secret (libsodium's sealed box is anyone's to
make), and the store merges each entry by its date, the later winning, whoever wrote it.

A seat writes to your store (it says your browsers' boxes, and the workspaces it holds). So a server, changed to do
so, could write a key of its own as the one now, dated years ahead so it always won, and seal it to each of your
computers' boxes (they are in the store). Each computer took it, and sealed your credentials, your workspaces' secrets
and your servers again with it, in a store the server holds a copy of: everything 0206 seals, readable by it.

## What is decided

1. **The key sealed with now is signed** by the computer that says so, over its id, that computer's signing key and the
   date it is given in the store (`kuraa-settings-key-now`). A computer takes it only where that computer is itself or
   one of yours now (`mine`: vouched for by your identity, not revoked nor cut, held by no server). Signing the date
   means an old word cannot be dated again to win.
2. **What is sealed to a computer is signed** by the computer that sealed it, over to whom, the box it was sealed to,
   the key's id and what was sealed (`kuraa-sealed-for`). A computer opens it only where the sealer is itself or one of
   yours, and the box is the one it says now. So a key reaches a computer only from a computer of yours. Each computer
   seals again any entry not so signed, or sealed to a box that is no longer the computer's: a computer whose box was
   made anew (its file damaged, its key-store item gone) is no longer left waiting for ever.
3. **A key said by no computer of yours is neither taken nor written over.** It may be a computer of yours this one
   does not know of yet (its vouch not yet here); writing over it could put back a key a lost device had. The computer
   keeps its own and waits, saying so in its log.
4. **A key a computer replaced is never taken again.** Where the store names one (a computer of yours that is behind
   said its own, the store's word having been taken away), the computer says its own, later; the one behind takes that.
   So no one brings back a key a device removed as lost had.
5. **Unsigned, from before.** A `settings-key` without a signature is signed again by the computer whose key it names,
   and otherwise waited on, never taken on its own. A `settings-key-for` without one is never opened, and is sealed
   again, signed, by the next computer of yours that has the key. A computer whose key is still with a Kuraa from
   before waits until that one is updated; Kuraa has no public use yet, and nothing older is to be kept for it.
6. **No date is limited.** The merge stays the same on every device: a date judged against one device's clock would
   merge two ways. An entry dated ahead wins the merge as before, and is then judged by who signed it (1, 2): a write
   by anyone else is passed over where it is read.

## What this leaves

- **A seat can still stop the key from moving.** It can write a key of its own as the one now, dated far ahead: no
  computer takes it (1), and none writes over it (3), so a computer that has no key yet waits until the seat stops. A
  seat can as well take away entries (each computer writes its own again, later). Its server can always refuse to pass
  your store on; this does not let it read anything.
- **Credentials and other sealed settings are not signed.** A seat can write an older value of a credential, sealed
  by your computers before, again (the name is bound to what is sealed, the version is not), or take one away. It
  cannot read one or make one. Signing each sealed setting by its computer is a step of its own.
- Both since decided in [0661](0661-what-a-seat-writes-said-by-your-computers.md): sealed settings signed, and a key
  said by no computer of yours written over.
- **A browser on a seat** opens the key sealed to its box as the page the seat serves it says: a server that changes its
  page has the browser already ([0583](0583-a-browser-opens-your-workspaces-itself.md)). Not changed here.
- **Who writes to your store** is still anyone who holds it. Checking each commit's signer against your computers, and
  refusing a seat's but for the entries a seat writes, would close the rest; left for a decision of its own.
