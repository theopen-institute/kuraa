---
status: decided
area: people
changes: [0073, 0576, 0578, 0709]
---
# 0743 · The keys in a signer of their own

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0767](0767-your-devices-each-a-view.md), [0802](0802-sealed-to-a-device-for-what-it-is.md) and [0971](0971-the-keys-boundary-closed.md).
<!-- /made -->

[0073](0073-encrypted-spaces.md)'s *Decided* 8 (the identity review's item 5.2, put off by the owner to 0073's
release): *a small signer, apart from the host, holds a device's and an identity's keys (the space keys too) and signs
or opens only what it is asked for, so that a fault in the host, a component or a runner cannot copy a key. How it is
asked, and what it shows before signing, is for its step.* This record is that step's: where the signer runs, what it
holds, how it is asked, what it shows. Decided by the owner, 2026-12-14, on the recommendations (*Decided*, below).

## Where it stands

Every secret key is used in the host's own process today, and most are held in its memory for as long as it runs:

- **The desktop app** is two processes already: the app (Rust), which keeps the system's key store, and the host
  (Node), its child, which asks the app for what it needs over a pipe (`platform.keyStore`, [0391](0391-the-platform-for-the-host.md)). The host reads this
  device's signing key, its box key and its settings keys from the store ([0576](0576-this-devices-keys-in-the-key-store.md))
  and keeps them; the identity's key it reads only for an act the person starts, after the system asks that it is them
  ([0578](0578-you-confirm-it-is-you-before-your-identity-signs.md)), and holds for that act. The words of that dialog
  are the host's.
- **A server, the command line and development** keep keys in files the host reads. A server device's keys are sealed
  by its person's passkeys ([0709](0709-a-servers-keys-open-only-while-you-are-there.md)) and, opened, held in the
  server's process while the person is there.
- **The iPhone** runs its host on Bare inside the app's own process: iOS starts no child processes.

What each key does in the host:

| Key | Signs or opens |
|---|---|
| The identity's | Vouches and revocations, key events (rotations, moves), sign-in approvals, key names |
| This device's signing key | Every commit; records, statements and policy operations; pack logs' bindings; asks to servers |
| Each workspace's device key | The network link's handshake (Noise): who this device is to the devices it meets |
| This device's box key | What is sealed to the device: the settings key, space keys' lockboxes, a server device's vault |
| The settings keys | Your settings, sealed |
| A space's epoch keys | Each pack log block, sealed and opened (0073, step 3a) |
| The recovery and backup keys | A recovery, and spaces opened after one, where the person brings them |

A fault in any code the host runs (its own, a component's, a library's) can copy any of the keys it holds, and a copied
key works for good: a device's signing key until the device is removed, an epoch key on every carrier until the space's
next epoch.

## What a signer changes, and what it does not

Kept apart, a key cannot be copied by a fault in the host. The host can still ask the signer to use it while the fault
lasts: a broken host can sign as the device while it runs, as now, but not after it is mended, and not in a way the
signer refuses. So what it is asked, and what it shows before signing, are what bound the harm.

## What is proposed

1. **Where the signer runs.**
   - **The desktop app:** in the app's own process, which already keeps the key store. Keys are read from the store
     there and never given to the host: `keyStore.get` no longer answers for a key, only for credentials.
   - **A server and the command line:** a process of its own, started by the host, which runs the signer alone (no
     components, no network, no files but its keys), asked over a pipe. Its keys files are read by it, not the host. A
     server device's vault is opened there, and its keys held there while its person is there (0709, 0710).
   - **The iPhone:** in the app's native code, in the same process as the Bare host, as iOS allows no other. The
     boundary is then the script engine's: a fault in a component's or the host's script cannot read the key; a fault in
     native code could. Said so where the boundary is described.
   - **Development and tests** (a host with no app): a signer inside the host, with the same asks, said to be one.
