---
status: decided
area: people
changes: [0073, 0778, 0916, 0938, 1029, 1030, 1040]
---
# 1041 · A person's key, and three acts: a device joins a person, a person or a server joins a workspace

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1052](1052-a-persons-devices-are-the-persons-to-say.md), [1056](1056-a-workspaces-secret-that-stays.md) and [1058](1058-what-only-fraud-asked-for-taken-out.md).
<!-- /made -->

**Status: decided by the owner (2026-12-26), as relayed from the review of 1040; written for the owner to read before
any of it is built. Amended the same day after a review by reading (who makes the key where a server keeps the
identity, recovery, the time before every person has a key): decision 1's second half, 2a, 4 and 8 below, and the
owner's answers the same day (the wait for a device signed in through a server; every device of yours opening every
workspace of yours). Nothing built.**

Builds [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md)'s step 4 (one group of devices for each
person), and changes how it is reached: by a key of the person's, which that record did not have.

## What is wrong

A workspace's policy names people. Everything beneath it still names devices, one workspace at a time:

- each device says in each workspace which signing key it writes with, and its person's identity vouches for it there;
- a workspace's secret is sealed in each removal to every device left in, one by one, and a sealed space's keys to
  every device of every reader, at every epoch;
- a device new to its person can open none of it. In each workspace a device that is in, and online, has to seal the
  secret and the keys to it or hand them to it. Until then it is "added, and it has nothing", and what was built for
  that case is most of what fails in use: the hand of a secret between your devices, the secret of before
  ([0916](0916-the-removal-carries-the-secret.md)), your settings' second copy of each workspace's secret
  ([1029](1029-a-workspaces-new-secret-from-your-list.md), [1030](1030-a-claim-of-yours-stays-in-your-list.md)),
  Reconnect…;
- your settings are a workspace with a membership of its own, joined apart.

So a device added is joined once for its person and then once more for each workspace, by other devices, later.

## The decision

