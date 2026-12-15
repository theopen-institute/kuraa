---
status: done
area: servers
changes: [0170, 0709, 0702, 0638]
---
# 0795 · Each server device in a process of its own

> Does [0792](0792-what-the-architecture-review-of-15-december-found.md)'s A1. Changes
> [0170](0170-signing-in-to-a-server-from-a-browser.md), whose server devices were hubs in the server's process;
> [0709](0709-a-servers-keys-open-only-while-you-are-there.md), whose opened keys were in that process's heap while a
> server device ran; [0702](0702-one-holder-and-devices.md), whose server made a device of yours in its own process; and
> [0638](0638-a-servers-settings-from-the-app.md), whose settings gain one. The server's own hub stays in the server's
> process ([0099](0099-servers.md), [0633](0633-the-servers-own-code-out-of-the-hub.md)).

**Status: built.** The architecture review of 15 December found that people on one server were kept apart only in
software: each person's server device was a hub in the server's one Node process, its opened vault keys in the same
heap as everyone else's, one LibreOffice for all of them (`format-office`'s engine is one to a process), one person's
work able to take the memory all the others needed. Its choice: each server device in a process of its own, started
and stopped as before, reached by the same proxy, its keys handed to it alone. Not a separate OS user for each person,
which would need the server to run as root.

## What it is

- **A process for each server device** (`server/src/serverDeviceProcess.ts`). Started as its person signs in (or a
  computer of theirs opens it, 0073 step 4b), stopped as before: a quarter of an hour after its last request, its
  sessions ended, work it started run to its end (0710). The same program: released, `kuraa server-device-process <id>`
  (release.ts, which first starts its own signer, 0743, where the release carries one); from the repository,
  `serverDeviceMain.ts` by tsx. Its hub listens on 127.0.0.1 at a port of its own, as it did, and the web side proxies
  to it with its access code (web.ts), which nothing else is given.
- **Its keys handed to it alone.** Its vault key (0709) goes over the IPC channel the server starts it with, never on
  its command line or in its environment, and it opens its sealed store, its sealed copy and its keys in its own heap.
  Its environment is the server's with every variable named as a secret left out (the access code, the accounts'
  recovery key, the mail server's password), and `KURAA_PERSON` its own person's file. As it stops it seals its vault
  key for its person's devices and its copy, and tells the server the seals, which keeps them in `vault.json`.
  The server keeps the vault key only while it wraps or unwraps it (a passkey's PRF, a session's cookie, an account's
  key) and hands it over; and while a new server device waits for its first passkey (ten minutes at most), as before.
  The server still **makes** a server device's keys (0702: their public halves are what its person's identity vouches
  for, before any process of its own exists), seals them into its store, and lets go of them; and signs the X-Wing key's
  word for it then (0779). Once made, nothing of its keys is opened in the server's process.
- **What the server asks of it**, listed in one place (serverDeviceProcess.ts's head): copy in one of the server's
  workspaces its person is in (0170), whether work runs (0710), a page published from a sealed workspace (0757), stop.
  It asks the server one thing: the server as its person's Your servers shows it (0539).
- **Its death noticed.** One that ends unasked (out of memory, killed) is taken off those running, said in the log,
  its rooms' WebSockets closed so that its pages open them again, which starts it again; its copy, left plain, is used
  as it is and sealed as it next stops (as a crash left it before). Another person's goes on.
- **None outlives the server.** Each is asked to stop as the server's process ends, whatever ends it; one whose
  server's channel closes (the server killed) stops by itself, sealing its copy; each holds `process.lock` in its folder
  while it runs, and a server starting finds one left by the server before it (by that lock, and its command line
  saying what it is) and stops it before starting any.
- **A memory limit for each**, `--max-old-space-size`: the new server setting **Memory for each person's server device**
  (`deviceMemory`, MiB; `--device-memory` on the command line, which wins), by default a quarter of the computer's
  memory, between 512 MiB and 2 GiB. It bounds its JavaScript; LibreOffice's WebAssembly memory and Podman's containers
  (whose own limits stand, 0136) are outside it.
- **LibreOffice is each one's own**, as its engine is one to a process. A download of it by two processes at once
  keeps the first one made whole (format-office/download.ts). Podman's containers are told apart by the process that
  started them (env-podman: an orphan is one whose process is gone), so each server device's are its own.

## What is still shared

The server's OS user (so its files, which each server device's process can read as the server can), whoever runs the
server (who could still read a person's keys while they are there: 0709), Podman under that user, and the page the
server serves, which unlocks your keys ([0137](0137-before-a-public-release.md)). The wiki's Servers page says so.
