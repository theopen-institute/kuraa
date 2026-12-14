---
status: decided
area: people
changes: [0073, 0454, 0655]
---
# 0753 · Sealed to devices against a quantum computer, so carriers can keep lockboxes

[0073](0073-encrypted-spaces.md)'s step 6 made every computer of a sealed workspace a carrier of the spaces it does not
read. Building it showed a limit: a reader opens what a carrier holds only with the space's key, and that key reaches it
from a reader's device alone, as lockboxes are never given to carriers. A reader who went away before its lockbox came,
or while a new epoch was made (someone taken out), reads nothing new until another reader's device meets it, however
many carriers hold the packs.

Lockboxes are kept from carriers because they are sealed with X25519, which a quantum computer could open: copies kept
on carriers today could be opened once one exists (*harvest now, decrypt later*), and with them every pack. 0073's
*Decided* 9 put a seal against it off, as lockboxes then went only over the link, whose own exchange is X25519 too.
That no longer holds: a server that is your device already keeps its vault key sealed with X25519 to your devices, at
rest (0073, step 4b), and your settings key is sealed so to each of your computers ([0454](0454-one-place-holds-your-identity.md),
[0655](0655-the-settings-key-said-by-your-computers.md)). The owner chose (2026-12-14, *"merge 6 and do option 2"*) to
seal to devices against a quantum computer, and then let carriers keep lockboxes. What follows is this record's.

## What it is

- **A second key on each device, X-Wing.** X-Wing (`draft-connolly-cfrg-xwing-kem`) puts ML-KEM-768 (FIPS 203) and
  X25519 together, so that what is sealed to it opens only with both: safe if either holds. Each device makes an X-Wing
  key pair beside its box key, kept by its signer ([0743](0743-the-keys-in-a-signer-of-their-own.md)) as its box key is.
  Its public half is 1,216 bytes.
- **One way of sealing to it, `xwing-1`:** X-Wing's encapsulation gives a shared secret and its ciphertext (1,120
  bytes); what is sealed is then sealed with XChaCha20-Poly1305 under that secret, its context (what it is, and for
  whom) as associated data. A lockbox grows from 80 bytes to about 1.2 KB.
- **Established code, not Kuraa's own:** `@noble/post-quantum` in the host (its `ml_kem768_x25519` is X-Wing), the
  RustCrypto `x-wing` crate in the app's signer; the host's and the app's checked against each other by the signer's
  shared vectors, and each against the draft's own.