1. **A person has a sealing key.** An X-Wing key pair of the person's, apart from the identity's signing key, which
   stays in one place, read by no host and confirmed before it signs
   ([0702](0702-one-holder-and-devices.md), [0454](0454-one-place-holds-your-identity.md),
   [0578](0578-you-confirm-it-is-you-before-your-identity-signs.md)). Its public half is in the person's statement,
   put there by the holder as it next signs; nothing is sealed to a key the statement does not name. Its secret half
   is sealed to each of the person's devices, to the device's own X-Wing key, **by any device of the person's that
   has it**, by itself, as it reads a statement naming a device that has none yet: sealing it needs the key and the
   statement, not the identity. Where the holder is a device, that is the holder, in the act that adds the device,
   and the new device has everything at once. Where a server keeps the identity
   ([0611](0611-server-held-identities.md)) the server signs the statement and holds no sealing key (decision 3), so a
   device signed in through it **waits until any other device of the person's has been on once since** (the owner,
   2026-12-26: the wait, not a server that can read). The two need not be on together: the key sealed to the new
   device is a record like any other, carried by the workspaces' devices and servers, which cannot open it, and it
   waits there to be taken. Once for each new device; and again only when a device of theirs is removed and the
   person's key is made anew. Meanwhile the device says, where a workspace not ready shows: *Waiting for another of
   your devices to be online once, or for your recovery key.* What is left is one device, lost, or the others off for
   good: there the recovery key is the way in (below). That is what such a device does today for each workspace; here
   it is once, for the person.
   The key is made where the identity's key is: on the device that holds it, as it next signs (in its file, at once;
   in the key store, in the person's next act there, 0578), since only that device names it and another making it
   first would gain nothing. Where a server keeps the identity, by the first device of the person's that signs in or
   acts there with this version, which offers it for the server to name. Two that make one apart: the one the
   statement names is the key; the other is dropped, nothing having been sealed to it.
   (As built, 2026-12-26: the record first said "the first device of the person's that runs this version" for both.)
   **Which statement counts**: one under the identity's key now, or under a key it moved from since its last
   recovery, the later key's first, then the higher number. One under a key of before a recovery counts no more:
   whoever took the identity may hold that key still.
   **What the statement is**: `kuraa-person-key`, the identity, the X-Wing key and a number, signed by the identity's
   key in any act, as a device's X-Wing key is named. Unlike that one it carries no device's word: a fault in the host
   of the device holding the identity, in an act the person confirms, could name a key of its own choosing, and be
   sealed what is sealed for the person from then on. That host reads every workspace open there already; what it
   would gain is the workspaces that device holds no copy of, and going on after it is mended. For the audit of step 5.
   **Where the secret half is**: read by the host (to seal it to the next device), as your settings' key is, and kept
   as a device's own keys are (the key store, where there is one: `person-key/…`). Held by the signer alone, the host
   never reading it, would need the signers to seal one held key to another: later, if the audit asks for it.
   **And to the recovery key**: the person's key is sealed to the recovery key's X-Wing key as well (the one the
   readers' lockboxes are sealed to today), and sealed again when the recovery key is made anew. Someone recovering
   with no device left opens the person's key with it, and so everything.
2. **What is sealed for a person is sealed to that key, once.** A workspace's secret in a removal, a sealed space's
   keys at each epoch, a private file ([0938](0938-private-files-sealed-in-an-unsealed-workspace.md)). A device new
   to its person opens all that is already in the records with the one key it was given. No device of any workspace
   need be online for it, and nothing is handed.
   **A person with no key that counts in a workspace** is sealed to by each of their devices' own keys there, as
   before this record, until one does (amended 2026-12-26, after the fifth review: as first built they were sealed
   nothing, and a person whose holder had not yet named a key opened nothing written after a removal, with nothing
   said). That is a person whose identity has named none yet, and one whose statement leaves in a key the workspace
   knows revoked (decision 6).
   **Which is the rule and which the exception**: the person's key is the rule; a device's own key is what a workspace
   falls back to while a person's key does not count there, and what a server's device is always sealed by. The two
   stay side by side for good, the price of no one being locked out while the holder is away. A person whose key is
   owing (a device removed, the holder not yet on to name the new one) is told nothing by the app today: for the
   owner, with the ask after an update (Not decided).
   **A person with no key yet, or a new one** (2a): whoever is in a workspace and holds its secret and its spaces'
   keys seals them to a person's key as it first appears in their statement, or changes. One mechanism for three
   cases: a person whose devices have not run this version yet, a person who removed a device (decision 6), and a
   recovery key made anew. So the sealing to devices one by one is not kept beside it for the time of the change: a
   person whose devices are all off through the change, in a workspace where someone is removed meanwhile, opens what
   is written after only once a device of theirs has been on (their key made and named) and then a device in the
   workspace has. Their devices keep what they could open before.
3. **Servers and server devices are not given it.** A server is in a workspace by its own key, and is sealed to by
   that key, as now. A server device (a person's seat on a server, [0713](0713-a-device-stated-once-and-bound-by-number-server-devices.md),
   [0781](0781-a-server-devices-own-keys.md)) is sealed to by its own keys too: a person's key there would let that
   server's operator read every workspace of the person, not only those kept on that server. So there are two kinds
   of recipient, people and servers; and a server that keeps a person's identity
   ([0611](0611-server-held-identities.md)) signs for them as now and holds no sealing key of theirs. That it holds
   none is the server's good conduct, not something a device can check: with the identity's key unlocked it could
   name a key of its own, quietly, as 0611 says it could vouch for a device of its own. A key named among a person's
   devices in Settings ([0550](0550-a-browser-named-in-its-vouch.md)) is sealed to by its own key too: no record tells
   it from a server's device made before the statement said which server, and it waits for nothing. That is not how
   devices are ordinarily named: each says its own name in its binding, and Settings offers to name only a key no
   device has named. On the owner's Mac, 26 December, of 45 keys vouched for in 23 workspaces' records none is named
   without a server, and one with.
4. **Three acts, and no others.**
   - *A device joins a person*: the holder states the device, and seals the person's key to it. Signing in, adding a
     device and recovery are this one act.
   - *A person joins a workspace*: by a link or by being added. Their devices are in, all of them, by the person's
     statement, which names each device's keys (the network's, the sealing, the one it writes with). The statement
     itself travels in each workspace's records, the same bytes in each, carried by any device that has it, as key
     events do: so every other person's device can let a new device in and turn a removed one away, and a removal
     reaches each workspace so. Nothing else is said for a device in a workspace.
   - *A server joins a workspace*: by its own key.
   Beside them, and not membership: *a device takes a copy* of a workspace its person is in (its folder, its history
   fetched). A device may hold no copy of a workspace; it is in all the same.
   **Every device of a person's opens every workspace of theirs** (accepted by the owner, 2026-12-26), the notes app
   and a phone holding one copy among them. A device that should open less would be a person of its own.
   **So a lost or stolen device reaches every workspace of its person's**, those it never held a copy of among them:
   it is in each by the statement, and the person's key it holds opens what is sealed for them there. It reaches them
   until its removal does: at once in the workspaces open on the device that removes it, and in each other workspace
   as soon as any device of the person's that has heard of the removal is next on with that workspace open. What is
   written in a workspace before that, it can read.
