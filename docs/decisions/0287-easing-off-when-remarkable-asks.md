---
status: done
area: research
---
# 0287 · Easing off when reMarkable asks

Interprets [0277](0277-rmapi-js-15-on-its-rust-core.md) (96 requests at once, measured for a first listing) and the
rounds that keep links in step: [0251](0251-a-tablets-marks-written-to-zotero.md)'s PDF links, every minute, and
[0191](0191-outside-data-viewed-copied-or-linked.md)/[0252](0252-a-tablets-pages-written-from-kuraa.md)'s linked
notebooks, every two minutes.

**Status: built.** The owner, after the host's log filled with `reMarkable answered 429: {"message":"Too Many
Requests"}` for each linked PDF and notebook, round after round: *"It may be necessary to ease off?"*, then *"yes,
go ahead"*.

## What went wrong

A 429 is reMarkable's cloud asking a client to slow down. Nothing in Kuraa heard it:

- **The rounds kept their pace.** The PDF links' round ran every minute and the notebooks' every two, whatever the
  last one met. Only the socket that tells of syncs waited longer after each failure.
- **Each link asked on its own.** Each PDF link, looking for its document, asked the cloud what had changed: three
  links, three refreshes a minute where one would do.
- **A failure made the next round heavier.** A link whose round failed was *stopped*, and a stopped link read every
  page of its document's marks again next round, though nothing had changed on the tablet. Asked to slow down, Kuraa
  asked more.
- **The bursts are big.** Since 0277 up to 96 requests go at once: measured for a first listing (12 s, not 26), but
  the limit is the library's for every request, so a round reading several documents' pages sends as many.

## What Kuraa does now

**In the component, one pace for every request** (`pace.ts`, the library's `fetch`), whichever connection, workspace
or round asks:

- **A 429 pauses every request**: for as long as the cloud's `Retry-After` says (taken up to an hour), and at least a
  minute of Kuraa's own, doubled by each 429 that follows a pause, to fifteen minutes. An answer that is not a 429
  starts the doubling again. The 429s of one burst (requests already in flight when the first came back) count once.
- **During a pause no request is made.** Each is answered in the component with a 429 of its own, so the library
  fails the call at once; the caller says, in words: *reMarkable asked Kuraa to slow down (when looking for a document
  in your library): it is asked again after 14:32.* The log has one line for each pause.
- **After a 429, at most 16 requests at once**, until an hour passes without one. Otherwise 0277's 96 stands: a first
  listing stays fast where the cloud does not object.
- **One refresh for the calls of a round.** A listing fresh from the cloud stands for 10 s for the calls after it, so
  links looking for their documents one after another take one refresh between them. News from the tablet (a sync
  finished) makes it stale at once, so the round that news starts sees the change.

**One pause for every Kuraa on the computer** (added after the owner's trial): the cloud's limit is the account's,
and several hosts may hold one pairing at once, as the desktop app and a `pnpm dev` did. The app was 0.21, from before
this record, and it kept asking every minute. So each time the dev host's pause ended, its first request met a 429
and the pause doubled to fifteen minutes; no round ever got through. A pause kept in one process's memory did not
help the others. Now:

- **The pause is kept in a file**, `pace.json` beside the copy of the library's list in the component's own folder
  (`~/.kuraa/devices/cache/remarkable/`, one for every host of the person on the computer): when it ends, how many
  pauses in a row (what the next is doubled by), and until when fewer requests go at once. Each process reads it
  before each request (a stat; the file read only when it changed) and writes it when it is asked to slow down, or
  when an answer after a pause starts the doubling again.
- **A pause another process was asked for is this one's too**: nothing is sent until it ends, and the log says once
  that *reMarkable asked another Kuraa on this computer to slow down*. A 429 to a request already in flight when it
  learned of the pause is of that pause, not one more.
- **A file that cannot be read or written is no pause**: each process eases off on its own, as before.

Only hosts with this change read the file: one from before it, still running, keeps the account throttled until it
is updated or quit.

**In the host, the rounds rest after a failure:**

- **A round where a link failed puts off the clock's next rounds**: PDF links 2 minutes, then 4, 8, 15; notebooks 4,
  then 8, 15. A round with no failure ends it. News of a change (the tablet synced, the library changed, a linked
  notebook's document committed) still starts a round, which during a pause costs no request.
- **A failure is logged once**, when it starts or its words change, not again each round. The link still says it in
  its state.
- **A PDF link whose round failed is not read again for it.** Where the tablet's document is at the version whose
  marks were last all written, the link is in step, whatever stopped a round between: its marks are read again only
  when the document changes. What stops a link for good (its document gone from the tablet, its file gone from the
  library or replaced) is looked at first, every round, as before.

## Not done

- **No limit of its own for downloads.** The library's limit on requests in flight is one, for listings and
  downloads alike; two clients for one pairing would cost more than it saves. The smaller limit after a 429 serves. *Decided against: two clients for one pairing would cost more than they save.*
- **Rounds are not shared between workspaces, nor between processes.** Each workspace's notebooks keep their own
  round, and each host its PDF links' keeper: two hosts on one computer keep the same links in step twice. The pause
  is shared, so they wait together; one host doing the rounds for the person would halve the requests, and is left
  for when it matters.
  *Settled by [0581](0581-one-kuraa-keeps-a-device-in-step.md): one Kuraa on a computer keeps each, and its
  workspaces share one listing.*

## Later: one root read a round, as meant (2026-12-10)

The shared refresh above saved nothing: rmapi-js 15's `listItems` reads the root at every call, and the copy of the
library's list was pruned after every call, which reads it again. So each call of a round (each PDF link looking for
its document, the notebooks listed, what was sent listed) cost two root reads, about ten a round and eight to ten a
minute for one desktop app, and reMarkable's cloud refused it every twenty minutes or so even with no other Kuraa
running. Now the listing itself is shared (`sharedListing`): read once within ten seconds for every call, read again
where the device says it changed or where Kuraa writes to the library (any request but a read, before and after it);
and the copy is pruned once an hour, written only where it changed. Against rmapi-js's test cloud a round now reads
the root once (`remarkable.test.ts`). *Done: `sharedListing` in `packages/device-remarkable/src/cloud.ts` reads the root once a round.*
