---
status: done
area: sync
changes: [0131, 0774]
---
# 1132 · What was done last is given to a server before Kuraa closes

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1140](1140-what-was-asked-or-written-last-is-kept.md).
<!-- /made -->

> Found by the people sim ([1119](1119-people-simulated.md)): someone wrote a page in an encrypted workspace and closed
> Kuraa; the other opened it after, with only the servers on, and did not have it in two minutes. Someone else joined by
> a link whose maker had closed Kuraa half a second after making it: the server let them in, and nothing opened for
> them until the maker was back.

**Status: built.**

Closing writes and commits every edit, and sends the last of it to the backups on git servers
([0131](0131-closing-says-so.md)). To its other devices it only closed the links. What was committed as it closed was
said to none of them, so it waited until that computer was on again, for days perhaps. A server follows a document
that is open, which hid this for ordinary workspaces; it follows none of an encrypted one, and misses there all that was
written since the last commit.

## What is decided

1. **Kuraa closes once a server connected to it has what was done last**: its commits, encrypted or not, what it keeps
   beside them, and the keys of links just made. A server, as it is on when the others are not. The first to say it
   holds all of it is enough, so closing takes no longer than that, and five seconds at most. With no server connected
   it waits for nothing.
2. **Quitting leaves the relay at once too.** 0774 left the notices of the swarm on the DHT to expire, and forgot those
   of the relay this device offers: it took them back one by one, for ten seconds and more on a poor line.

## Not decided

- A computer shut or put to sleep with no word to Kuraa gives nothing: what was not committed yet waits for it. An
  encrypted workspace could commit sooner while a server is connected and no one else is. *Known limit.*