5. **Removing one device of someone's from one workspace only goes.** A feature deleted. A person removes a device
   of theirs, everywhere; or a workspace takes the person out. (1040's step 4 said so; said again here as what it is.)
6. **Removing a device of yours** gives you a new sealing key, sealed to the devices left and said in your statement;
   each workspace's secret and each sealed space's keys are then made anew towards it by whoever is in each, as they
   are today towards the devices left. The time in which the device removed can still read what is written is what it
   is today. A device that kept the key of before opens what was sealed to it before: no worse than a device's own key
   today.
   **The new key says which keys it is made without** (amended 2026-12-26, after the fifth review and the audit of
   step 4): the statement lists the person's revoked signing keys, under the identity's signature. No device seals the
   key to one of them, whatever a workspace's records say yet; and in a workspace that knows a key of theirs revoked
   which their statement leaves in, the statement names no key, and they are sealed to by each remaining device's own
   key until one made without it comes. So neither order of arrival, the removal first or the new statement first,
   gives the device removed the new key or what is sealed after its removal. As first built both did: a workspace
   that had the new statement before the revocation sealed the new key to the device removed, and one that had the
   revocation first sealed its new secret to the key of before.
7. **The journal of a way in** (1040, Later) is written once, on this: an entry for each of the three acts, and the
   steps of a device's copy. With it a folder reads the device's key itself, not a copy of it (1040's fourth decision).
8. **One release, one number**: protocol 35 with this (35 has not been released, so there is no 36), so that real
   devices cross one break and one carry. The carry, on a person's first device to run it, makes the person's key and
   asks the holder to name it; each device of theirs is sealed it as decision 1 says; and each workspace's secret and
   sealed spaces are sealed towards people's keys as 2a says.

## What it lets go, and what it adds

Counted from reading, not from a deletion tried. To go: the sealing to each device, one by one (`spaceKeyring.ts`,
`spaceKeys.ts`, `workspaceSecret.ts`); the hand of a secret between your own devices; the secret of before; your
settings' second copy of secrets (1029, 1030); what a device says and is vouched for in each workspace
(`keyRecords.ts`, the device's half of `welcomes.ts` and `admission.ts`); a key dropped from one workspace
(`policy.out.keys`, `device-key-out.json`); a device in already let in by a link
(0883); your settings joined apart. To come: the person's key
(made, sealed to each device, made anew on a removal), its place in the statement, the carry, the journal.

**A condition** (the owner): the aim is fewer lines and fewer notes on disk. The count is kept as it is built,
against `130084cf7`: there, `core/host/src` is 397 files and 106,993 lines. If the person's key with the three acts
does not end below where it began, the building stops and the owner is told before it goes on.

## Steps

Each marked as it is built. The trials (`dev/tests/trials/`) are its tests from the start.

1. The person's key: made at the holder, in the statement, sealed to each device as it is added; a device opens it.
   *Built for a device that holds the identity* (`peers/personKey.ts`; records `person-key`, the statement, and
   `person-key-for`, the key sealed to one device or to the backup key's half, by any device of the person's that has
   it; a server's device sealed nothing): named as the identity next signs, said in each workspace, taken by a device
   as the workspace has it sealed to it, sealed on as records of whose a device is are taken. Its test runs two real
   devices, the second holding no identity. *And where a server keeps the identity*: a device signing in offers a key
   made for that offer, the server names it where the identity has none named (or names again the one it has, under
   the identity's key now) and keeps the statement alone; the device keeps the key only once the answer names it.
   Not built yet: the key made anew (decision 6, with step 2); a recovery opening it with the recovery key (with
   step 2, when there is something to open).
2. Sealing to people: a workspace's secret in a removal, a sealed space's keys, private files; servers and server
   devices by their own keys. The carry. *Built, but for what is listed last*:
   - A sealed space's key (a private file's space among them) is sealed once for each reader, to the person's key
     (`Sealing.seals`, `spaceKeyring.ts`); what was sealed to each device, or to a backup key, before still opens and
     is not made anew for it, only sealed to the person's key too by any reader's device (`sealToNamed`); a device
     removed, or a key made anew, is none of those, so the next sealing is under a new epoch.
   - A workspace's secret in a removal is sealed once for each person in, and to a server by its own key
     (`workspaceSecret.ts`). 2a for it is a record, `secret-for`: the secret that counts sealed to a person's key the
     removal was not sealed to, by any device in that holds it, one from each person's devices for each such key (so
     no one writes over another's); whoever opens it checks it against the hash that counts.
   - Decision 6: removing a device of yours (`person.ts`, `revokeKey`, the identity's key in hand for it) makes your
     key anew and names it; a device keeps the keys it had before beside the one now (`person-key-before-….json`),
     which open what was sealed to them.
   - Recovery: the key the person had is opened with the backup key's X-Wing half from what a workspace has sealed
     to it, and kept as one of before (`PeerNode.reopenWith`); the recovery names a new one. The keyring's own
     recovery (`recover`: each space's latest keys opened with the backup key and sealed for the device) is deleted.
     So that this works, each key keeps a record of its own for each recipient (a new key's record does not take the
     place of the one before's), and the one sealed to the backup key's half is taken from a device once the
     person's too, as after a recovery with no device left every device that could have made it is one of those.
     For the audit of step 5: such a device, cut since, can write a later record of the same key over it, and so keep
     a later recovery from opening what was sealed until then.
   - **Which of a person's devices runs on a server is said in its statement** (`server`, the server's key, 0702's
     field: `serverDevice.ts`), from now on as a server is made one of your devices. Until now it was said only where
     a key was named afterwards, so nothing signed told the others; they go by it to seal such a device what is for
     it by its own key and never the person's (decision 3). Server devices made before carry statements that do
     not say it. *Closed in step 4*: the others go by whether the identity named the key among its person's devices
     at all (`keyName`, inside what the identity signed), which it has done for a server's device since 0702 and
     otherwise only for a browser's key; so a server device of before is sealed by its own key as ever, and never
     the person's. Nothing is asked of the holder for it (its signer would sign a statement for a key not its own
     only in the act that makes the server a device of yours).
   - No carry file of its own: the person's key is made and named as a device with the identity starts or next acts,
     and the sealing towards people's keys is what every device does from then on (2a), for a workspace from before
     as for a new one.
   - Where a server keeps the identity, the device asking for a removal offers a key with the act, and the server
     names it anew as it signs the removal, keeping the statement alone (`Accounts.act`).
   - What a device waiting for its person's key says in the app (decision 1's line): built in step 4.
3. What step 2 makes needless taken away: the hand between your own devices, the secret of before, the settings'
   second copy. *Built in part*: a device in no longer hands another the workspace's secret over their connection
   (the `secret` message, `handSecret`): a person in opens it with their own key, from the removal or from what a
   device in sealed since (2a). Left for step 4, as they turn on a device being in by its person's statement: your
   settings' second copy of each workspace's secret, which another device of yours hands this one with what it knows
   (1025, 1029, 1030: `handedOn`), and with it the secret of before (`kuraa.secretbefore`), which only that reads.
4. The three acts on the journal; a workspace reads a person's devices from the statement alone; what a device says
   in each workspace, and a device's removal from one workspace, taken away; the folder reads the device's key. And
   a device says whether it holds a workspace only to who may ask (1040's step 6): a device the statement names, or
   one showing a link. *Built in part*:
   - **A person's devices said in every workspace a device of theirs holds.** A device's binding to the key it writes
     with (`signs`) is that key's own signature over the device, so another device carries it as it is: the record
     names the device it is of (`device`), and counts as that device's. Each device of a person's says, in every
     workspace open on it, what its other workspaces have of that person's devices (the binding, the statement, the
     X-Wing key as named, the identity's log), as any of them hears of one (`carryDevices`, `KeyRecords.carry`). So a
     device is in a workspace it has no copy of, and is heard there by its key alone, with no secret to show. A key of
     theirs revoked in one workspace is revoked in the others by the same carry, with the commits the carrying device
     has there, and nothing of a revoked key is carried: before, only the device holding the identity said a
     revocation in the person's other workspaces. Only what is numbered (0713) is carried, and only a binding that
     names its device: a device under its one key (1040) says its own so, in each workspace (said again once, where
     its latest does not), and a key a folder had of its own before, or has still (a device not yet updated), is that
     folder's alone and is carried nowhere. Of the devices bound to one signing key, the one bound last.
   - **Removing one device from one workspace only, gone** (decision 5). A device is removed by its own person, where
     their identity is, and so from every workspace; anyone else's is refused, in the app (no **Block…** beside
     someone else's computer), over the route and from the command line (`remove-device` deleted; `person revoke`
     stays). Where the identity is on another device, the removal is refused and says so, where before the key was
     dropped from that workspace alone. A server's key is still dropped (`drop`: Block access), and a drop made before
     still counts.
   - **What a device waiting for its person's key says**: "Waiting for another of your devices to be online once, or
     for your recovery key.", among the sync light's lines, at once (`ownKeyAwaited`, `kuraa.sync-state` 1.3).
   - **A device says whether it holds a workspace only to who may ask** (1040's sixth decision). On a connection, an
     ask by a workspace's tag is answered yes only to a device in it as the records say, or one that shows the
     workspace's secret (its records may not have come yet: a device of yours just signed in, a copy made from your
     list, someone just let in), its key of before, or an invite link a member signed that lets someone in (checked
     as a join's is, nothing used up); the ask carries what it shows. No one is told no: an ask for a workspace not
     held here, and one from a key that may not ask, are both met with silence, and an ask not answered in ten seconds
     counts as no for the asker. A device joining answers anyone, knowing no one yet.
     A key the records have as removed is answered every time, not once, so that it is told it is out however often
     it connects (what it asks by, it knew already): confirmed by the owner, 2026-12-26. And the name a Kuraa
     of before 1040 opens is still answered by the first workspace here, to say why the two do not sync (a
     `TRANSITION(1040)`, to go at 0.40).
   - **Mended after the fifth review and an audit of this step** (2026-12-26):
     a binding that names its device carries the device's own signature beside the signing key's (by the key's
     alone, any member bound someone's device to a key of their own making, the device was no one's from then on,
     and its person's other devices carried the forgery to their other workspaces); only keys and revocations that
     count are carried; a revocation is carried into a workspace only once the device holds it (its cutoff would void
     what the key did there); the person's key named without the keys revoked (decision 6); a key made to be named
     is kept apart until a statement names it, and every key offered to a server is kept until an answer settles one
     (a lost answer left the identity naming a key no device held; a removal stopped between keeping the new key and
     naming it left the removed device with the person's key); a key owed (a revoked key the statement leaves in) is
     made at the holder's next naming; what is sealed for a person is kept one from each device that made it, counted
     only from a device now theirs, never taken from a server's device, and taken only where it says a key or secret
     that exists (a removed device replaced the seal a recovery needs with junk, and any member could fill every
     device's records); a removal refused leaves nothing retired.
     And after the sixth review: a person's key is named for one workspace at a time (two starting together each
     named a key, and the one named last was let go of); every revocation by the identity that counts makes a
     statement owe, vouched for in that workspace or not; a server names a key without only the keys whose
     revocation by the identity a device shows it, signed; past 256 revoked keys the key is not named anew, and says
     so, where the list was cut short without a word.
   - **Mended after a review of the whole afresh** (2026-12-26, of the branch with 1040's 3d gone):
     a server keeping an identity stated its own device for that person as an ordinary device, so any device of
     theirs sealed their own key to a key whose secret half the server's operator holds (decision 3 broken). Now a
     server names a person's key *without* its own device for them, always, and a key still the person's that their
     statement is made without is sealed to by its own key: one signed fact, there before the key is sealed to
     anyone; and the device's statement says what it is (its key name, the server's). "Sealed to by its own key" is
     one function now (`sealedByOwn`, who.ts), where it was written in four places. Where a server keeps the
     identity, a device signed in before says "Sign in again to finish updating your devices." (Settings › You, and
     the sync light), as the server names a key only with your passkey; it waited for "the device that keeps your
     identity", of which there is none. (A key the statement is made without is not thereby removed: the
     revocation says that. The server's own device never had the person's key, so its removal need make none anew;
     it does all the same, as any removal does.) A server is shown the revocations a device's workspaces hold, each with the
     identity's word (`revoked-seen.json` keeps the proof), at sign-in and with a removal: it was shown only those
     the device's own identity file had, and left every other revoked key in for good. A removal whose revocation
     was kept and whose naming then failed says the device is removed and the key owed, not "your identity key is
     on another device"; any other failure is said as it is. The key of before is kept before the new one takes its
     place. The waiting line is cleared where the statement stops counting. **Confirm…** says so when the naming
     failed.
   - **Left, and why.** *The journal, with the folder reading the device's key itself*: the owner's order
     (1040, Later, 2026-12-26) puts it after what is built has run on devices, the ways in moved over one at a time;
     so after step 5's trial, before the release. *Your settings' second copy of each workspace's secret* (1029,
     1030: `handedOn`, `kuraa.secretbefore`) and your settings joined apart: with a device in by its person's
     statement, heard by its key and opening the secret with its person's key, nothing here needs them; they are
     among the ways out of 1040's 3d, gone in this release (the owner, 2026-12-26; 1040, 3d says what of each went
     and what stays: the entry's own secret, which a copy made from your list begins by, and two guards that only read).
     *What a device says for itself in each workspace* stays: it is the same statement the others carry.
5. An audit of its own, and the trial on the owner's and Mateo's devices done once on the whole, before the release.
   Not done.

## Not decided

- What a reader who was removed and holds a person's key of before can still open in a workspace that nobody has
  opened since: as today, until someone in it is online; whether that needs saying in the app.
  *Settled by [1058](1058-what-only-fraud-asked-for-taken-out.md): no removal makes the key anew.*
- Where the person's key is kept on a device: with the device's own keys (the key store), unless the audit says
  otherwise. *Settled: with the device's own keys.*
- **Whether the app asks once, after the update, on the device that holds your identity.** *Decided by the owner
  (2026-12-26): yes, and built.* Where the key store keeps the identity and your own key is still to be named (none
  named that counts, or one owed after a removal), Settings › You says "Confirm it is you to finish updating your
  devices." with **Confirm…**, an act of its own that names the key (`keyToConfirm`, `PERSON.confirmKey`). And the
  sync light says what waits, in each workspace where your key is not named: on that device, "Confirm it is you under
  Settings › You to finish updating your devices."; on your others, "Waiting for the device that keeps your identity
  to be opened once." (`ownKeyOwed`, `kuraa.sync-state` 1.4). Until then you are sealed to by each device's own key
  (decision 2, as amended), so nothing is lost by waiting.
- **Whether `kuraa-person-key` is signed only in the acts that need it** (first naming, removing a device, a
  recovery, a move). Today any act signs it, so that the holder names a key at its next act whatever that is; tied to
  four acts, a person who only ever renames would never have one. Left as it is unless the ask above is built, which
  would be the act for it.

- **After a recovery with no device left, the key of before opened only for half an hour** (the backup key's half
  was held in memory for 30 minutes of the one process that recovered). *Decided by the owner (2026-12-26: "do what
  you recommend", "prefer simplicity and coherence"), and built:* the X-Wing half a recovery was made with is kept
  beside the person's keys, as a key of before is (`person-backup-….json`), and each workspace tries it as its
  records come. No window, and nothing to track; it goes with the device's keys when they do (deleteKeys). It opens
  only keys of before that recovery: a recovery rotates to a new recovery key and names that one's backup key
  (person.ts, recoverPerson: `rotate(…, backupOf(nextRecovery))`), and a person's key is sealed to the half named
  now (keyRecords.ts, passPersonKey: `backupXwingOf`), so nothing made after the recovery is sealed to the half kept.
- **A device dropped from one workspace before this version** (Block…, which is gone: decision 5) and never removed
  by its person. *Decided by the owner (same day, same words):* the rule stays the one rule, a person's devices are
  those their identity says, in every workspace of theirs. An old drop stops that device writing there, as it did;
  it reads what is sealed to its person until its person removes it, or the workspace removes the person. No rule
  of its own for it, and nothing built.
- A removal signed by a server whose answer is lost: the server has forgotten the device and named the new key, and
  the device asking holds neither. It still lists the device, and removing it again does both again. Not mended.
  *Settled by [1058](1058-what-only-fraud-asked-for-taken-out.md): a removal names no new key.*
- A recovery names the key more than once (at once, then as the keys it dropped are revoked): each naming begins a
  new epoch in every sealed space. It settles; it is churn. Not mended.
  *Settled by [1058](1058-what-only-fraud-asked-for-taken-out.md): a recovery names the same key again.*
## Later

- **A policy that needs no single confirming device** ([1021](1021-the-writer-is-the-device-its-owner-says.md): the
  primary device, which alone settles the order of changes). With a device's key lasting (1040) and a person's
  devices one group (this record), what is left of "only one device can" is the device keeping your identity and the
  workspace's primary device. To look at once this has run on devices (the owner, 2026-12-26: under Later).

- **Any device of yours asking the holder to sign** (the narrow form of "any device may add a device"): the holder's
  signing asked for over the link from any device of yours, with you present (0578), and no second signer. To build
  only if waiting for the holder proves a nuisance in use. Not built now (the owner, 2026-12-26): the one keeping
  your identity stays the only signer of your devices, and the recovery key covers its loss. A second signer would
  bring back, for each person, the question of which of two changes made apart goes first, which the primary device
  ([1021](1021-the-writer-is-the-device-its-owner-says.md)) was audited nine times over. *Known limit.*
