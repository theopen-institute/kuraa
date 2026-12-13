---
status: done
area: people
---
# 0172 · The sign-in code is words, as pairing words are

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0702](0702-one-holder-and-devices.md).
<!-- /made -->

> Changes the code a server's sign-in page shows ([0170](0170-signing-in-to-a-server-from-a-browser.md))
> to words read as [0171](0171-pairing-words.md)'s are. Not released before: nothing that read the old
> codes is out.

**Status: built.** With pairing words merged, the owner asked whether web sign-in should use the same
mechanism. The answer was the words, not the protocol, and the owner: *"okay, do all that"*.

## What changed

**The code is four words**, such as `maple guitar sunset ocean`, from BIP39's English list, where it
was eight letters and numbers (`ABCD-EFGH`). It is typed into the app (Settings › You › Sign in on a
server) or into a browser signed in (Approve a browser) as pairing words are: in any case, by spaces,
hyphens or commas, each word by its first four letters if wished. Kuraa then has one kind of short
code, not two.

Both read codes through one module, `packages/host/src/words.ts` (`randomWords`, `formatWords`,
`parseWords`, `SIGN_IN_WORDS`), which pairing's code uses too. The app sends the words to the server by
hyphens (`/auth/api/approve/maple-guitar-sunset-ocean`). The page shows the code in the page's own type,
spaced as words, wrapping between them on a narrow screen, where eight letters were shown in
large monospace.

## Why four words, where pairing has three

A pairing code's two secret words (22 bits) are enough because each guess needs the offering
computer's answer, at most three times a code. Here a guess may match **any** browser waiting on the
server, and the server counts tries by address (60 a minute), not by code. So the code keeps about the
randomness the letters had: eight from 31 was about 40 bits; four words are 44. Three (33) would be
noticeably weaker against someone guessing from many addresses.

## Why not pairing's protocol

The sign-in page cannot reach the DHT (a page has no UDP), and needs no exchange of keys: both sides
already speak to the server over HTTPS, the app shows the server's name and key before approving, and
the server already limits guesses, which is what OPAQUE gives pairing. Nothing secret is carried: the
code only ties the waiting browser to the approval, which is the identity's signature.
