---
status: done
area: people
---
# 0339 · What is signed, built once for the host and the browser

> Follows the second review of the core (3 December 2026, kept outside the repository): its section 5 note "the
> browser's copy of the signed-message builders … Move them into one pure module, imported by both sides, so
> 'identical on every device' is guaranteed by how it is built". Interprets
> [0174](0174-keys-a-server-holds-change-no-one.md) step 2 (an identity made in the browser).

**Status: built.** The owner: *"merge and carry forward"*.

## Why

A person who only uses a browser has their identity made and their keys vouched for in it (0174, `apps/web/src/
identity.ts`), with WebCrypto and noble rather than Node's crypto and hypercore-crypto. What it signs and hashes (an
identity event's body, the digest a recovery key is committed to by, an event's hash, an identity's ID, a vouch) had
to be the host's byte for byte, and was: as a second copy of the host's builders (peers/kel.ts, peers/records.ts),
held to them by the server's web test. A change to one copy alone would have made identities made in browsers fail to
verify everywhere, found only by that test.

## What is built

- **The texts in the kernel** (`packages/kernel/src/signed.ts`): the event types (`Inception`, `Rotation`,
  `KeyEvent`), `eventBody`, `nextDigestText`, `eventHashText`, `identityIdText` and `vouchText`. Pure strings, no
  crypto: each side hashes and signs them its own way.
- **The host's kel.ts and records.ts, and the browser's identity.ts, build on them**; kel.ts re-exports the types as
  before. Nothing signed changes: the same texts, from one place.
- The server's web test stays: it checks that the browser's hashing and signing of those texts are the host's, which
  are still two.

## Left

The other signed messages (records, policy operations, invites) are made on the host alone, and stay in its peers
code. Making signed messages unambiguous by construction (the review's finding 8: they are joined strings) is for the
next protocol break. *Done in [0361](0361-signed-texts-read-one-way.md).*
