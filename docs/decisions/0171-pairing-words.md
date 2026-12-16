---
status: done
area: people
---
# 0171 · Pairing words: a line handed over by a short code

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0454](0454-one-place-holds-your-identity.md), [0515](0515-invite-words-at-once.md), [0748](0748-pairing-words-found-when-typed.md) and [0850](0850-joining-through-the-workspaces-server.md).
<!-- /made -->

> Adds a way to carry the lines of [0035](0035-identities-and-signing-keys.md) (`kuraa-id:`) and
> [0121](0121-server-review.md) (`kuraa-invite:`) from one computer to another. Neither line,
> nor what reads it, changes.

**Status: built, and in the app.** The owner asked
whether the lines people copy and paste could be random words instead of random characters. The
lines carry hundreds of bytes (an identity's log, an invite's signed grant), hundreds of words. They
asked for words that carry the lines over rather than replace them: *"Begin implementing the pairing
words protocol."* Recovery words (the recovery key's seed as 24 words) are left for later.

## What it is

One computer offers a line under a code such as **`maple guitar sunset`**; the other types it, and
gets the line, exactly as if it had been pasted, to read as it would be read pasted (`decodeLink`,
`importPerson`). The words give nothing by themselves: they get the line across safely, once.

- **Three words, all from BIP39's English list of 2048** (by `@scure/bip39`), shown with spaces;
  typed in any case, by spaces, hyphens or commas, each word by its first four letters if wished
  (no two words in the list share them). Read by `words.ts`, which the sign-in code shares ([0172](0172-sign-in-codes-as-words.md)).
- **The first word is a nameplate**, not a secret: where the two meet, a DHT topic made from it
  (`kuraa-pair/1`). The offering computer announces itself there; the other looks it up. A topic
  made from the secret words would give them away: anyone seeing it announced could try every pair
  against it in a second. At first the nameplate was a number (1–999); the owner asked why a number
  as well as words, and chose a word for it: one kind of thing to read out, and 2048 meeting places
  rather than 999.
- **The other two words are the secret** (22 bits),
  and never leave either computer. The two prove to each other they know them by **OPAQUE**, a
  password-authenticated key exchange (`@serenity-kit/opaque`, built on the audited Rust
  `opaque-ke`), which also gives them a key no one else has. The line goes sealed under that key
  (ChaCha20-Poly1305), and the taker says it arrived under it too, so the offer ends only when the
  line was really taken.
- **The offering computer is OPAQUE's server**: it registers the password with itself, keeping the
  record in memory and never sending it, and each computer that connects logs in. Someone without
  the words learns from a try only that their guess was wrong.
- **A try is spent when the offer answers a login** (the answer alone tells the client whether its
  words were right), and an offer answers **3** before it gives up: a guesser's chance is 3 in 4
  million per code. It stands **10 minutes** unless taken.
- **The taker tries each offer on the nameplate once** (up to four: another person's offer on the
  same first word, or a decoy), one at a time. Hyperswarm dials a device again when a connection closes;
  without this, one mistyped code cost several of the offer's tries.
- What arrives is given back **whatever its kind**: the code is spent, so an identity typed where an
  invite was expected is handed back to say so (or use), not dropped.

## Why these, and not others

- **A PAKE, not a key made from the words.** A key pair derived from the code would let anyone who
  sees the announcement try every code offline in seconds and take the key. With OPAQUE, every guess
  needs the offering computer's answer, once.
- **OPAQUE, though it is made for servers holding passwords.** The JavaScript packages for the
  balanced PAKEs that fit one-off codes better (SPAKE2, CPace) are unmaintained or barely used; a
  CPace of our own on audited curve code would be little code but our own protocol. OPAQUE through
  `@serenity-kit/opaque` is maintained, widely used and has no dependencies; playing both parts of
  registration on the offering computer is what makes it one-off. Its key stretching guards a stored
  record, which there is not, so the light setting (`memory-constrained`).
- **The DHT, not a server's mailbox.** Every computer can reach it, and a workspace need not have a
  server. A mailbox on a kuraa-server could be added as a second meeting place.

## What it cannot do, and what is left

- **Both computers online at once.** A link emailed and used days later, or used by many people,
  is still pasted.
- **Anyone watching the nameplates can spend a code's tries**, so it must be made again: a nuisance,
  not a way in (magic-wormhole has the same). Two people offering on the same first word at once may
  spend one of each other's tries; with 2048 first words and offers of minutes this is rare.
- **English words only, for now.** BIP39 has lists in ten languages; the protocol's version would say
  which. The pasted line stays the way for everyone.

## In the app

Asked next: *"put it in the app"*.

- **Shown**: an invite link just made, **Show as words** beside Copy (the invite dialog; since
  [0515](0515-invite-words-at-once.md) shown at once, beside the link, for someone joining now); your
  identity, **Show as words** beside Copy identity (Settings › You › Sign in from another device).
  The words in large type, *Waiting for the other computer…* until they are used, then *Done: the
  other computer has it*, or that the code expired or was refused, with **New code**. Leaving the
  dialog or the panel stops the code (`PairingCode.vue`).
- **Typed where the line is pasted**: Add a workspace › Join from an invite link takes the link or
  the three words (the hub's join fetches the link first, its progress saying so: `pairing`); Sign
  in here, as you on another computer, takes the identity or its words (`/api/person/import`). What
  is typed as words is read as a code, which says what is wrong if it is not one (a word misspelt).
  Words carrying the other kind of line are refused saying where to type them; the code is spent.
- **The host's API**: `POST /api/pair` (`kind`: `invite` with the link made, by whoever may make
  links; or `identity`, made by the host from the identity on the computer, never sent by the app),
  `GET /api/pair/<id>` (how it is going), `DELETE /api/pair/<id>`. Both ends use the process's one DHT
  node, with the host's or hub's bootstrap servers (`bootstrapNode`, now in `dht.ts`, so they share it).
