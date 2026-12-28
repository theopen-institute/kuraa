---
status: done
area: people
changes: [0454, 0576]
---
# 0660 · The settings key kept

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1058](1058-what-only-fraud-asked-for-taken-out.md).
<!-- /made -->

> Amends [0454](0454-one-place-holds-your-identity.md)'s settings key (made where a computer has none; made anew when
> a device of yours is lost) and [0576](0576-this-devices-keys-in-the-key-store.md)'s ring in the key store.

**Status: found in a review of the keys (2026-12-12), fixed at the owner's word ("start fixes 1 and 2"); built.**

## Where it stood

Three ways the settings key could be lost, or not replaced when it had to be.

- **A ring that could not be read was taken as none.** `settings-key.json` was read with every error taken as "no
  file" (a permission refused, the disk), and a file that was not JSON, or a key store's text that was not a ring, as
  no keys. The next seal (every five minutes, your workspaces' list) then wrote a new key over it. The keys before it,
  and what only they opened, were gone: for good where the computer is your only one, as no other has the key to seal
  back to it. Every other key file had long been read the other way (keys.ts, storedKeys.ts: a file that cannot be read
  is never replaced).
- **A computer waiting for the key made its own.** Your workspaces' list and your servers made a key wherever the
  computer had none (`ensureSealKey`), whatever your store said; only credentials looked first, and only at whether the
  store held one. A computer just signed in, or one whose key had not reached it yet, sealed its entries with a key no
  other computer of yours could open; they sealed them back with theirs, and so on every five minutes; and a workspace
  deleted there, sealed with its own key, could be listed again by a computer that could not open the deletion.
- **A new key after a lost device could be lost itself.** The request lived in memory alone, so Kuraa stopping before
  your store opened lost it; on a seat, which has no settings key, it did nothing; a failure half way (the key made, the
  store not written) was never tried again. Each left the lost device's key in use: what 0454's new key is for.

## What is decided

1. **A ring that cannot be read is said so, and left.** Only a `settings-key.json` that is not there is no ring. One
   that cannot be read, or is not a ring (not JSON; a key not of the form; the key store's text not a ring), is said so
   (`RingDamaged`), nothing is sealed meanwhile, and nothing is written over it. To take the key again from your other
   computers, move the file aside. A key store that has no item for the file (a file from another device) stays as it
   was: no key here until one is sealed to this computer.
2. **One owner of the key to seal with.** Which key anything is sealed with now is `SettingsKeys`' to say
   (`sealKeyNow`): the key your store says, where this computer has it; where your store says none yet, this
   computer's, made where it has none (the first of your computers to seal anything), and said there; otherwise none.
   With none, nothing is sealed: your workspaces' list says nothing of this computer, a change to your servers is
   refused with *your settings key has not reached this computer yet*, a credential is not shared from here. What is
   already sealed is still opened with every key the computer has. Once the key is sealed to it and taken, what waited
   is sealed then. Where your store is not open here, none.
3. **A new key asked for is kept until it is made.** In a file beside the ring (`settings-key-anew.json`) the moment it
   is asked, and in your store (`settings-key-anew`), signed by the computer that asked over the devices removed and
   the time (`kuraa-settings-key-anew`). It is made in turn with the store's other changes, by any computer of yours
   that has the store open, and a sync that fails is tried again a minute later. It is answered once the key said now
   is said after it, by a computer of yours (the key made for it is dated after it). The computer that asked keeps its
   file until it sees that, and writes the request in the store again where it is gone (taken away by whoever writes
   to the store). Where no key is said now (none yet, or taken away), none is made for a request: there is none to
   replace, and no telling whether it was answered; the key the computers say then is judged as 0655 says, and a key
   replaced is never taken again.
4. **On a seat, asked of your computers.** A seat has no key, so a device removed in a browser there writes the request
   in your store unsigned. A computer of yours makes the key for it only where each device it names is known there to
   be yours no longer (held by a server, cut, revoked): a seat can ask for nothing a removal did not.
5. **The devices removed lose their boxes too.** The new key takes out the `box:` entries of the devices it was made
   without, so no computer of yours, whatever its list of your devices says, seals to them again.
6. **Three files where there was one.** The ring (`settingsRing.ts`) and the box key (`boxKey.ts`) are out of
   `sealing.ts`, which keeps what is sealed with them, and names the others as before.

## What this leaves

- A request for a new key made while the only computer of yours with your store open is off waits until one opens it.
- 0655's: a seat can stall the key, and replay or take away a sealed credential. [0661](0661-what-a-seat-writes-said-by-your-computers.md).