2. **What it holds:** the identity's key, this device's signing key, its box key, the space keys (each epoch's, as its
   lockbox opens), the recovery and backup keys where they are on the device, and on a server each server device's
   keys once its vault opens. **Not, for now:**
   - **The workspaces' device keys:** the link's handshake (Noise, in Hyperswarm's secret stream) needs the secret in
     the process that makes the connection, at once, with no wait for an answer. A copied device key lets someone appear
     on the network as the device, but sign nothing as it: every record and commit is the signing key's.
   - **The settings keys and credentials** (tokens): the host must have what they open to use it (*Later*).
3. **How it is asked: by what is signed, never by bytes alone.** The host asks for one of a few things, and the signer
   reads each before it signs or opens:
   - **a commit** (its object, which the signer reads as a commit, then signs as git's signature is made);
   - **a record** of a kind the device signs (a statement, a policy operation, a pack log's binding, an ask to a server);
     one of the identity's kinds is refused here;
   - **an identity act** (a vouch, a revocation, a key event, a sign-in's approval, a key's name), shown first (4);
   - **an opening** of what was sealed to the device, by its kind: a lockbox's epoch key is kept by the signer, not
     given back; a settings key is given back, as the host must use it (2);
   - **a block** of a pack log, sealed or opened by a space's epoch key, and **a lockbox** sealed for readers' box keys;
   - on a server, **a server device opened** by its vault key, **held** while work runs and **let go** as it stops.

   No ask gives back a secret key, and no ask signs bytes the signer cannot read as one of these.
4. **What it shows before signing.**
   - **The device's asks: nothing.** They come many a minute. Each is refused if it is not one of the kinds above,
     counted, and kept in a log of the last few hundred, shown in Settings › You under this device (*What this device
     signed*).
   - **The identity's acts:** the system's dialog asking that it is you (0578), in words **the signer makes from the
     act itself**, not the host's: the device's name and the first characters of its key for a vouch, the server's
     address for an approval, the new key's for a move. Where the host's words and the act differ, the act is said.
     **Changes 0578:** its dialog's words came from the host.
   - **A server device's opening** shows nothing on the server: the passkey's approval in the browser, or a device of
     the person's asking (0073, 4b), is its consent.

## Steps

1. **The asks in the host.** Every use of a secret key behind one interface (`Signer`), its first implementation the
   host's own, as now; a lint rule that no secret key is read outside it. Nothing changes in what Kuraa does.
   *Built*, its reading of keys finished by step 2: every signature the host and the server make, and every sealed box they open, goes through
   `signer.ts`, which reads each message first (the kinds of signed text an identity's key and a device's sign, a
   device's key vouching for no key but its own) and refuses any other; lint refuses a signing or an opening anywhere
   else. Still to come in it:
   - **1b, the asks by key, answered at once.** The signer holds every key it is given and is asked by the key's
     public half, never handed the secret again; its asks are a few named operations on bytes and strings, so that a
     signer in another process answers the same ones. They are answered synchronously, as Hypercore seals a block
     (its `encrypt` returns nothing to wait on): another process is asked over a pipe the host blocks on, each answer
     a few microseconds away (1 MiB for a block). The space's epoch keys go in with them: made, sealed back, sealed for
     a lockbox and opened from one inside the signer, which gives back only the epoch's name; each pack block is
     sealed and opened there. *Built:* the signer is a `SignerBackend`, the one inside the host `signerCore.ts`; the
     space code holds an epoch only by its name (`EpochKey`), and lint refuses the space ciphers anywhere else too.
   - **1c, the keys read by the signer.** What reads a key today (the key store, a key's file, a new key made, a
     server device's vault, the keys derived from the identity's for your servers and workspaces) asks the signer to
     read, make or derive it, and gets back its public half; a lint rule refuses a secret key read anywhere else.
     *First part built:* this device's signing and box keys are handed to the signer as they are read and kept by the
     host as their public halves alone (`HeldKey`), a server device's let go of as it stops; a key to sign with is typed
     as one, its secret only where the host still has it, and the keys the host keeps on purpose (each workspace's link
     key) are typed apart (`SecretPair`). *Second part built:* the identity's key, read from the key store for an act you
     start, is handed to the signer for that act alone and let go of as the last act holding it ends; what signs as
     the identity in it names the key by its public half. Still to come: its recovery and backup keys and the keys
     derived from them, and the reading itself moved into the signer, so that the app's reads the store (step 2).
2. **The desktop app's signer**, in Rust: Ed25519, the box (X25519 sealed boxes), XChaCha20-Poly1305 and HKDF as
   libsodium makes them, checked against the host's by shared test vectors. The host stops reading keys from the store.
   *Built:* the signer is a crate of its own, `apps/signer`, which the app links and step 3 builds as a program; it and
   the host's own are checked against `fixtures/signer/vectors.json` (made with libsodium by
   `packages/host/scripts/signer-vectors.ts`), and both read what each role signs from `signerRoles.json`. The app
   starts the host with its channel: two pipes at fds 3 and 4 on a Mac and Linux, which the host opens again
   close-on-exec and closes, so nothing it starts in turn (a code engine running your code) has them; a named pipe of
   one instance and a token on Windows. The host asks over it and blocks for each answer (`signerPipe.ts`). The app's
   key store reads this device's signing and box keys into the signer, or makes them there (`keyStore.hold`, `make`:
   `platform.keyStore` 1.2), and your identity's key for an act you start, once you confirm it is you (`unlockHold`);
   its `get` gives none of them. Still in the host: a key kept in its file from before the store, read once as it is
   moved over; the identity's key as it is made, and the recovery key, shown as words to save (step 5); the keys made
   from the identity's before 0454, read only where its secret is in a file. An app whose code alone was updated from
   before this gives its host no channel, and the host's own signer answers, as before.
3. **The servers' and the command line's signer**, a process of its own, the app's Rust built as a program (*Decided*, 1).
   *Built:* `kuraa-signer serve`, built for each platform by the release (its `signer` job: Linux's static, on musl) and
   carried in the server's archive beside its native parts (`native/<platform>-<arch>/`, `scripts/build-server.mjs`);
   the server and the command line start it as they start (`signerProgram.ts`), over two FIFOs in a folder of their
   own, taken away once both ends are open, on a Mac and Linux, and a named pipe and a token on Windows. Where there is
   no key store, it reads the keys kept in files itself and makes them there, written as the host writes them (a file
   of the account's alone, flushed before it is named), so the host reads only their public halves (`holdFile`,
   `makeFile`). Still in the host: a server device's keys sealed in its vault (0709), opened there as its person signs
   in; your identity's key, which a server keeps only until it stops, given to the signer as it is used; and where the
   program is not carried (`pnpm dev`, the tests), the host's own signer.
4. **The iPhone's**, in the app's native code. *Built:* the desktop app's signer, linked into the iPhone's app
   (`apps/tauri/src-tauri/src/signer_ios.rs`), answering the host, which runs in a Bare worklet, a thread of the app's,
   over two pipes the app makes as it starts it (`KURAA_SIGNER_FDS`), as a computer's host asks the desktop app's; the
   host keeps the two as it is given them (nothing it could start would have them), and the app closes them once it is
   gone. The Swift reads this device's keys and your identity's for an act from the Keychain into it, or has it make
   them and keeps them there (`keyStore` 1.2, by the C functions the crate exports), and its `get` gives none of them.
   Untried on a phone when built.
5. **The identity's words** made by the signer, and the log of what the device signed in Settings › You.
   *Built, the log:* each signer (the app's, the program, the host's own) counts every signature asked of it by role,
   kind and key since it started, and keeps the last 300, refused or not, and why (`signed.rs`, `Signings` in
   `signerCore.ts`; the ask `signed`). Settings › You › What this device signed… shows it, of this device's key and your
   identity's alone, in words by what each kind is, with what was refused lately (`GET /api/person/signed`). An app from
   before keeps none, and the page says so. *Built, the words* (the owner, 2026-12-14: the act declared, and held to):
   an act you start is declared with the ask for your identity's key (`keyStore.unlockHold`'s `act`: `add` a device,
   `move` the identity, `remove` a device, each with its name and key; `server`, a request to one of your servers;
   `server-device`, a server made one of your devices; `own`, where an act declares nothing more). The app's signer
   words the dialog from it (`add “Bo’s iPhone” (cdcdcdcd…) to your devices`), never from the host's words, and the key
   read for it signs only what it signs: a statement, vouch or key's name for the key added, or for one of this
   device's own signing keys (any act may renew this device's own word); the move to the key named; the revocation of
   the key removed, and the server keeping the identity told of it; a request's proof to a server. Anything else is
   refused, in any role the host names, and said why; the key is let go of as the act ends, or after fifteen minutes
   where a host does not let it go. The rules are `acts.rs` and the host's `signerActs.ts`, checked against each other
   by the shared vectors; the host checks every signature of a key read for an act by them too, whichever signer
   answers, so that an act declared wrongly is found in its tests. A server made one of your devices is vouched for by
   the key it gives, which is not known before it is given: that act vouches for any key. Changes 0578: its dialog's
   words came from the host.

With 0073's release, as its *Decided* 8 says.

## Decided

The owner, 2026-12-14, of the four questions the proposal left open: *"use those recommendations"*.

1. **The servers' signer in Rust:** the desktop app's own code, built as a program of its own for each platform the
   server's archives already are ([0492](0492-smaller-downloads.md)); one implementation of every ask, small, with no
   script engine to fault. Not Node, which would have been a second implementation beside the app's.
2. **The space keys inside the signer:** every block of every pack log is sealed and opened through it (1 MiB at a time,
   on the same machine), so that a fault cannot copy an epoch key, which would read that space's packs on every carrier
   until its next epoch, though the fault were mended.
3. **The device's asks not shown, for now:** the log first, and a rule for a burst of an unusual kind once the log
   shows what one looks like (*Later*).
4. **A signer inside the host where there is no app** (development and tests), said to be one, as the key store's
   absence is said today.

## Later

- A rule for the device's asks: a burst of an unusual kind asking the person first, once the log shows what one looks
  like (*Decided*, 3).
- The settings keys and credentials in the signer, the host asking it to open each as it needs it.
- The workspaces' device keys in the signer: a handshake that waits for the signer's answer, a change to Hyperswarm's
  secret stream.
- The identity's key in the secure chip ([0454](0454-one-place-holds-your-identity.md)'s P-256, not yet signed with on
  any device), which the signer then asks in its turn.
