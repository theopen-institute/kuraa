---
status: done
area: process
---
# 0575 · `pnpm dev` reads the Keychain

Adds to [0391](0391-the-platform-for-the-host.md), step 4 (the system's key store, the desktop app's alone), for
development.

**Status: built.**

> Asked for by the owner (2026-12-09): a Zotero key added in the desktop app was not there in `pnpm dev`, with the
> same person.

The desktop app moves a person's credentials into the system's key store (the Keychain on a Mac) and leaves in their
file only that it did (`"inKeyStore": true`). `pnpm dev`'s host had no key store, so it read such a credential as
missing: the Zotero key, a reMarkable pairing, any component's login, all gone under `pnpm dev` though `~/.kuraa` was the
same.

On a Mac, `pnpm dev` now gives its host the Keychain: `scripts/dev-keychain.ts`, loaded into the host before it starts
(`tsx watch --import`), hands the host's credentials (`useKeyStore`) a key store over the same items the app uses
(service `Kuraa`, each by its name), through the same Rust library the app uses (`keyring`), by its Node binding
(`@napi-rs/keyring`, a development dependency: nothing shipped carries it). What `pnpm dev` keeps goes into the
Keychain too, so the app and `pnpm dev` read one copy.

- **macOS asks once.** The Keychain lets the app that made an item read it without asking; Node is another program, so
  the first read asks *node wants to use your confidential information stored in "Kuraa"*: **Always Allow**. It asks
  again only for another Node (an update).
- **A Mac only.** Windows keeps the app's items on the machine alone (`Local`, [0454](0454-one-place-holds-your-identity.md)),
  which the binding does not; Linux and Windows keep files alone under `pnpm dev`, as before.
- **Never the tests'.** Off where `KURAA_PERSON` names an identity of its own (as the tests do: their credentials must
  never reach the person's Keychain), on CI, and with `KURAA_KEYCHAIN=off`.
- **Credentials only.** The identity's own key is as 0454 says for a host with no app: `pnpm dev` reads it from its
  file, and where the app has moved it into the key store, an act needing it asks for the identity line.
