---
status: done
area: servers
changes: [0206, 0442, 0655]
---
# 0661 · What a seat writes, said by your computers

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0673](0673-every-setting-said-by-you.md).
<!-- /made -->

> Amends [0655](0655-the-settings-key-said-by-your-computers.md) (a key said by no one of yours, never written over)
> and [0206](0206-credentials-and-the-version-timing.md)'s credentials and 0442's servers sealed in your settings.
> Amended by [0673](0673-every-setting-said-by-you.md): points 4 and 5, unsigned entries taken only while no time is
> known, and signed again only in the pass that first says it.

**Status: found in a review of the keys (2026-12-12); the owner's choice A ("A, and start fixes 1 and 2"); built.**

## Where it stood

A seat on a server keeps a copy of your settings' store and can write to it. It has no settings key, so it cannot seal
anything new, but 0655 left it two things.

- **Putting back or taking out what is sealed.** A credential shared among your computers (`credential:<name>`) and a
  server you are paired with (`server:<key>`) were kept as the sealed text alone, or null where taken out, and taken by
  every computer as the store had them. A seat could put back a value it saw before (a credential since changed, a
  server you left, sealed as it was and still opened), or take one out, and your computers took it. A credential taken
  out there is forgotten on each computer that took it from there.
- **Stalling the key.** A key said now by a key that is not yours was neither taken nor written over (it may be a
  computer of yours this one does not know yet). A seat could say one, signed by its own key and dated far ahead, and
  hold every computer of yours to a key none has: nothing sealed again until someone moved the entry by hand.

## What is decided

1. **What your computers seal, they sign.** Each credential and server a computer of yours writes in your store, and
   each it takes out, is signed by that computer's signing key over the setting's name, whether it is there or taken
   out and what is sealed, the key, and the date it is kept at (`kuraa-setting-sealed`). Kept as `{ sealed, by, sig }`.
2. **Taken only from your computers.** A computer takes a credential or a server from the store only where it is
   signed so by this computer or one of yours now (`mine`: vouched for, not held by a server, not cut nor revoked). A
   value put back with a later date no longer fits its signature; one put back with its own date loses to the later.
3. **What is not taken is neither there nor gone.** An entry not taken is left as each computer has it: a credential
   kept on a computer stays there, and the computer it was given to seals it again; it is never taken as taken out.
4. **Entries from before, until a time.** The first computer of yours to run this says in your store since when your
   computers sign (`settings-signed`, the time in its value, signed by it: `kuraa-settings-signed`); each computer keeps
   the earliest it has seen, in a file beside its keys (`settings-signed.json`), so the store cannot move it later. An
   unsigned entry dated before it is taken, as before; one dated from then on is a seat's, or a Kuraa's from before this,
   and is not. Where no time is known yet (this computer has not yet read your store since it updated), unsigned entries
   are taken.
5. **Signed again as they are.** As your settings are read, each computer signs again the unsigned entries from before:
   what is sealed as it is, never opened (a computer that cannot open one still keeps it so), dated after it, so that
   nothing a seat writes dated before the time wins over it.
6. **A key said by no computer of yours is written over.** Where the key said now is surely no computer's word, a
   computer says its own over it, dated after it: its signature not its key's, or its key known here to be no computer
   of yours (held by a server, cut, revoked). An unsigned one is written over where it is dated since your computers
   sign (point 4). A key signed by a key not known here either way is still waited on: it may be a computer of yours
   this one does not know yet.

## What it costs

- **Update your computers together.** A Kuraa from before this writes credentials and servers unsigned. Once one of
  your computers runs this, what the others write is not taken until they run it too, and they write over a key the
  others say unsigned from then on. Each computer's own credentials stay on it; servers added meanwhile on one from
  before are listed there only.
- A credential or server signed by a device of yours since removed is no longer taken. A credential is sealed again by
  the computer it was given to, where that is not the device removed; a server listed only so is listed again once it
  is paired again from a computer of yours. *Since protocol 34 (1000 R5) a server signed so stays, signed again by a
  computer of yours that had taken it, as 0673 (point 6) has every other setting (owner, 2026-12-22): one a stolen
  computer added before it was removed too, until you take it off your list.*

## What this leaves

- **A seat can still hide an entry.** It can write over one with a later date, so that your computers do not take it.
  No longer put back nor taken out, but a server so hidden is not listed until it is written again.
- **What a seat itself sees and writes is not signed.** Whether a credential travels (`travel:<name>`), and your
  workspaces and who holds them (`workspace:`, `holder:`), are written by browsers through a seat (0583), with no key
  of yours there. A seat could still say a credential does not travel (each computer then forgets the copy it took), or
  put back or take out a workspace's entry. Browsers do not check the signatures on what they open either.
- A computer new to you reads the time from the store alone until it has seen it: a seat that takes it out there has it
  take unsigned entries until it says its own.
- **Dated back (closed by 0673).** As built here, an unsigned entry dated before the time was taken, and signed again by
  each computer on every pass: a seat could write a new credential or server under a name not yet used, dated before
  the time, and have your computers take it and sign it as their own. Since 0673, once a time is known no unsigned entry
  is taken, whatever its date, and entries are signed again only in the pass that first says the time. So a credential
  a computer from before sealed offline before the first of yours updated, and synced after, is not taken.
