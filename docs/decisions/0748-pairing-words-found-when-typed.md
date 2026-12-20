---
status: done
area: people
changes: [0171, 0454]
---
# 0748 · Pairing words found when typed, and where your identity is said once

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0836](0836-pairing-failures-say-what-was-seen.md), [0837](0837-pairing-words-sooner-and-seen-coming.md) and [0867](0867-pairing-words-of-your-own-go-through-your-relays.md).
<!-- /made -->

**Status: built.** The owner (2026-12-14) found adding a family member's iPhone to her Mac by words failing: the Mac
showed four words at *Welcome › Sign in from another device*, the iPhone typed them at *Settings › You › Add a device…*,
and was told "No computer is offering this code". On the Mac, *Settings › You* tagged the Mac "keeps your identity"
while its card said "Your identity is kept on another device of yours", above a *Sign in again* form.

## What failed

- **The taker looked once.** [0171](0171-pairing-words.md)'s taker joins the nameplate's topic, and Hyperswarm looks the
  topic up as it joins and then only every ten minutes; the taker gives up after one. An offer announced a moment after
  that one look was never found. `pairing.test` shows it: an offer announced six seconds after the taker began looking
  fails with exactly the owner's words without this record, and is found with it.
- **The offering computer showed its words before they could be found.** `POST /api/pair` answered with the words at
  once, before the offer was announced (OPAQUE's record made, the DHT joined, the announce done). On a computer new to
  the network (no DHT nodes kept yet, as at the welcome) the announce took some six seconds here, and longer on a slow
  network.
- **Every failure said "no one offers it".** An offer reached whose exchange did not finish (an OPAQUE step failing in
  an iPhone's render page, [0430](0430-pairing-words-opaque-in-the-render-page.md); a minute passing) waited out the
  search and then said no computer offered the code, as did an offer found but never reached (a router between the two).
- **The You page read two sources.** The tag came from your settings' word of which device keeps your identity
  (`identityHolder`, written by the holder as it opens *Settings › You*), the card from whether this device has the key.
  A device that kept the identity and has not its key now (moved away, and not yet told where to; or the key gone from
  its key store, [0702](0702-one-holder-and-devices.md) M7) was tagged as keeping it, and the card said another did.

## What changes

1. **The taker looks again every three seconds** until it has the line, or its minute is up. A look still going is
   waited for, not doubled. *Built.*
2. **The words are shown once the offer can be found.** `POST /api/pair` answers once the offer is announced, the page
   saying *Making a code…* meanwhile (as a server's `server pair` and the notes app already did); an announce that fails
   is tried again twice, then said ("could not reach the network"), as is one taking more than a minute. *Built.*
3. **What failed is said as it was**: wrong words; *the other computer was reached, but pairing with it did not finish*,
   with why (the step's own error, or that it did not answer in time), said within seconds; *found, but could not be
   reached: a router or firewall between the two may be in the way*; and only where no offer was found, *no computer is
   offering this code*. `PairError` has the reason `failed` for the middle two. *Built.*
4. **This device is never named as keeping your identity unless it has the key.** Where your settings name it and it
   has not, the keeper is not known: no device is tagged, and the card says this device kept your identity but no longer
   has its key, that adding or removing a device is done on the one keeping it, and, if none does, how to recover it.
   *Add a device…* shows its form only where the identity's key is here; elsewhere it says where (the host already
   refused before the words were spent). *Built.*
5. **A key store's answer is a secret or none, nothing else.** The platform's `keyStore.get` and `unlock` read only
   `null` as "none": any other answer is thrown, never taken as none, since none makes the host forget the identity's
   key store item (M7). The Mac's (keyring's login Keychain) and the iPhone's say none only for `errSecItemNotFound`; an
   item the app may not read (re-signed, the access refused) is an error, which forgets nothing. *Built.*

## Not decided

- Whether a device that no longer has the identity's key should rewrite `identityHolder` itself (to none) where your
  settings still name it, so that your other devices stop naming it too. A removed device cannot write your settings,
  and the holder writes it as it opens *Settings › You*; left as it is. *Answered in the item itself: left as it is.*

## Later

- A relay for pairing words, where two computers cannot reach each other directly (a phone on mobile data and a strict
  router): the error now says so, and the same network works. *Done in [0850](0850-joining-through-the-workspaces-server.md)
  for a workspace's words (its server's relay) and [0867](0867-pairing-words-of-your-own-go-through-your-relays.md) for
  your own devices' and your servers' (your workspaces' servers' relays); with no server anywhere, still direct only.*
