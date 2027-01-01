---
status: in progress
area: sync
changes: [0433, 0454, 0677, 0916, 1018, 1025, 1029, 1035]
---
# 1040 · Joining, leaving and coming back on one set of rules

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1041](1041-a-persons-key-and-three-acts.md), [1045](1045-mends-to-joining-and-leaving-from-failing-tests.md), [1054](1054-the-word-that-lets-someone-in-carried-in-their-join.md), [1056](1056-a-workspaces-secret-that-stays.md), [1135](1135-back-by-a-new-link-and-a-link-s-key-used-at-once.md) and [1145](1145-told-of-a-removal-while-away.md).
<!-- /made -->

**Status: in progress.** Step 1 built in part, step 2 but for recovery, step 3a, 3b, 3c. Asked for by the owner (2026-12-25) after an audit of every way a device, a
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
   it has beside the one made for the request (0454), with the identity that vouched for it and that key's signature
   over the request (the key asked with and its box key: `kuraa-kept-key`). Whoever answers vouches for the key it has
   where the identity is theirs, the signature holds and the key was not removed, by one rule for a holder and a server
   (`keptKey.ts`, keyToVouch): nothing of the device changes, and its syncing does not start again. A key named with no
   such word is not believed: an asker could else have your identity vouch for a key it does not hold, with its own box
   key. Another identity's device, or one removed, gets the new key as before. A holder or
   server from before reads only the new key, and goes on as it did. *Built.* Still to do in this step: a device joining
   a workspace again keeps the device key it had there.
