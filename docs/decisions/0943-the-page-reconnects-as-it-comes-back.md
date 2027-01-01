---
status: done
area: apps
changes: [0204, 0291]
---
# 0943 · The page reconnects as it comes back to the front

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0984](0984-back-from-the-background-without-a-wait.md) and [1153](1153-a-reading-not-answered-asked-again.md).
<!-- /made -->

> Changes [0204](0204-a-change-feed-for-every-page.md), whose feed came again only at the end of its wait, and
> [0291](0291-kuraa-on-an-iphone-and-in-testflight.md), whose app looked at its page on coming back but left its
> connections to the host to find out for themselves.

On a phone, the app came back to the front now and then saying it was offline, and stayed so until it was quit and
opened again. The host was there: the app looks on coming back, and starts the host again where iOS took its listening
socket meanwhile (TN2277). What was not there was the page's own connections to it: the documents' rooms and the change
feed. Suspended with the app, they could die without a word, and the page believed them open until it had heard
nothing for half a minute (the rooms; the feed, 75 seconds); and the tries it made while hidden, each failing, had
grown its wait between them to half a minute too. Quitting the app skipped all of that.

## Decided

1. **Come back to the front, the page tries again at once**: every open room and the change feed, the wait their tries
   had grown to taken back. *Built* (`core/client/src/cameBack.ts`, rooms.ts, changes.ts).
2. **Away long enough for a connection to have died unseen (10 seconds), one that says it is open is not believed**: it
   is let go of and another made. A room syncs again as it joins, so nothing typed meanwhile is lost; a room away a
   moment keeps its connection. *Built* (session `reconnect({ stale })`).
3. **The iOS app says so too**: as it brings back a host it had suspended, it tells the page (`kuraa:back`), which
   takes it as away long; told twice within two seconds (the page seen, then the app's word), it reconnects once.
   *Built* (KuraaPlugin.swift's lookAtPage).

## Later

- Not yet tried on a phone: a suspension long enough to show it, then the page connected again within a second or two. *Done: the owner's iPhone has had it since, and none of their reports since is about it ([1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)).*
