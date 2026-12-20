---
status: done
area: sync
changes: [0846, 0868, 0901, 0911]
---
# 0961 · A copy that cannot fill says why, and sealed refs wait to be let in

**Status: asked for by the owner (2026-12-20), from 0911's open item (the copy in the tester's menu that waits) and
0534's (why the owner's last copy stayed opening); built 2026-12-20.**

## What the server's log showed

The server's log (kuraa.theopen.institute, 18–20 Dec 2026), for workspace ddaddbb8, listed as *Shared by iPhone*, which
is sealed and on sealed refs (0868):

- **18 Dec 11:23 to 19 Dec 21:11.** The server's join, the workspace handed over to it, found two devices of the
  workspace (8aab1404…, a8c58bf3…) and reached neither: *tried 7 times; no connection could be made to it
  (PEER_CONNECTION_FAILED); it closed without saying why*. It was tried again at each restart. Neither is the laptop that
  later let it in.
- **19 Dec 21:21**, on 0.35.0, with a new device key: the laptop (2fdc97ca…) let it in. Neither the laptop nor the
  iPhone sent it any history, which is as 0757 has it: a server of a sealed workspace is sent no branches and holds
  them only sealed. Its copy started with none and was marked to wait for it (0846). It never will: its branch has no
  commit, and its `sealed.git` holds the three devices' chains.
- After that, every few hours: *sealed refs not fetched from 2fdc97ca…: the other device closed the stream without
  answering*, and *the iPhone (38a43017…) runs an older kuraa; the two do not sync until it is updated*.

## What it means

- **A browser on a server never sees the server's own copy.** It reaches only its person's server device (0170, web.ts),
  a device of theirs with its own copy. So the copy that waited in the tester's menu was a server device's: started empty
  from the sealed server (0757, step 3), its history then coming from the sealed chains, opened once a member's device
  has sealed the key for it. The chains were there (the server carried them, ~4 MB), so the copy could count them all
  come and say *All here. Opening…*, or *Its history is coming in* while connected to the server, for ever: what it
  lacked was the key, and nothing said so.
- **The laptop had not let the server in on that link.** A device says its sealed refs in its hello to any device of a
  member, let in or not (hellos.ts, `paired`), and drops a stream from a device it has not let in without a word
  (link.ts, `acceptGit`). Every release that says sealed refs (0868, step 3) answers a refusal with its reason once it
  has let the device in (0901, v0.33.3 on). So the stream closed unanswered means the laptop had not let the server in
  (or ran 0.33.2 or older, which said no reasons). The server, having let the laptop in, asked each time the laptop
  said its refs, waited the 10 s a stream waits to be let in (LET_IN_THERE_MS), asked anyway, and was dropped. Why the
  laptop held it back is the laptop's log's to say. While it did, nothing of the laptop's new keys or chains reached the
  server, and so not the tester's server device either.
- **The join's failures** are the found devices' to explain. A joining device, a server too, dials only: it looks on the
  link's topic and does not announce it (announcing.ts: `server: false`), so it reaches a member only where the member's
  device answers. A server with a public address makes that the easy case. *Closed without saying why*, from two
  devices that were never the one that let it in, reads as devices not running Kuraa then, whose announcements had not
  lapsed yet. Without their logs there is nothing here to mend; 0921's *join report* (Later) is what would say it.

## What is decided

1. **A copy whose sealed history is here but locked says so.** Sealed refs note a chain whose next commit waits for its
   epoch's key (`SealedRefs.waitsForKey`); the node says the workspace's own history waits for its key
   (`historyKeyAwaited`), and a copy waiting for its history says why as `key`: *Here, but locked. It opens once another
   of its devices has Kuraa open.*, in place of *coming in* or *All here. Opening…*. Once the key comes and the chain is
   read, it says so no more, and opens as before. *Built.*
2. **A server that carries a workspace sealed is not said to wait.** Its copy is marked to wait for history (0846) that
   it is never to hold in the clear (0757); its why is now `sealed`: listed *(end-to-end encrypted)* after its name, not
   greyed, its band *End-to-end encrypted. This server can’t read it. Open it on a member’s own device.*, not asked
   about again every few seconds. Nothing that shows a server's own list shows it today; this keeps its list true. A
   server device's copy is a person's device, never this. *Built.*
3. **Sealed refs are asked only of a device that has let this one in.** As a device says them, the fetch waits the
   stream's moment as before; still not let in, it opens no stream, says so once (*not fetched … yet: it has not let
   this device in*), and fetches what was said once the device lets it in. *Built.*

Tests: `sealed-refs` (asked nothing until let in, then fetched; a chain waiting for its key, and not once it opens),
`hub-workspaces` (why `key`, why `sealed`), `workspaceMenu` (their words).

## Not decided

- Why the laptop held the server back after letting it in, which needs the laptop's log of 19–20 Dec.
- Whether a joining server, which has a public address, should announce the link's topic as well, so that members'
  devices dial it rather than it them.