2. **One saved way in.** What is handed to a device is on disk before either side says done, taken up again at each
   start, and safe to do twice; a link is spent once the one joining has it on disk. Words, links, a server's sign-in
   and recovery go through it. *Built so far:* the answer to a device's
   request (the vouch, its X-Wing key as named, your settings' key and where they are) is saved before any of it is
   kept (`vouch-answer.json`), kept from there, and kept again as the device starts where it was stopped among those
   writes; where your settings are is noted beside them (`you.handed.json`) and taken at that start, into the store
   here where there is one, else awaited with none founded; a restart of syncing that fails no longer loses it. A
   device stopped after any of its first writes is in within seconds of starting again. An answer that could not be
   kept just now (the key store locked, the disk full) stays on the disk and is kept at a later start; only one that
   is not this device's to keep is dropped, or one left from before another identity came to be here. The device that
   answered is still told "did not finish" then. And a join by a link (*built*): each is marked beside its folder with its link,
   on every hub as on a server (0832); cut short, what it left is taken away as the device starts and the workspace
   joined again by that link, tried again in a while (half a minute, longer each time) until it is joined or the link
   is refused for good (used by someone else, revoked, expired), and noted beside the folders all the while
   (`.joining-again.<hash>`), so a later start goes on too: the device that lets it in is often not reachable at the
   first. A link for one person, used, lets the one it was used by in again (their key was said
   let in by it, no one revoked it on purpose, the key is not cut, and where the join counted the person is in still),
   and no one else. A join turned away is gone on with unless the link itself was refused (used, revoked,
   expired, its maker out) or this device is out: not where the device asked had not its policy yet, nor where the
   two run Kuraas that do not sync (`refusalLasts`). Until step 3b such a join leaves the first folder's device listed beside the second. Still to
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
   - **b. One device key for a device's workspaces**, kept by its hub (`device-key.json`, beside your identity's file;
     a hub given a folder of workspaces keeps it there, so `pnpm dev` and the app on one computer stay two devices):
     a workspace made, joined or copied here takes it where its folder has no key yet (`takeDeviceKey`), so a device
     is one device in every workspace, and a join made again is the same device, with no second row. *Built*, with
     these left as they were: a server and a server device keep a key for each workspace (0099, 0933: a server taken out
     comes back as a new device); a hub of one folder (`--dir`) and the hosts the tests start have none. A device
     whose one key was removed from a workspace joins it again under a key of that workspace's own, as a removed
     copy ever did (0730): turned away as removed, the hub notes the workspace (`device-key-out.json`) and joins once
     more. That exception goes with step 4, where a removal is the person's. **The folders of before are carried**
     (`carries/device-one-key.ts`, as a person's Kuraa starts, before a workspace opens): each folder on the hub's
     list, and your settings' store, whose key is not the device's has its key set aside (`device-before.json`, its
     secret left where it is kept) and takes the device's. It is then a device anew of the same person: it says
     under the new key which key it signs with, the same as before, and who is in a workspace, who is its primary
     device and who may do what are all told by that key, so nothing of the policy moves and no secret is made
     anew. The key of before says, once, in the records, that its device is under the new key (a `moved` record,
     signed with the key of before as the workspace's node starts): where the key it names is in too and signs
     with the same key, every device stops meeting, dialling, listing and waiting for the key of before (`moved`
     in who.ts, left out of `members`), which stays in for what it signed (`membersOfRecord`: its commits, its
     records, its links), so nothing of who may do what turns on the record. The links it made stay good (signed by the
     key of before, in the workspace still, and answered by any device that may let their holder in). Not
     A device carried while it was behind (off as someone was removed and the secret made anew) would be
     known to no one under its new key and able to show no secret, and where every device is carried at once
     (this protocol) none would know another's key: so two things go with the carry. A carried device answers
     under its key of before on the DHT, only to say the key it is under now (`kuraa/now/1`, deviceSwarm.ts),
     and whoever reaches it there as a device of the workspace looks for it under that one. It says so only to
     a device of that workspace: one whose key is in it and not out, or that shows it holds such a key (its own
     of before, said as the connection opens); anyone else, someone once in the workspace among them, learns
     nothing, as the keys of before were one for each workspace and the new one is the device's everywhere. And its hello, until
     it is let in, carries the key of before with that key's signature over the new key and the device it is
     said to (`was`, keyBefore.ts): who holds the key of a device in the workspace, not out of it, is heard as
     that device is, shown to be in by its records, and handed the secret. Both are the carry's, marked
     `TRANSITION(1040, until 0.40)`, and go then with the answering on the name of before 1040 (asking.ts): by
     then every device has met the others under its one key, or joins again. The `moved` record is read for as
     long as records are. Not
     carried: a workspace the device's key was removed from, one this device is out of, a folder whose key's
     secret is not on this computer, a second folder of one workspace. Its cost: what the device kept of its own
     on components' shelves (`refs/kuraa/data/<shelf>/<key>`) stays under the key of before, as another device's,
     until step 4.
   - **c. One swarm for a device's key** (`peers/deviceSwarm.ts`), each workspace a set of channels on the connection
     two devices share, not a connection for each workspace. *Built*: a link's channels are named with the
     workspace's tag, from its id and both devices' keys, the same at both ends; a workspace's node has a seat on the
     swarm, which dials a device for as long as any workspace asks and turns one away before its hello only where every
     workspace here would. A connection has a channel of its own, no workspace's (`peers/asking.ts`, `kuraa/ask/1`):
     as it opens each end names the workspaces it wants a link for there, by their tags, and is answered yes or no
     for each; a link is made at both ends on a yes. A workspace asks where it looks for the device (it dialled it,
     or found it on its topic) and answers when asked; one opened later asks then, and is the answer to what the
     other end asked before. A fork's device asks as its own workspace, then as the one it came from, in one ask.
     So nothing is read from silence: the waits (three seconds for the other end to ask, three for a connection no
     one held), "no hello" read as "has not this workspace", the fork's second try, and the rule of its own for a
     device with one workspace are deleted. A connection is closed once no workspace holds it, nothing asked waits
     for its answer and the other end has said what it wants; an end that says nothing is given ten seconds. An
     ask answered no is kept by the one that asked for as long as the connection lasts, so a yes that comes later
     (the workspace opened at the other end since) makes the link at both ends. A device dialled for a workspace
     it has closed answers no and the connection, if no other workspace holds it, closes at once; it is made
     again only as Hyperswarm tries a device it is asked to reach (after about 1, 5 and 15 seconds, then every
     ten minutes) and only for as long as the workspace dials (a minute at a time: reach.ts), so at most four
     times for each dial. A workspace whose topic finds a device already connected asks then (Hyperswarm makes no second connection, and
     says the topic). A link
     lets go of a connection it shares instead of closing it. A device is told of no workspace it did not name by
     its tag, which takes the workspace's id and both keys to make. TCP, the local network and tunnels ask the same
     way on the connections they make, still one for each workspace (the listener gives one to the workspace asked
     for), and tunnels tell the workspaces under one key apart by a code from the workspace's secret. The exchange of whose a connection is (0677, `whose.ts`) is
     deleted. **Protocol 35**: a Kuraa of before names its channels without the tag and is answered on the old
     name, so both hear in their hellos why they do not sync. Sealed workspaces' pack logs go over a shared connection too, each store answering
     for its own logs (Corestore answers for one store on a connection: where several are on one, a log asked for is
     looked for in each), and where a device is out of a workspace whose logs were carried on the connection,
     the connection is closed with that workspace's link, as Corestore is taken off one only as it closes; the other
     workspaces the two share connect again. The swarm is let go of with the
     app and taken up again by the state last asked for, one turn at a time, not by the order the calls came in. A
     Kuraa of before, which asks nothing and opens the old name, is answered once for a connection, by the first
     workspace here. Not done: the links between two
     computers' other workspaces over one link (`also`, tunnels.ts) are still there beside it.
   - **d. What goes with them**: Reconnect… (1025), the secret before (0916), a workspace's secret taken from your list
     (1029, 1030), "your settings have lost a device", and the settings' second copy of each workspace's secret.
     Held at first for the release after the one in which the new ways had run on the owner's devices: these are
     the ways out when a device does not come back by itself, and the ways that replace them (3a to 3c, the carry)
     had run on real host processes only. *Decided by the owner (2026-12-26): deleted in this release*, the one
     the trial on devices is made on, so that the trial tries what goes out. **Built**, as far as each can go:
     - *Reconnect…* and *"your settings have lost a device"* are gone whole: the notice, its button, what worked out
       which devices were apart (`unmet`), and the page's words for them. The words themselves stay, for a device
       with no identity (**Sign in here**) and one removed (**Sign in again**); where else each workspace is (1025)
       stays.
     - *The secret before* (`kuraa.secretbefore`) is gone whole: nothing reads it, and a line an older version left
       is taken out as the next secret is kept.
     - *A workspace's secret taken from your list*: the taking is gone (`handedOn`, a secret or records handed to a
       copy that exists), in a workspace and in your settings alike: a device signed in again takes nothing of what
       it is handed where it holds the store already. A secret made anew comes sealed to the person's key (1041) or
       the device's own, over the connection the two devices keep (3a). Two guards of 1029 and 1030 stay, reading
       only: a device whose secret is neither the one listed nor the last removal's does not write its own over the
       one listed (without it two devices wrote the entry by turns, 85 times a minute each), and a workspace
       claimed on another device is listed as one you are out of.
     - *The settings' second copy of each workspace's secret* stays, and is not a second copy: it is the only one a
       new device has. A device that copies a workspace from your list takes its id and secret from the entry, shows
       that secret to be answered at all, and finds the others by it; the first secret of a workspace is sealed
       nowhere. So the entry keeps it, sealed to your devices as before.
     - What is given up, known: a device no key of which a secret was sealed to, whose person has named no key,
       waits for the device keeping the identity (the sync light says so, 1041) where before it was handed the
       secret at sign-in; a device removed and signed in again whose X-Wing key no identity has named keeps the
       secret of before in your settings (once it is back the revocation carries none that counts, 1029), where
       before its settings were copied anew: the two sync all the same, as devices (3a); a device signed in and not removed has no button that shows its words (the route answers
       still); should your settings and workspaces drift apart for a cause not yet met, nothing says so; and the
       words kept on screen until answered (1035) have no browser test left, as the one there was ran on the notice.
     With them, at 0.40, goes what only carries devices across this change
     (the `TRANSITION(1040…)` marks: answering under the keys of before, `was` in a hello, `device-before.json`
     once its record is said, the name of before 1040 answered).
4. **One group of devices for each person.** Your identity's statements say which devices are yours, once; a workspace
   names people, and a person's devices are in. Adding or removing a device is one act, on your identity, and every
   workspace and your settings follow it: nothing joins your settings, or each workspace, apart. A workspace's own
   removal of one device of someone's goes: its person removes it, or the person is taken out. A link is spent once
   the one joining has it on disk, and a join stopped midway goes on as the device starts.
   *Built by [1041](1041-a-persons-key-and-three-acts.md) (the owner, 2026-12-26), by a sealing key of the person's,
   in the same release as this record's protocol 35.*
5. **The primary device stays as it is (1021) for now.** With a key that lasts it no longer ends at a Reconnect. A
   policy that needs none is a decision of its own, after these are in use.
6. **A device says whether it holds a workspace only to who may ask** (the owner, 2026-12-26; in place of a tag made
   from the workspace's secret, decided the same day and found not to keep someone removed out: a device behind two
   removals, and a device joining, have no secret of now and must still be answered by the tag from the id, which
   someone removed can ask by under a new key). The tags stay as they are. On a connection's asking, a device whose
   key is in the workspace is answered as now, and so is one that may come back (out only by its own person's word)
   and one showing its key of before; any other is answered only on showing an invite link a member signed, not
   expired and not revoked; everyone else is given no answer either way, so that yes and no cannot be told from
   silence. The honest end never waits: whoever asks with a key that is in, or a link, is always answered. What is
   left: whoever holds a link still good for a workspace can ask a device whether it holds it, which is what the link
   was given for. A stranger is sent nothing whether the device holds the workspace or not, so there is no answer
   whose timing could tell the two apart. A link is checked against the revocations the answering device has: one
   behind on them answers a link revoked since, which gives away only that it holds the workspace, to someone who
   was given a link to it; being let in is checked apart, as it was. A key the records have as out is answered until it has been told so,
   once, as now. *Built with [1041](1041-a-persons-key-and-three-acts.md)'s step 4* (`asking.ts`, `PeerNode.mayAsk`); it
   was not built before it, as: today a device is unknown by its key as it asks in more ways than by a link (a device of yours signing
   in, one copying a workspace from another of yours, one coming back by its proof, one carried to a new key), each
   shown by a proof of its own in the hello that follows, and the ask would have to carry and check every one of
   them. With 1041 a person's devices are named by the statement, which is in the records before a device connects:
   then the only device unknown by its key is one joining by a link, and the rule is the few lines it reads as.

**A break in the protocol (35)**: devices of before are under keys of the week, and name their channels without a
workspace's tag. Every device and server updates together; the files and their history are not touched.

## Mended after a review of the whole afresh (2026-12-26)

- **The device's swarm slept only if every node on it let go**, and the hub told only the workspaces: with your
  settings' store on the one swarm (3a), or a join under way, a phone's swarm never slept in the background and its
  DHT node was not bound again on return. Now the hub tells your settings' store too, and the swarm sleeps once a
  node on it has let go and none has come back since: one that says neither (a join, a copy) keeps it neither way.
- **Your settings taken from another device got a key of their own**, a second swarm, and the carry of before 1040
  at the next start, so the code marked to go at 0.40 ran at every new sign-in. They are copied under the device's
  one key, as a workspace is.
- **A failed join or copy left its history folder apart** (0700), one for each try gone on with, each with the
  device's key file where keys are kept in files. Every failure clears up by the one routine.
- **A join was given up for good on any device's refusal.** While joining, anyone is answered, and the device's key
  is the same in every workspace, so someone taken out of this one who shares another could end the join. For good
  only on the word of the device that made the link; another's ends the try, and the join is gone on with.
- **A Kuraa of before, asking by the old name, was answered by the first workspace here whoever it was**, with a
  link and its hello. Answered now by the first workspace that would tell its key the workspace is held (a device on
  its records), as any ask is, and by none otherwise.
- A link that cannot be made on a connection (two folders of one workspace, or a workspace and its fork, both
  answering for one tag) is none, where it threw inside the connection's handler.
- **A removed device signed in again waited 40 seconds on a phone before it came back**, found by timing a trial
  that failed once in a full run. A fetch writes what it asks before the other end has let this device in, and the
  write is held until it does (0901); a device that was removed is never let in, and when its link closed the held
  write was not let go of. Node destroys such a stream all the same; Bare's (streamx) waits for the write, so the
  fetch never ended and the node closing waited its whole while for it (1035's limit), every time. The held write is
  let go of as the channel or the link closes, sending nothing. The trial's logs say when each line was said, and
  `KURAA_TRIALS_SHOW=<file>` keeps those of a trial that passed.

## Found by the trial on the owner's devices (2026-12-26)

The build installed on the owner's Mac and iPhone, on their real workspaces, the Mac's Kuraa data copied aside first.

- **The Mac**: its 8 workspaces and your settings carried to the device's one key in half a second, each opened and
  syncing, no one read as removed, the Keychain asked for nothing.
- **The iPhone carried only your settings at its first start; its six workspaces were passed over** until the next.
  An install or update gives an iPhone's app new folders; the list follows them before the hub reads it (0275), but
  each workspace's history follows only as the workspace opens (0700), after the carries. The carry read each folder
  by a pointer to where its history had been, could not, and left it, saying nothing. Every update on an iPhone was
  such a start. The hub now follows the moved folders before the device's carries run (`HubFolders.followMoved`).
- Not this record's, seen in the iPhone's log before and after: "the key store did not take … signing/…, kept in
  its file", hundreds of times a start (1,832 times in the log of before this build).

## Not decided

- Whether a workspace's primary device follows its owner's devices by itself, now that it names a device that lasts,
  or a policy that needs none (step 5).
  *Settled by [1053](1053-the-primary-device-passed-on-by-itself.md): the primary device names the next.*
- A device with no internet on a local network finds the others there by the workspace's secret still (the local
  network's key): one that missed two secrets is not found there until it has been online once.
  *Settled by [1056](1056-a-workspaces-secret-that-stays.md): no secret is missed, as none is made after the first.*
- A fork made in place keeps its folder's key, and asks a device first for the fork, then for the workspace it came
  from: with a device that holds both under one key, it has the fork's link alone.
  *Settled by [1069](1069-a-fork-is-a-workspace-of-its-own.md): a fork no longer asks for the workspace it came from.*
- **What a key that lasts gives away.** A device's key is its address on the network, and since stage a it never
  changes. Anyone who was ever in a workspace with a device knows that key, and can from then on, after being removed
  too, see when the device is online and from which IP address, whatever workspaces it holds; and with a workspace's
  id can ask the device whether it holds that workspace. Before, a removal changed the key the others were found
  under. Whether that is acceptable, or devices should be under a key for each person they sync with (many
  connections again), is the owner's to decide. *Decided by the owner (2026-12-26): accepted, with the cost said as
  it is here, the IP address included, and a later act kept open that gives a device a new key, for someone who
  needs to be rid of a person removed (Later).*
- Whether a second device of yours may add and remove devices, so that the one keeping your identity is not the only one
  that can. *Settled by [1041](1041-a-persons-key-and-three-acts.md): not now.*

## Later

- Two folders of one workspace on a device (a folder duplicated and opened as a device of its own), or a workspace
  and its fork, are under the device's one key and give the same tag: the first is answered for, the second syncs
  with no one and says nothing. One function to decide which key a folder gets, for every way in, with that check
  (the review of 26 December). Not built. (A fork has an ID, so a tag, of its own since
  [1069](1069-a-fork-is-a-workspace-of-its-own.md): what is left is two folders of one workspace.)
- A device removed while it had no link for a workspace, its connection held by another workspace, stays carried
  that workspace's sealed pack logs (ciphertext of later packs only) until the connection closes. Not built.
  *Settled by [0868](0868-sealed-packs-on-refs-of-their-own.md): no pack log is written any more.*
- Killed after a join finished and before it is listed, the folder is removed and joined again, which needs a
  member on though the device is in: with the journal.

- Step 1's rest, now that the folders of before are under the device's one key (3b). *Done here (step 3b).*
- One connection for TCP and the local network too, and the `also` tunnels deleted.
- The limits before a device is let in (what it may send, how many wait) counted for a connection, not for each
  workspace on it.

- From a review of the branch (2026-12-25), proposed and not built:
  - **One journal for a way in.** What is saved is seven notes (`vouch-answer.json`, `you.handed.json`,
    `you.taking.json`, `.joining-<id>`, `.joining-again.<hash>`, `device-key-out.json`, `device-before.json`), each
    gone on with by code of its own. One file for a way in under way (what was handed, which steps are done), and
    one function that goes on from it at each start and as the network or the other device returns, for words, a
    server's sign-in, a link, a copy and recovery. Decided by the owner (2026-12-26): yes, once what is built has
    been tried on devices and before the next release; the ways in moved over one at a time, each old note deleted
    as its way moves, recovery straight onto the journal. Not built.
  - **One channel for the connection itself**: *built*, in 3c, but for one part: "your key was removed" is still
    said by the workspace's link as it turns the device away, not on the connection's channel.
  - **The device's key referred to, not copied** into each workspace's `device.json` (decided by the owner,
    2026-12-26: with the journal, a folder reading the device's key itself); and the sharing kept by the hub and
    handed down, not in lists of the process.
  - **The order** (the owner, 2026-12-26): the trials made tests; what a trial on devices needs, put to the owner;
    a join gone on with shown; the tag from the secret; then the journal with the key referred to, all before the
    next release. The deletions of 3d: in this release too (the owner, later the same day).
- A join gone on with shown (the owner, 2026-12-26): where a join under way shows, as "Joining again…" with what it
  waits for; when it gives up, said once, with why and what to do. No new section or dialog. *Done: a greyed row in
  the workspaces' menu, where a copy under way shows, named for whose device made the link (a link does not say what
  its workspace is called), saying "Joining again…" and what the last try said it waits for; given up, a note says
  why and to ask for a new link, once (the hub lists both with its workspaces, to the owner; one given up is kept
  beside the folders for a week, so a Kuraa stopped before the page read it says it still).*
- An act that gives a device a new key of its own, for someone who needs to be rid of a person removed (what a key
  that lasts gives away, above).
- The trials of the audit (real hosts stopped after each write, with a server among them, on Node and on Bare) made
  tests of the repository. *Done: `dev/tests/trials/` (vitest's project `trials`, `pnpm exec vitest run --project
  trials`): a device back behind two removals, carried or not, with a server or only the server on; one device one
  row; a way in stopped after each step it writes. They found two older faults, mended with them: a join stopped between
  the folder taking the workspace's name and the list saying so left the workspace listed with "Its folder is gone"
  for good (now found again under its name, `foundByName`); and a device stopped as git wrote its index left the
  index's lock, and took in no change after (now taken away as the folder is held, like the branches' locks, but
  only where the Kuraa that last held the folder did not close: a person's own git may hold that lock for minutes).
  They are part of `pnpm test`, and so of Check's four parts on CI, in both of its variants; about eleven minutes
  here, three at once, and not timed on a runner, as nothing is pushed: at the first full run, if they make one part
  much the longest, they get a job of their own, run once. The rules they test are beside them
  (`dev/tests/trials/RULES.md`, the audit's "what must always be true"). The audit's notes (the rules, two maps of the code as it was, the history of reports
  with people named by their part, the conclusions and their disproof) are in
  [docs/spikes/join-leave-audit/](../spikes/join-leave-audit/README.md), which says which of its scripts the trials
  replaced.*
- **Before 1041 is built on it** (the owner, 2026-12-26): the transport half as it stands tried as a build that is
  not published, on copies of the owner's and Mateo's real state, with a server among them; and the trial on devices
  done once more on the whole before the release. What it needs is put to the owner first; nothing of theirs is
  touched without their word. *Done: tried on 26 December 2026, and released in 0.38.0.*
- The trial on a copy of real state: `dev/scripts/trial-on-copy/` (its README says how the copy is made and kept
  apart, and how the Keychain is asked). *Run on the owner's Mac (2026-12-26) on one workspace shared with a second person
  and two servers: carried to the device's one key, opened with its 7 devices and 2 servers read as in, no one read
  as removed; a server of the trial's joined by a link and was sent every device's sealed packs. Every connection
  beyond the computer was refused. Not yet: the owner's other workspaces, the second person's Mac, and two real
  devices meeting, which a copy cannot show. Its README says the rest, and what went wrong with the Keychain first.*
  *Done on 26 and 28 December 2026.*
- **A computer restored from a backup, or moved to a new one** (found by the trial on a copy, 2026-12-26; older
  than this record): the logs sealed packs travel in (hypercore's, in each repository's `kuraa/pack-logs`) carry a
  mark of the disk they were made on, and refuse to open from a copy ("Invalid device file, was modified"), as two
  copies of one log must never both write. A Mac restored by Time Machine or brought over by Migration Assistant is
  such a copy: its sealed packs would then go to no one and come from no one, said only in the log. To decide: that
  device's logs begun anew under a key of their own as the mark is found wrong, and said in Health. Not built.
  *Settled by [0868](0868-sealed-packs-on-refs-of-their-own.md): work travels on chains, which open from any copy.*
- **No merge and no release** (the owner, 2026-12-26) until the trials have run as tests against the branch, and the
  owner's and Mateo's devices have been carried once from a copy of their real state, with a server among them.
  *Done: the trials ran, and it is released in 0.38.0.*
