---
status: done
area: people
changes: [0611, 0643]
---
# 0694 · Six-digit codes, wrong passcodes counted for each address

> Changes [0611](0611-server-held-identities.md)'s passcode (eight digits, five tries) and
> [0643](0643-passkeys-not-passwords.md)'s code handed back to the app (eight digits): both six digits, the passcode's
> wrong tries also counted for its address over a day.

**Status: asked for by the owner (2026-12-12); built.** The owner: *"For server account management, is there a reason
we need to use 8 digits? It's harder to remember than 6."* Told why (below), and offered six digits for both codes, the
passcode's wrong tries counted for each address, they said: *"yes, do both"*.

## What was there

A server with accounts makes two codes, both eight digits, shown as two groups of four:

- **The passcode mailed to an address**, proving it is the person's: to make an account, to add a passkey (one lost,
  or a new browser), to move an identity in, to change an address. Typing it can add a passkey to an account that
  exists, so a right guess is the account. Each passcode took five tries, and an address could be mailed ten an hour,
  so someone set on one address could guess about 1,200 times a day: with six digits, about one chance in three over a
  year; with eight, about one in 230.
- **The code the server's page hands back to the app** once the person approves an ask with their passkey (0643). A
  guess at it is worth nothing without the secret only the app that asked holds, and each five guesses need the person
  to approve on the page again; it mostly travels in the `kuraa://account` link, typed only where that fails.

## What is decided

- **Both codes are six digits**, shown as two groups of three (`123 456`); the app's field says *6 digits*.
- **The handed-back code** keeps its five tries for each ask: six digits are enough where each round needs the
  person's passkey.
- **The passcode** keeps its five tries for each passcode, and its address takes **ten wrong passcodes a day**,
  whichever passcodes they were for. At the tenth, every passcode for the address stops working and none is mailed,
  until the first of the ten is a day old: *Too many wrong passcodes for this address today: try again tomorrow, or
  use your passkey*. A right passcode forgets the address's wrong ones. Ten a day is about one chance in 270 over a
  year, as eight digits were.
- Said the same for every address, with an account or none, as every other answer about passcodes (0611).
- **An app takes six digits or eight**, in the link and as typed, so it still signs in by a server from before; a
  server's page always comes with its server, so it shows six.

## What it costs

- **Someone can lock an address out of passcodes for a day** by typing ten wrong ones for it. Its person still signs
  in with their passkey; only one who lost theirs, or is on a new browser without one, waits. Accepted, as the services
  that mail six-digit codes do.
- The wrong tries are kept in the server's memory, as the mail it sent is: a restart forgets them.
- **An app from before** takes eight digits only, so it cannot use a code from a server updated to this. Kuraa has no
  public use yet.

## Not decided

- Counting wrong passcodes across addresses (someone trying many), which the server's own limits on requests answer
  for now. *Known limit.*