- **Named by your identity, as box keys are.** A device's word about its own key is not enough
  ([0708](0708-four-holes-in-the-identity-closed.md): whoever took a device's signing key could name a key of theirs).
  So your identity names each device's X-Wing key, in a statement of its own (a record of a new kind, `xwing`, which a
  device from before ignores, where a changed `kuraa-device-2` would be refused by it). The statement carries the
  device's own word for its key, signed by its signing key (`kuraa-xwing-key`), and your identity's signer checks that
  word before it signs (both signers, in any act): so a faulty host can have your identity name no X-Wing key a device
  did not say, and the statement asks nothing of you (0743's dialog not needed for it). The holder names its own in its
  next act, as it renews its own vouch (vouchOwn), or at once where its identity's key is in hand; your other devices
  say theirs in your settings, beside their box keys, and the holder names them in its next act, whatever the act is.
  A new device asks with its X-Wing key and its word, so it is named in the act that adds it. *The owner (2026-12-14):
  first one confirmation was chosen (Settings › You, and its own dialog); then, as it is a transition only, for code not
  yet public, nothing asked of its own: "go ahead and just do it", 0708 standing.* Until a device is named, it is
  sealed for the current way, and its lockboxes stay off carriers.
- **A backup key against a quantum computer too.** An identity's backup key (0702) is made from its recovery key; an
  X-Wing one is made from it the same way (its own label), and named in the next event that commits to a recovery key
  (a new identity, or a recovery). An identity from before has none until its recovery key is next in hand.

## Where it seals

1. **Space lockboxes** (0073): sealed `xwing-1` to every device, and every backup key, that names an X-Wing key; with
   X25519 (`x25519-sealed-box`) only to those that name none.
2. **Carriers keep lockboxes.** In a sealed workspace, carriers (servers, and computers of full history, 0073's
   *Decided* 16) keep each space's epochs and its `xwing-1` lockboxes, and pass them on to its readers, who judge them as
   from a reader. X25519 lockboxes still go only among readers' devices. So a reader back after its epoch changed takes
   its new key from any carrier.
3. **Your settings key** (0454, 0655): sealed `xwing-1` to each computer of yours that names an X-Wing key.
4. **A server device's vault key** (0073, step 4b): sealed `xwing-1` to each of your devices that names one.

What was sealed with X25519 before is not sealed again: an epoch made after opens all before it, and a settings key or
vault sealed anew is sealed the new way.

## What it does not do

- **The link stays X25519** (Noise): someone keeping a recording of it could open it with a quantum computer. What is
  kept at rest, on carriers and servers, is what this seals against.
- **Signatures stay Ed25519.** A quantum computer could forge them only once it exists, not those already made.

## Release

In 0.30, with 0073's steps 5 and 6: PROTOCOL 26 is not released yet, so the new statement and seal come in under it.

## Steps

1. **X-Wing in both signers:** a device's X-Wing key made and held; `xwing-1` sealing and opening (the epoch keys'
   lockboxes inside the signer, as now); the shared vectors. *Built:* a third kind of key, `xwing`, beside `sign` and `box`, in
   the host's signer (signerCore.ts, with `xwingSeal` there, as its AEAD is the signer's) and the app's (signer.rs);
   `open`, `lockboxSeal` and `lockboxOpen` seal or open `xwing-1` where the key is an X-Wing one (told by its length),
   so the signer's channel gains no ask. The two give the same keys, ciphertexts and secrets from the same seed and
   randomness; the vectors hold an X-Wing key, what was sealed to it and a lockbox, opened by both.
2. **Named:** each device's X-Wing key made and kept as its box key is (the app's key stores too); named by your
   identity in a statement of its own (`xwing`), read where box keys are (who.ts); a device's request carrying it; the
   holder's own and the others' named in its next act; the backup key's X-Wing half, named at inception and recovery.
   - **2a, the key made and kept.** *Built.* `xwingKeys()` (boxKey.ts), in `xwing.json` beside `box.json`: in the
     app's key store, made and held by its signer, where the store holds X-Wing keys (`platform.keyStore` 1.3, the
     desktop app), named `xwing/` and the key's first 64 hex digits, as the whole (2,432) is longer than some stores
     take a name; by the signer program in its file on a server; elsewhere as box keys were kept before 0743, its
     secret read by the host and given to the signer. That is the iPhone's for now: its store stays at 1.2, as its
     signer's C functions take keys of 64 hex digits, and there the host and signer are one process already.
   - **2b, the statement.** *Built.* `kuraa-xwing-key` (a device's word, its own key only) and
     `kuraa-xwing` (your identity's, the word inside, checked by both signers in any act: the shared vectors hold a word
     that holds and one that does not); records of kind `xwing`, read with both signatures, kept as a person's (the
     latest of each identity key), taken from anyone; who.ts's `xwings`, the latest named under a key that counts for
     the device. Each device keeps its own (`xwing-named.json`, xwingNamed.ts) and says it in each workspace (self.ts),
     named at once where its identity's key is in hand, else in the holder's next act (nameOwnXwing), or found in a
     workspace and kept. Your other devices say their X-Wing keys and their words in their `box:` entries in your
     settings (a Kuraa from before reads the box alone), and the holder names each whose box your identity states, in
     any act (whileIdentityHeld, HubPerson.nameXwings), signed in the act and said after it in every workspace there.
     A new device asks with its X-Wing key and its word (deviceRequest), named in the act that adds it, and keeps the
     statement it is answered with (keepXwingAnswered).
3. **Lockboxes:** `xwing-1` where named; carriers keep and pass on epochs and `xwing-1` lockboxes.
4. **Your settings key and a server device's vault:** `xwing-1` where named.
5. **Said:** the wiki's Keys and codes, and 0073's limit marked as lifted.

## Not decided

- **When X25519 seals go.** Kept to open what was sealed so, and for devices that name no X-Wing key; refusing them is
  for when every device has had a release that names one.
