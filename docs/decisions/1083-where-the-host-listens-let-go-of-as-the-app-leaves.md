---
status: in progress
area: apps
changes: [0984, 1015, 1079]
---
# 1083 · Where the host listens let go of as the app leaves, and listened at again as it returns

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1101](1101-a-connection-that-dies-without-a-word-on-the-phone.md) and [1153](1153-a-reading-not-answered-asked-again.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-29), from the open items, on the condition that it improve the code generally
and not add a case to it. Built, and tried by a test, under Bare on a Mac, and in the Simulator: away 1, 20 and 28 s, no
one listened meanwhile, the host was not started again, and the page was there 0.1 s after the return (1.1 s once). Not
yet on an iPhone, where alone iOS takes the socket.**

On the phone the page and its host talk over an address of the phone's own. iOS may take a listening socket from an app
it has suspended (Apple's TN2277). The app then found nothing listening on its return and started the host again: nine
times on 28 December on the owner's iPhone, eight seconds each, with every workspace opened anew
([1079](1079-a-phone-open-for-seconds-still-syncs.md)).

The host already lets go of its devices and its network as the app leaves, so that nothing is left to seem open and not
be. Where it listens was the one thing left out.

## What it decides

1. **Where a hub listens is let go of as its app goes to the background, once everything is saved, and listened at again
   as it returns**, before its devices are reached. Always, and by a new server each time, so nothing has to find out
   whether the system took the last. A part of its own (`listening.ts`), out of `hub.ts`. *Built.*
2. **Those connected already stay.** After a moment away the page goes on with the connections it has
   ([0984](0984-back-from-the-background-without-a-wait.md)). *Built.*
3. **A round in the background listens for no one**: it has no page to answer. *Built.*
4. **The app starts the host again only where it does not come back by itself**: where the host says it could not listen
   (the address is another app's by now), or has said nothing for three seconds; and, as before, where it listens and
   does not answer for ten. *Built* (Host.swift).

An error on a listening socket is written to the log now; the second one had nothing to catch it.

## Later

- Tried on the owner's iPhone over days: how often its log still says the host was started again, and why.
- The error that ended the host three times on 28 December (`Cannot read properties of null (reading 'byteLength')`, from
  a TCP socket's close while suspended) is another fault, not looked into here. *Done in [1101](1101-a-connection-that-dies-without-a-word-on-the-phone.md):
  it had not ended the host.*
