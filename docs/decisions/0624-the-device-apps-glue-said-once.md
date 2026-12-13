---
status: done
area: apps
changes: [0145, 0243]
---
# 0624 · The device apps' glue said once

> Answers [0613](0613-what-the-core-review-of-10-december-found.md)'s 2G (the desktop's and the phone's entries, the
> data folder and keys in two languages, Apple's services twice) and 2H (the desktop's reader thread, every launch
> hashing the code). Changes how [0145](0145-code-only-updates.md) checks code at a start, and where
> [0243](0243-the-audits-small-findings.md) worked out the data folder.

**Status: accepted; built.**

## What changed

- **One entry's glue, in the host** (`packages/host/src/deviceEntry.ts`). The desktop's hub (`apps/tauri/src/host.ts`)
  and the phone's (`host-bare`'s `phone.ts`) had each made the device's budget, memory and platform, started each
  person's hub with the same dozen options, kept its address, teed the console to the log and wired `lastResort`.
  `deviceEntry` does it now, `startDeviceHub` starting a person's hub with what every device gives it; each entry keeps
  its transport (the shell's stdin and stdout, Bare's channel) and what only it does. So the phone's address file for
  someone signed in beside the window's person (0479) is kept whole and readable by its user alone, as the desktop's
  was, and the phone's `host.log` has everything said on the console, put aside at 5 MB as the desktop's is.
- **The data folder worked out once, by the shell.** `code.rs`'s `data_folder` (the Electron app's rules, 0243's empty
  variables) is given to the host as `KURAA_USER_DATA`, and where its log is as `KURAA_LOGS`; the host's own copy of the
  rules (`dataFolder.ts`) is gone. Only the shell starts the host, and code downloaded runs only on the shell its
  release shipped it with (0223), so no host is started without them.
- **Keys converted once, in TypeScript.** The page's pop-up menus' keys (0394) are made accelerators by the bridge, as
  the menu bar's always were; the shell's own conversion, which took a letter or a digit alone (so `Mod-,` or an arrow
  showed nothing), is gone.
- **Apple's ids in two languages, one fixture.** What a notification and a document in the system's search are known
  by, and whose (`kuraa-tag:<person>:<tag>`, `kuraa://open?…&person=`, `<person>.<workspace>`), stay said in Rust and
  in Swift; both, and the host's person tag, are tested against `fixtures/platform/apple-ids.json`. The Swift is in
  `Ids.swift`, Foundation alone, so a Mac's tests build it.
- **The desktop shell's threads.** What the host says unasked is heard on a thread of its own (a window built for it
  no longer holds up every answer behind it), and what is written to it goes through a writer thread (nothing asking
  waits on its pipe under a lock).
- **Code hashed when it changes, not at every start.** As code is put in place (and whenever it has been hashed whole
  since), each file's size and the time it was last written are kept beside it (`checked.json`, with the manifest's
  sha256). A start checks the manifest's signature, that the folder holds nothing else, and the files against that
  stamp; only where one differs, or there is none, are they hashed again. 0145 hashed them all at every start.

## Why a stamp is enough

The code is in the person's own data folder: only what runs as them can change it, and what runs as them could as well
change their settings, their workspaces and their shell's start-up. Hashing at a start never kept such a program out;
it caught code damaged by mischance (a disk's error, a copy cut short), which changes a file's size or its time. The
manifest, and so which code it is and for which shell, is still checked against its signature at every start.
