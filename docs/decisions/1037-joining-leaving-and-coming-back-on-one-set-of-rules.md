---
status: in progress
area: sync
changes: [0454, 0916, 1018, 1025, 1029, 1035]
---
# 1037 · Joining, leaving and coming back on one set of rules

**Status: in progress.** Steps 1 and 2 built in part. Asked for by the owner (2026-12-25) after an audit of every way a device, a
person or a server joins, leaves, is lost and comes back: "I want the structural defects found and removed, not another
round of patches."

## What there was

The audit ran real hosts, each with a home of its own, on a private network, stopped after each write of each way in.
The keys, the records and the files held. What failed was around them, in six ways:

1. **A device had no lasting key.** Reconnect…, joining again and recovery each gave it a new signing key, and the lists
   of devices and a workspace's primary device name keys. Two Reconnects left four keys listed for two devices; a
   workspace whose primary device was the phone settled nothing more after one.
2. **A way in was saved late, and each side said "done" by what it alone saw.** What a new device is handed (where your
   settings are) was in memory until their copy began: stopped before, it came back signed in, founded settings of its
   own, and was listed by no one. A one-person link was spent before the one joining had anything on disk.
3. **Devices found each other by the secret every removal changes.** A device off through two removals never met the
   others again where no server was among them, and one removed while off could not be told so. Servers, found by a key
   of their own, were exempt.
4. **Being in was many memberships**: the identity's list, your settings (a workspace with a secret, a log and a primary
   device of its own) and each workspace, whose secret is kept twice.
5. **Two things only one device can do**: add or remove a device (0702), settle changes (1021).
6. **Two families of code for one job.** A server has a kept device key, a saved join and an address apart from the
   secret; an ordinary device had none of the three; words, links, a server's sign-in, Reconnect… and recovery were each
   a sequence of their own. A fix on one never reached the next.

## Decided

Every device goes by the rules a server goes by, and what only ordinary devices had is deleted.

1. **A device keeps its key.** A device asking to be yours (its words, a server's sign-in, the notes app) offers the key
   it has beside the one made for the request (0454), with the identity that vouched for it. Whoever answers vouches for
   the key it has where the identity is theirs and the key was not removed: nothing of the device changes, and its
   syncing does not start again. Another identity's device, or one removed, gets the new key as before. A holder or
   server from before reads only the new key, and goes on as it did. *Built.* Still to do in this step: a device joining
   a workspace again keeps the device key it had there.
2. **One saved way in.** What is handed to a device is on disk before either side says done, taken up again at each
   start, and safe to do twice; a link is spent once the one joining has it on disk. Words, links, a server's sign-in
   and recovery go through it. *Built so far:* the answer to a device's
   request (the vouch, its X-Wing key as named, your settings' key and where they are) is saved before any of it is
   kept (`vouch-answer.json`), kept from there, and kept again as the device starts where it was stopped among those
   writes; where your settings are is noted beside them (`you.handed.json`) and taken at that start, into the store
   here where there is one, else awaited with none founded; a restart of syncing that fails no longer loses it. A
   device stopped after any of its first writes is in within seconds of starting again. The device that answered is
   still told "did not finish" then. Still to do: the link, and recovery.
3. **Every device found by an address apart from the secret**, as servers are. The secret still changes at a removal and
   still seals what is written. A device removed is told so. Reconnect…, the secret before, and the taking of secrets
   from your list (1025, 1029) go. Its cost: a device removed can see when the others are there, never what they write.
4. **Your settings keep no second copy of a workspace's secret.**

## Not decided

- Whether a workspace's primary device follows its owner's devices by itself, now that it names a device that lasts.
- Whether a second device of yours may add and remove devices, so that the one keeping your identity is not the only one
  that can.

## Later

- The trials of the audit (real hosts stopped after each write, with a server among them, on Node and on Bare) made
  tests of the repository.
