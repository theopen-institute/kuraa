# 0321 · The host's Node-only edges, named

[0221](0221-a-host-on-phones.md)'s step 4: *only what step 0 finds Bare lacks, each behind a small interface with the
Node version as its first*. [0265](0265-the-host-under-bare-in-the-tests.md) got the host running under Bare with a
handful of fills, put in by the phone's build for Node's names where Bare's module has none, and said they were *a
first step 4, not its end*. This is the rest: what the host asks of a runtime that one has and another may not, asked
in one place each.

**Status: building.** The owner (2026-12-03), after step 6: *"Finish 6, then do 4."* Part 1, the crypto, built; part 2,
starting programs, next.

## 1 · Crypto through one interface

`packages/host/src/crypto.ts`, and nothing else of the host's, asks a runtime's crypto (a lint rule says so: no
`node:crypto` in `packages/host/src` but there). What it gives, synchronous, as its callers are:

- **`hashing(digest)` and `keyedHashing(digest, key)`:** a hash or an HMAC (SHA-1 for git's names, SHA-512 where a
  signature is made of a digest, SHA-256 everywhere else), given its input a piece at a time.
- **`randomBytes`, `randomInt`:** the runtime's secure random source; an integer from it, every one as likely.
- **`sameSecret`:** two secrets compared in a time that does not tell where they differ; of different lengths, not
  the same (where Node's throws).
- **`hkdf`:** keys derived as RFC 5869 says (pairing by words, 0171).
- **`sealWith` and `openWith`:** ChaCha20-Poly1305 (pairing) or AES-256-GCM (what is sealed for your own computers,
  0206), the sealed bytes followed by their tag; opened as null where the key, nonce or associated data differ or a
  byte was changed. What was sealed before opens as it did: the bytes are the same.

**Each made with the runtime's own native crypto:** Node's on a computer and a server; Bare's on a phone, where the
bundle maps `node:crypto` to bare-crypto (which has both ciphers, HMAC and the hashes). What Bare lacks, HKDF and a
random integer, the interface makes of what both have (HMAC, random bytes), so the phone's build no longer fills them
in for Node's names (0265's `randomInt` and `hkdfSync` fills are gone; no library the host bundles asks for them).
Signatures and identities' keys stay hypercore-crypto's (libsodium's, native on both), as before.

Not taken: noble (`@noble/hashes` and the rest), which the page uses for identities and recovery keys (0170, 0174), in
the host. It would be several times slower on a large file, and the host hashes what it writes to name it; both
runtimes have every primitive the host needs natively. Components keep their own `node:crypto`: their crypto is their
own, and the bundle's map serves them under Bare as before.

## 2 · Starting programs through one module

Next.

## What else step 4 named

*The HTTP and WebSocket server, file watching, loading components, as step 0 shows.* Step 0 (in 0221) and 0265 found
the first two working under Bare as they are: the host served its page and synced over its WebSocket in the iOS
Simulator and on a phone, and watched its files. Loading components from elsewhere (`module.register`) is not under
Bare at all, and is not on a phone in any case (App Store rule 2.5.2, 0221): said where it is asked for (0265's
`notUnderBare`), as is `util.parseArgs` (the command line alone) and `crypto.createPublicKey` (a server's updates).

## Tested

`packages/host/test/crypto.test.ts`: hashes and HMACs as Node's; HKDF as Node's `hkdfSync` for SHA-1, SHA-256 and
SHA-512, with a salt and without, at lengths that are and are not a digest's; random integers within their range, every
one drawn; secrets compared; each cipher opening only what it sealed (another key, nonce or associated data, a byte
changed, too short: null), and sealing as Node's cipher does, so what is already sealed opens. Pairing's, the words',
and shared credentials' tests, as they were.
