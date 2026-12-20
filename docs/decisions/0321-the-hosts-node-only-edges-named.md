---
status: done
area: apps
---
# 0321 · The host's Node-only edges, named

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0968](0968-the-git-program-runs-nothing-a-repository-names.md).
<!-- /made -->

[0221](0221-a-host-on-phones.md)'s step 4: *only what step 0 finds Bare lacks, each behind a small interface with the
Node version as its first*. [0265](0265-the-host-under-bare-in-the-tests.md) got the host running under Bare with a
handful of fills, put in by the phone's build for Node's names where Bare's module has none, and said they were *a
first step 4, not its end*. This is the rest: what the host asks of a runtime that one has and another may not, asked
in one place each.

**Status: built.** The owner (2026-12-03), after step 6: *"Finish 6, then do 4."* Both parts built: the crypto, and
starting programs. With them step 4 is done.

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

`packages/host/src/programs.ts`, and nothing else of the host's, starts a program (a lint rule says so: no
`node:child_process` but there). The host starts few: git, where a git program is chosen beside libgit2 (0248, 0288);
the system's opener, for a file opened in its own app (0301); macOS's `xattr`, to tell which cloud service keeps a
folder. (`du` and `tar`, which 0221 listed, the host no longer starts; Podman is a component's, below.) What the module
gives:

- **`runProgram`, `runProgramSync`:** a program run to its end, no shell between, and what it wrote; failed as Node
  fails one (its exit status; ENOENT where it is not there).
- **`startProgram`:** one started to keep running and be talked to (git's object reader, `upload-pack`,
  `http-backend`).
- **`programsHere`:** whether programs start on this device at all: everywhere but under Bare. iOS lets an app start no
  other program, and Android's host is to run as the phone's does (0221). (Since
  [0366](0366-programs-under-bare-on-a-computer.md), everywhere but a phone: under Bare on a computer they start, through
  Node's names filled from Bare's.)

**Where none starts, each is refused at once, as *not on this device*,** coded as Node codes a program that is not
there (ENOENT), so that what asks does what it already does where one is missing: git's version is *unknown* and
libgit2 does the work alone (as on a Mac with no developer tools, 0288), no cloud service is told. Where a whole thing
is a program's, it is asked first: a hub opens files in their apps only where programs start, so a phone's page no
longer offers to open a file in its app (which failed there) and downloads it instead, to the share sheet (0300).

Under Bare, the phone's build no longer fills `execFile` and `execFileSync` for Node's names (0265): only the host's
three modules asked for them, and now ask through this one, which starts nothing there. Components keep their own
`node:child_process` (Podman, espeak, a server's own updates): none runs on a phone, and offering them this module is
for when one would.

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

`packages/host/test/programs.test.ts`: a program run, its output and its exit status, one not there, one past its time;
run and waited for, its output kept or not; started and talked to; and with a `Bare` global, each refused at once as
not on this device. That Bare has that global, asked of Bare itself.
