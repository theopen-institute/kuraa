---
status: in progress
area: apps
changes: [0717, 0943, 0804, 0327]
---
# 0984 · Back from the background: a slow host waited for, nothing synced into the freeze, a moment away kept short

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1006](1006-the-iphones-reports-of-21-december.md), [1015](1015-the-iphones-reports-of-23-december.md), [1036](1036-the-iphones-page-kept-as-its-host-starts-again.md), [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md) and [1106](1106-small-open-items-the-easy-ones.md).
<!-- /made -->

> Changes [0717](0717-the-phones-bar-keyboard-and-page.md) (the page looked at on coming back),
> [0943](0943-the-page-reconnects-as-it-comes-back.md) (every return taken as a long one),
> [0804](0804-git-audited.md) (the network's time limits, on a phone) and
> [0327](0327-a-phone-syncs-in-the-background.md) (what the host does as the app leaves).

**Status: asked for by the owner (2026-12-20), who finds coming back to the iPhone app inconsistent, slow, and often
ending in a force quit. Steps 1–6 built; tried by tests on a Mac, in the Simulator (away 4 s and 41 s) and on the owner's
iPhone, whose log gave step 6.**

## Where it stood

Read in the code, and tried on a Mac with an open page and its host frozen (15 s, 100 s) and let go again: with a host
that answers, the page comes back in some 20 ms and twenty small requests. What goes wrong is around it:

- A save as the app leaves starts a push to each backup five seconds on, and the backups' clock may start a sync: the
  host runs for up to 25 s more (Bare lingers), then the app is frozen with the fetch or push under way. Back, its
  connection is dead and libgit2 waits two minutes on it (0804), with every other git call of the workspaces on that
  thread behind it.
- The app asked the host once whether it answers, for 3 s, and started it again where it did not: a host busy reaching
  its devices again, with what came due meanwhile, was ended and started cold, its page loaded anew. Ending it waited
  on its threads with no limit.
- The page was not looked at where it was loading as the app came back (iOS's reload of a page whose process it ended,
  made while the host was frozen): one that never loaded stayed.
- The app's word that it is back made every connection of the page anew and read the file list again, after two
  seconds away as after two hours.
- The host listened for the app leaving only once it had started: left in its first seconds, it let nothing go and
  never said it was done.

## What is decided

1. **No sync with a backup is begun while the app is away.** A save's push and the clock's sync are put off
   (`Backups.away`, from `Hub.suspend` before it saves) and done a moment after it is back (`back`). A round in the
   background syncs as before (0861). On a phone the network's limits are 20 s to connect and 30 s of nothing, where a
   computer keeps 30 s and two minutes. *Built.*
2. **A host that says nothing is waited for.** Asked for 1.5 s; where it listens but does not answer, the page is told
   the app is back and the host asked again for up to 10 s. It is started again at once only where nothing listens at
   its address (iOS took the socket), or at the end of that wait. A host told to end is waited on for 10 s. *Built.*
3. **A page loading as the app comes back is looked at once it has loaded**, and loaded anew where it still is after
   8 s. *Built.*
4. **The app says how long it was away** (`kuraa:back`'s `awayMs`): under ten seconds the page keeps its connections,
   as it does for its own visibility (0943); an app that does not say, or was never seen to leave (started by the
   system for a round), is taken to have been long away. The page is
   told once for each return. *Built.*
5. **The host listens for the app leaving from before it starts**: it finishes starting, then saves and lets its
   devices go, and tells the app only then; back before that, it stays as it is. An app that goes away while its host
   is being started again has the new one told. *Built.*
6. **Going away waits four seconds at most for the devices to be let go of, once everything is saved**
   (`LET_GO_MS`). Read on the owner's iPhone (2026-12-20): saving took 13–450 ms, and letting go of the DHT 5–10 s
   with six workspaces, most of it Hyperswarm telling the DHT it is leaving ("Unannouncing discovery"), which waits
   on answers that may not come. Where it had not ended in the system's time (26 s: "the system ended the background
   time before the host had saved") the app was stopped in the middle of it, and on coming back nothing listened at
   the host's address: the host started again and the page loaded anew, some 4 s. Of 191 times it went away in the
   17 days before, 158 took over a second and 10 over ten. Saving is still waited for, however long; the letting go
   goes on after the app is told, and coming back still waits for it before it reaches the devices again. With it,
   coming back after 6 s, 16 s, 42 s, 60 s and 5 min found the host answering at once. Each part of going away that
   is slow is said in the log (saving, by workspace; the DHT, with the stage it waited longest for), and a return
   that lands inside it; the watch of the host's thread says nothing while the app is stopped, which it took for the
   thread held. *Built.*

## Not decided

- What a second host does where the first had not ended in ten seconds: it may find the app's port still held and
  serve at another, where the page has kept nothing.
- Whether Bare tells the host it is back where the app returns within its 25 s of lingering.
  *Answered in [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md): it does, as tried in the
  Simulator, away 1 and 20 seconds.*

## Later

- A leave on a network that does not answer at all, which the four seconds are for, did not come up while it was
  tried: the first ordinary use says.
- The slow DHT said once, not once for each workspace that shares the node.
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*
- A sync with a backup begun by a token given, or by a workspace that opens while the app is away, is not put off;
  one put off is done on coming back whatever the data budget says.
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*

- Tried in the Simulator (the app left and brought back, a memory warning, the page's process ended) and on an iPhone.
- Memory let go of as the app leaves: a voice's model stays loaded, its timer frozen with the host.
- The render page looked at on coming back, as the app's page is.
- The offline line shown 3.5 s after a connection is made anew, whatever the host is doing.
  *Done in [1015](1015-the-iphones-reports-of-23-december.md): 12 seconds for the app's own host, counted from the
  return.*
- `Hub.suspend` and `resume` given a limit: a save or a device's connection that never ends holds the next.
