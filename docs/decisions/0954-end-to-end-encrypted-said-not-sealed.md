---
status: done
area: interface
changes: [0073, 0868, 0914]
---
# 0954 · End-to-end encrypted, said in place of sealed

**Status: asked for by the owner (2026-12-20)**, from App Testing's *"Sealed explanation unclear"*: *"use end-to-end
encrypted"*. Built.

## Why

*Sealed* was the app's own word for what people know as end-to-end encryption: servers keep the work and cannot read
it. A tester did not know what it meant. Plain *encrypted* alone would not say it, as a workspace not sealed is
encrypted too on its way (TLS): *end-to-end* is the difference.

## Decided

1. **The app says end-to-end encrypted.** The choice's name: **End-to-end encrypted (experimental)** (New workspace…,
   Make a copy…, Duplicate…); Privacy: *End-to-end encrypted. Servers know who is in the workspace, not what is in it. A
   file for some people is read by them alone.*, or *Not end-to-end encrypted. The servers can read everything.*; its
   command **Encrypt end to end (experimental)…**, asking *Encrypt this workspace end to end?*, its button *Encrypt*.
   An invite link's workspace: *End-to-end encrypted. Each file is read only by the people chosen for it.*
2. **Plain *encrypted* where the line is already about it.** *Encrypted spaces* (your recovery key, the keys you signed),
   *the encrypted copy* of a history, a report *encrypted* to its server's key, a file in a claim *encrypted* till one of
   its readers joins, *Encrypted for a device*, *made the workspace end-to-end encrypted* in Health's changes.
3. **Sealed refs are *the new encrypted sync*.** **Switch to the new encrypted sync (experimental)…**, and How it is
   kept: *Uses the new encrypted sync (experimental).*
4. **Only what people read.** The client's strings (and so the English pack), the server's command-line help, and the
   wiki's pages where they name the app's words. The code's names, test ids, decision records as written, logs and
   technical pages (the policy's, the keys', making components) still say *sealed*: it is the mechanism's name there.

## Considered

- **Encrypted alone, everywhere.** Short, but true of every workspace on the wire: it would not say what changes.
- **Private.** Already the word for a file only some people read (0687).
