---
status: in progress
area: sync
changes: [0433, 0454, 0677, 0916, 1018, 1025, 1029, 1035]
---
# 1037 · Joining, leaving and coming back on one set of rules

**Status: in progress.** Step 1 built in part, step 2 but for recovery, step 3a. Asked for by the owner (2026-12-25) after an audit of every way a device, a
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
   still told "did not finish" then. And a join by a link (*built*): each is marked beside its folder with its link,
   on every hub as on a server (0832); cut short, what it left is taken away as the device starts and the workspace
   joined again by that link. A link for one person, used, lets the one it was used by in again (their key was said
   let in by it, no one revoked it on purpose, the key is not cut, and where the join counted the person is in still),
   and no one else. Until step 3b such a join leaves the first folder's device listed beside the second. Still to
   do: recovery, and the answering device told by what is saved.
3. **One link between two devices** (the owner, 2026-12-25: "parts 1 and 2 now, part 3 later"), in stages:
   - **a. Every device under its own key on the network**, as a server always was (0677), whatever the workspace's
     secret is: the keys of the week, the swarm made again at each new secret, and dialling under the secret before
     are deleted. The secret still changes at a removal and still seals what is written. A device that missed any
     number of new secrets finds the others, is let in as the member the records say it is, and is handed the secret.
     A device removed reaches them too, and is told: its connection shows it holds the key removed, so it is heard once
     more, given what says its key was revoked, and turned away; it says "removed" and stops. One that may come back
     shows its new key without the secret. Its cost: whoever knows a device's key (anyone once in the workspace) can
     see when it is there, never what it writes. And a rule of 0433 gives way: a device removed and signed in again
     was never taken back once its workspace had a new secret, as "it may be in someone else's hands"; it is now, as
     what lets it back is your identity's vouch for a new key of its, which whoever holds a removed device cannot
     have. The secret only kept it from being found, and Reconnect… then gave it the secret. *Built*; the protocol's
     number is raised with stage c, the break being one.
   - **b. One device key for all a hub's workspaces**, kept beside your identity's file, not one for each folder: a
     device is one device everywhere, joining again is the same device, and the join mark and kept key a server has
     (0099, 0832) are every hub's.
   - **c. One swarm for the hub**, each workspace a channel on the connection two devices share, not a connection for
     each workspace they share.
   - **d. What goes with them**: Reconnect… (1025), the secret before (0916), a workspace's secret taken from your list
     (1029, 1030), "your settings have lost a device", and the settings' second copy of each workspace's secret.
4. **One group of devices for each person.** Your identity's statements say which devices are yours, once; a workspace
   names people, and a person's devices are in. Adding or removing a device is one act, on your identity, and every
   workspace and your settings follow it: nothing joins your settings, or each workspace, apart. A workspace's own
   removal of one device of someone's goes: its person removes it, or the person is taken out. A link is spent once
   the one joining has it on disk, and a join stopped midway goes on as the device starts.
5. **The primary device stays as it is (1021) for now.** With a key that lasts it no longer ends at a Reconnect. A
   policy that needs none is a decision of its own, after these are in use.

**A break in the protocol**: devices of before are under keys of the week, and are not found. Every device and server
updates together; the files and their history are not touched.

## Not decided

- Whether a workspace's primary device follows its owner's devices by itself, now that it names a device that lasts,
  or a policy that needs none (step 5).
- A device with no internet on a local network finds the others there by the workspace's secret still (the local
  network's key): one that missed two secrets is not found there until it has been online once.
- Whether a second device of yours may add and remove devices, so that the one keeping your identity is not the only one
  that can.

## Later

- The trials of the audit (real hosts stopped after each write, with a server among them, on Node and on Bare) made
  tests of the repository.
