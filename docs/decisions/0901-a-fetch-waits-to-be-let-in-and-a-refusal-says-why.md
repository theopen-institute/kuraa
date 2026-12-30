---
status: done
area: sync
changes: [0136, 0615, 0846]
---
# 0901 · A fetch waits to be let in, and a refusal says why

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0961](0961-a-copy-that-cannot-fill-says-why.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-18), from the owner's Mac's log; built.** "The stream ended before its frame"
came 106 times in five days: a device asked another for its work, and the other closed the stream with nothing said.

## What the log showed

A device closes a stream it was asked on, saying nothing, where it has not let the asking device in yet, counts it out
of the workspace, has 4 fetches of it going already (or 32 streams), or where its link was replaced by a new connection.
The asking device could not tell which, and asked again only when something else moved it to.

- 69 were the owner's iPhone in their settings, 13–15 December, while those settings had stopped settling and the
  iPhone counted the Mac out (settled since, 0819).
- Most of the rest came at a link's start. Each end lets the other in on its own, and fetches from it the moment it
  has; where the other is slower (a device joining, taking in its welcome; a phone waking), it closes the stream: in
  the log, 0.04 to 0.5 s after "paired with … by invite link". The "first fetches between them failed" of 0846.
- The fetches of sealed refs (0868) failed the same way, being made at the same moment, from the owner's iPhone,
  Mateo's Mac and a server alike; one, 1 MB short, as its link was cut.

## Decided

1. **A stream waits until the other end has let this device in.** Every release since 0615 opens the rooms channel as
   it lets a device in, so that channel open at both ends says the other has. A stream this device opens (a fetch,
   past versions, sealed refs, work asked for, a tunnel) is opened there only then, or after 10 s all the same. It waits on the
   asking side, so it holds with a device on an older release too; not on the answering side, where what came on a
   stream held would count against the 32 KB the connection buffers before it stops reading, the hello it waits for
   among it. *Built* (link.ts, `answering`).
2. **A refusal says why.** A fetch, past versions or sealed refs turned away is answered with the reason in the first
   frame each of them reads, as an error was already: not let in yet; out of the workspace; busy, with 4 fetches going;
   no sealed refs kept, or another version of them; no whole copy of past versions. The asking device's log says it.
   Git's own fetch, and anything else, is closed as before. *Built* (transfer.ts, `serveGit`).
3. **Unanswered, asked again once.** A stream closed with nothing on it is said as "the other device closed the stream
   without answering" (one cut in its first bytes still "ended before its frame"), and a fetch of branches or of sealed
   refs that was is asked again once, 3 s later, on the link the device has then. *Built* (packs.ts, transfer.ts,
   sealedRefs.ts).
4. **A link replaced with streams on it is said.** A new connection to a device closes its link; where streams were
   open on it, the log says how many were cut, so a fetch cut that way is told from a refusal. *Built* (node.ts).

## Later

- Whether links are replaced often (a phone waking, a device reached by two routes): the log now says.
  *Answered (29 December 2026): seldom. The owner's Mac's log has six in ten days, three of them an iPhone's.*
