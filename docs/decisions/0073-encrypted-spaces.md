---
status: done
area: people
---
# 0073 · Sealed spaces: kept and passed on by devices that cannot read them

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0709](0709-a-servers-keys-open-only-while-you-are-there.md), [0710](0710-work-on-your-server-runs-to-its-end.md), [0743](0743-the-keys-in-a-signer-of-their-own.md), [0755](0755-sealed-to-devices-against-a-quantum-computer.md), [0756](0756-past-versions-of-large-files-fetched-when-opened.md), [0757](0757-the-workspaces-own-history-sealed.md), [0769](0769-packs-that-leave-past-versions-out.md), [0777](0777-a-readers-key-carried-once-its-x-wing-key-is-named.md), [0778](0778-every-workspace-sealed-without-asking.md), [0829](0829-carrying-apart-from-past-versions.md), [0859](0859-a-rotated-key-packs-in-a-new-log.md), [0868](0868-sealed-packs-on-refs-of-their-own.md), [0914](0914-a-workspace-unsealed-by-its-owners-choice.md), [0938](0938-private-files-sealed-in-an-unsealed-workspace.md), [0954](0954-end-to-end-encrypted-said-not-sealed.md), [1014](1014-a-line-earns-its-place.md), [1040](1040-readers-a-beginning-named-given-nothing-unagreed.md) and [1041](1041-a-persons-key-and-three-acts.md).
<!-- /made -->

**Status: in progress (step 0 built); amended 2026-12-13 after [0702](0702-one-holder-and-devices.md), its questions decided by the
owner the same day (*Decided*): sealing universal, not a workspace's option. Its keys came with 0702's break (step 0),
and [0709](0709-a-servers-keys-open-only-while-you-are-there.md) and [0710](0710-work-on-your-server-runs-to-its-end.md)
built part of a server that is your device reading only while you are there ahead of it; nothing is sealed yet. Its
plan was made specific, and the questions it left open decided, the same day (*Decided*, 9 to 14; *Order of work*).** It adds to
[0066](0066-permissions-without-a-centre.md) (spaces) and [0072](0072-ranks-devices-and-changes-not-kept.md). Once
built, it replaces [0110](0110-the-owner-reads-everything.md) (the owner and the workspace's servers read every space)
and [0687](0687-new-private-file.md)'s owner reading Only-you files: the owner reads what they are a reader of, unless
the workspace's rule says the owner reads everything, and a server reads nothing but the policy, unless a person made
it one of their devices, and then only while that person is signed in. It rests on 0702: only a person's holder says
which devices are theirs, and it narrows 0702's trust in a server that is your device to the time you are there.

## What was asked

The first version was written after a review that found spaces were the right boundary for reading, and that
encrypting files inside one shared repository was not (0066, *Why not encrypt files inside one repository*). Its only
aim was to let servers hold spaces they do not read.

0702 then left trust in content with the owner, on purpose, and named encryption as the way to remove it. The owner
asked: *"I'm interested in thinking through a model of storage and sync level encryption for spaces. This would remove
the trust needed for the owner and the delegated server."* Then: *"Would this same encryption mechanism allow for every
device to be a keeper of spaces they don't access?"*, and *"Could the base repo (not just audience specific spaces) be
encrypted in this way to prevent a server from reading anything?"* Then: *"write it up as an amended 0073."* Asked
the four questions the amended record left open, the owner decided them (*Decided*, below). Then: *"Should encryption be
introduced as a workspace option, rather than as a universal fact?"*, and, told why not (*Universal, not an option*):
*"yes, record universal sealing in 0073."* Then: *"I want to start building the encryption, sealed spaces, and carrier
protocols. … investigate what will be needed for that work. Outline a specific plan"*; and, on the recommendations made
for each question still open: *"yes, record all of these recommendations and start step 0."* What follows is the record
as amended.

## What it is for

There are two trusts in content today (0702, *Trust in content*), and this answers both of them for reading:

- **The servers'.** A space is sent only to its readers' devices, so a server that is always on (a relay, a backup, the
  online copy, [0039](0039-online-copy.md)) can carry a private space only by reading it. 0110 made every workspace
  server a reader for that reason.
- **The owner's.** 0110 has the owner read every space, partly so that the owner's devices carry everything between
  readers who are never online at the same time. Every space is sealed for its readers alone, the owner among them
  only where its audience names them. Only-you files mean only you, which 0702's *individuals decide about their own
  data* asks for.

It does not answer governing. The owner still admits and removes people, chooses servers and makes admins. What is left
to trust in an owner is availability: they may remove you or stop keeping the workspace, but they cannot read what is
not shared with them. Ownerless workspaces stay unpursued (0702).

It is not a second boundary for reading. Spaces remain the boundary. Encryption makes that boundary hold wherever a
space passes through, or rests on, a device that does not read it.

## Sealed where it leaves its readers

Readers keep plain git on their own devices (`refs/spaces/<id>/…`, `spaces.ts`). Merging, the write gate, live rooms
and `kuraa-pack` between readers stay as they are, and the link between devices is already encrypted end to end. A
space is sealed only where it leaves its readers: in transit to, and at rest on, a device or server that does not read
it.

Each git object is not encrypted on its own. That would leave whoever holds them no deltas, diffs, merges or
collection, and git as it is could not be used. Sealing whole bundles is what git-remote-gcrypt does, and it leaves git
untouched.

### Universal, not an option

Every workspace is sealed; no workspace chooses to be kept readable by its servers.

- **One way to sync and keep.** An option would make every feature work, and be tested, both sealed and plain: rooms,
  publishing, joining, backups, carrying. The bugs would hide in whichever is used less.
- **An option would be the owner's**, and a workspace kept readable by its servers is 0110 again: the trust this record
  removes, chosen for everyone by one person.
- **It costs less than it seems.** Readers sync plain git among themselves; sealing happens only where content reaches
  a device that does not read it. A server that is a person's device reads for them while they are signed in. Someone
  alone with their own server makes it their device and has today's server back, for everything they read, while they
  are there: publishing, running work, browsers. While they are away it carries (*A server that is your device reads
  only while you are there*). What sealing takes is a server reading what no one gave it, or when no one is there.

What a workspace does choose is **who reads**, not whether it is sealed: *the owner reads everything* is a rule of the
workspace's (*Decided*), an audience rule, with nothing different in how anything is sealed or carried.

There is an option of a kind while it comes in: each workspace is sealed from when its owner's device marks it so (the
sealed marker, *Decided*, 15). That is a way of moving, not a mode kept: the code of the way before goes once the owner's
own workspaces carry the marker. *Since [0778](0778-every-workspace-sealed-without-asking.md), no owner is asked: a new
workspace is sealed from its start, and one made before is sealed by its owner's device as it opens (a carry, until
0.33, when the way before goes).*

## Keys

- **Each device has an encryption key.** It is an X25519 key of its own, made on the device and signed by the device's
  signing key, and it is named in the statement that makes the device its person's (0702, *The break*, step 3). The
  first version converted the signing key instead (Ed25519 to X25519). A separate key keeps signing and opening apart,
  and lets one change without the other. *Built:* it is the device's box key (`boxKey.ts`, kept in the key store), which
  the identity's statement for the device names (`kuraa-device-2`), and from which `who.ts` says where to seal for each
  device: the box its person's latest statement names, never one a device states itself.
  - **It came with 0702's break, as a convenience.** The break has every holder vouch anew for every device, so
    the field costs nothing there. Added later it would be a field and a protocol bump, as 0550's `keyName` was, not
    a break: an older device drops what it cannot read and sees less, never more.
- **Each person has a backup key, derived from their recovery key.** It is an X25519 key derived from the recovery
  key (HKDF, with a label of its own), so there is nothing more to save: whoever has the recovery key has the backup
  key, an account's too, whose recovery key is made in its person's browser and kept by them outside Kuraa (0702,
  *Decided after the steps*, 3), so the server can open neither.
  Spaces are sealed for it as for a device. So someone who loses every device gets their spaces back when they
  recover, not only their identity. Sealing for the recovery key itself would reveal its public half, which must stay
  unrevealed until it is used (pre-rotation, 0066); a derived key reveals nothing of it. Its public half is named in
  the rotation that makes the recovery key, which only the moment that key is in hand can do: at 0702's break, as
  each identity rotates once, and at every recovery after. Later, it would need everyone to give their recovery key
  again. *Built* (`backupKey.ts`; HKDF, `kuraa-backup-key`): named at inception and at each recovery, in the app and in
  a browser making an account; nothing seals for it, or opens with it, yet.
- **Each space has a key, by epoch.** The first epoch's key is made with the space. Each later epoch's key seals the
  epoch before it, so whoever holds the current key can open the whole history. A new reader is given one key, not one
  per past epoch. Keybase's per-team keys are chained the same way.
- **Lockboxes.** Each epoch's key is sealed (libsodium's sealed box) once for the encryption key of every device of
  every reader, and for each reader's backup key. Each sealed copy is a lockbox record (`{space, epoch, for, sealed}`),
  signed by the device that made it. Readers' devices pass lockboxes on among themselves. A carrier (below) needs none.
  Each says how it is sealed, so that a seal against a quantum computer can come beside it without a break (*Decided*,
  9).
- **A new epoch before the next sealing, not at the moment of a removal.** No device seals under an epoch whose
  lockboxes include a key that no longer reads: a reader taken out of the audience or the workspace, or one of a
  reader's devices revoked. Before sealing, it makes the next epoch and its lockboxes. What was sealed before stays
  open to whoever held its key, as what was read cannot be unread. If two readers make the next epoch at once, both
  keys count, and what either sealed opens.
- **Established primitives, Kuraa's arrangement.** Packs are sealed with XChaCha20-Poly1305 and lockboxes with sealed
  boxes (`sodium-native`, `sodium-universal`, already in use). MLS (RFC 9420), which 0702 named, was considered and set
  aside. It is built for forward secrecy over a stream of messages, but here new readers must open old history and a
  fresh copy must open everything. Its tree makes a removal cheaper than a key sealed for each device, which matters
  only for spaces far larger than a workspace's. It decides nothing about who may be sealed for, which is the hard part
  here (below).

## Who seals: readers only

The policy says who may read a space. Sealing its key for someone is a separate act, and only a reader's device does
it. That device acts only on its own person's word (0702, principle 5), or on a change to the audience signed by
someone who already reads the space. Any other widening of an audience is a proposal, shown to the space's readers, and
nothing is sealed until one of them agrees.

So the owner, and any admin:

| Tries to | Result |
|---|---|
| Add themselves to a space's audience | A proposal to its readers; no key without a reader's yes. |
| Make a device or server one of a reader's devices, to be sealed for | Cannot: only the person's holder vouches for their devices (0702). This is why sealing rests on 0702. "Sealed for every device of every reader" is only as strong as "only the person decides their devices". |
| Admit a server to the workspace | The server is sealed nothing: it is a carrier. |
| Join a group that reads a space | Sealed for, at once. A group's admins are trusted: who is in a group is what its admins say, and a group that reads a space is read by whoever they put in it (0110 says so where groups are offered). Naming people, not a group, is how readers keep it in their own hands. |
| Make *the owner reads everything* the workspace's rule | For spaces made after, at once: readers' devices seal for the owner's devices too, as for any reader. For spaces already there, each space's readers say yes or no (0702, principle 5): no one who began under *readers only* is changed without their say. Taking the rule away makes a new epoch in each space where the owner reads only by it. |
| Remove people, stop keeping the workspace, or order the policy unfairly | Still possible. These are availability, not reading. |

A reader's own choice of devices remains theirs. A reader who makes a server one of their devices has every space
they read sealed for it, and co-readers trust that choice as they trust the reader's laptop. 0702 already says so
(*"Ana works through* server*"*), and says it where the space's readers are shown.

## Carriers

A **carrier** is a device or server that keeps a space's sealed packs and carries them on without reading them. A
carrier never merges a space and never judges its commits.

The first version called it a *holder*, a word 0702 has since given to the device that holds an identity. *Keeper* was
tried and set aside: on screen a server already *keeps your identity*, and a workspace is *"Kept on* server*, which can
read everything in it"*, so a keeper that cannot read would sound like the server that reads (the owner: *"rename it to carrier"*). On screen
the role takes no noun: *"Kept sealed on* server*: it knows who is in the workspace, never what is in it."*

- **A pack** is a git bundle of a space's commits since its device's last pack: git's own format, a packfile behind a
  header naming the refs it carries and the commits it builds on, holding only the objects those lack, with git's
  deltas. Kuraa makes and reads packfiles itself, without git (`packs.ts`, 0227), as phones run none; a pack adds the
  header and an envelope. It is sealed with the space's key for its epoch, signed by the reader's device that made it,
  and named by its hash and the pack before it. Each reader device's packs for a space form one log, append-only and
  chained. Large packs are carried in blocks of about 1 MiB, each sealed, within the link's largest frame and fetched in
  part. A pack waits, once opened, until the commits it builds on have come, from its own log or another's. Packs are
  not padded (*Decided*, 13); the envelope can carry padding, should a need come.
- **Syncing with a carrier is by packs, not commits.** A carrier cannot see commits, so devices say which packs of each
  log they have and are given the rest. Readers send packs as they commit, and take packs from a carrier when no reader
  is reachable. Each pack is opened, its bundle fetched into the space's history, and judged by the write gate, as
  anything that comes in is.
- **Snapshots.** From time to time a reader writes a pack of the whole space, its whole history, sealed at the current
  epoch and signed. A carrier keeps the last two snapshots and the packs after the newer (*Decided*, 11): the latest is
  the whole space, so a carrier is still a backup, and one bad snapshot loses nothing.
- **A carrier's checks.** A carrier keeps a pack only if it is signed by a device of a current reader, which it can tell
  from the policy, which servers read (*Decided*). It counts what it keeps against each signer, so a flood
  costs only its maker (0702, principle 6).
- **Freshness.** A carrier can withhold the latest packs but cannot forge or reorder them. Readers compare the heads of
  each other's pack logs when they meet, so a carrier that held something back is found out.
- **The carrier, confirmed by the spike** (*The spike*). A log of packs is what a Hypercore is: signed, append-only, replicated
  sparsely, its blocks encryptable (the policy's Autobase already uses an encryption key, `baseKeeper.ts`). Holepunch's
  blind peers keep cores they cannot read. That would put a reader device's packs for a space in a Hypercore of its
  own, carried by carriers on the link members already have, on Bare (phones) as on Node. Hand-made frames over the link,
  as the first version had them, are the fallback.
  - **Kuraa's own carrier, on the link members have**, rather than Holepunch's `blind-peer` service, to be confirmed by
    the spike: Hypercore already replicates on every link (the policy's base), a carrier must check each pack's signer
    against the policy, and any member's computer must be able to carry (*Any device a carrier*). `blind-peer` brings a
    presence on the network, a store and an admission of its own, none of them the policy's.
  - **A pack log's core has a key of its own**, never the device's signing key: Corestore writes its cores' secret keys
    into its own storage (0696, *Known limit*). The device binds each of its logs to itself by its own signed word, which
    carriers check against the policy.
- **The online copy on a git server** keeps a space's packs as blobs on a ref of its own (`refs/kuraa/packs/<space>`),
  so a git server holds them as it holds anything, unable to read them. (*Built in step 4c* with a ref for each device's
  log of a space.)

### A server that is your device reads only while you are there

Part of the carriers' step, not after it: the owner, *"We need to do this, or encryption ceases to be meaningful."* A
server that people make their device (0702) would otherwise keep in plain, on its disk and for good, everything each of
them reads; a server several people use so holds nearly the whole workspace, and whoever has its disk (its host, a
snapshot, a backup) reads it. *Servers read nothing* would hold in name only.

- **Your key there is sealed by your passkey.** The encryption key that opens your lockboxes on the server is kept
  sealed by your passkey, through WebAuthn's PRF extension (never your recovery key, which no server keeps: 0702). Everything of
  yours on it is sealed at rest: your workspaces and spaces, your settings workspace, your credentials.
- **While you are away, it is a carrier for you.** It keeps and passes on your sealed packs, reads the policy, and
  opens nothing of yours. *Changed in step 4b:* while you are away it does not run, as its own key opens only while
  you are there (0709); the workspace's servers carry meanwhile (step 4a). It says it is shut for you, so your other devices send it sealed packs, never plain git.
- **You are there by a browser, or by an ask from a device of yours** (*Decided*, 7). Signed in on its page, your
  passkey opens your key. Or one of your own devices (the app on your computer or phone, holding its own keys) asks it
  to do something for you, a run, a publish, an export: the server keeps your key sealed for your devices' encryption
  keys too (each named in its statement, 0702), and the device asking opens it and hands it over the link, for that
  ask. A device merely connected, syncing, is not an ask: the server stays shut for you meanwhile. So someone who
  keeps their own identity and works in the app runs work on their server without a browser. Today an account's vault is
  sealed for its devices' box keys, but a server device's is not, and a device's signed ask is taken only to add a
  passkey: the vault sealed for your devices too, and an ask of its own kind, are the carriers' step's.
- **While you are there**, the server takes in what came while it was shut, and reads, publishes, runs work and serves
  your browsers as a device of yours.
- **Work you started runs to its end**, at most a day (*Decided*, 7): a run, or a publish, asked for while you were
  there keeps your key while it goes on, after you leave; then the key is forgotten, the work stopped where it is if it
  is not done, and said so. Meanwhile the server reads all you read, not only what the work needs: a key opens what it
  opens. The day is the step's to tune. *Built* by 0710, for a server that is your device.
- **Then it forgets the key**: once your last session has ended, no ask of yours is under way and no work of yours
  runs, and what it opened goes back to being sealed: nothing of yours stays plain on its disk (*Decided*, 10). As it
  shuts for you, it writes one snapshot of everything of yours, sealed by your key, and deletes the plain copy; as you
  come back, it opens that snapshot and takes in the packs that came meanwhile. A plain copy it finds as it starts (one a
  crash left) is deleted first. Between a crash and the next start, your copy is plain on its disk. *Changed in step
  4b:* a copy a crash left plain is the newest, kept and sealed as the device next stops; plain until then.
- **A passkey that cannot do PRF** makes no server a device that reads for you: it stays a carrier for you, and you
  work in the app. Nothing falls back to keeping your key where the server could open it alone.
- **What it does not stop.** Whoever controls the server while you are there, or while work of yours runs, can take
  the key from memory then. It narrows trusting a server that is your device from *always* to *while you are there,
  and your work's day*; your own computers and phones remain the devices that need no server at all.
- **The disk itself** is still worth encrypting by the operating system (LUKS on Linux), for the policy and the
  server's own keys: said in the wiki's *Running a host*.

### Any device a carrier

Nothing in a carrier needs it to be a server. A member's laptop can carry the spaces it does not read, so two readers who
are never online at the same time sync through any member's device that meets them both. This replaces the owner's
devices as carriers once the owner no longer reads, and keeps copies across the workspace without a server (0066:
*none of this needs one*). It has three costs:

- **What it shows.** A member who carries a space learns that it exists, its size, when it changes and which devices write
  to it. That is what a server learns, now learned by colleagues, who may infer more from it.
- **Disk and data**, on every device that carries.
- **More copies to open later.** Packs are sealed with a symmetric cipher, which holds up. Lockboxes are X25519, which
  a future quantum computer could open. So lockboxes stay with readers' devices and are never given to carriers.

Carrying follows what a device keeps, not a choice made by space (*Decided*, 16, which replaces 12):

- **A device of full history is a whole copy of the workspace**: in plain, of what it reads; sealed, of what it does
  not. It carries every space it does not read, whoever reads it, with no budget of its own.
- **A device of current content keeps only what it needs to work, and carries nothing for others.**
- **For now, computers keep full history and phones current content.** How a device chooses its mode is
  for the record of large files to come (tier 2, its past versions), which takes this principle on.
- The first cost above stays, and is the price of the rule: a colleague's computer learns when each space changes, a
  space of named people's too. Who reads each space it already knew (*Decided*, 14).
- A carrier still keeps no more than `CARRY_MOST` (20 GiB) of one signer's logs: a guard against a device filling
  others' disks, not a budget anyone sets.

## Rooms through a carrier

Readers in a live room ([0077](0077-one-leader-per-room.md)) exchange Yjs updates directly, as now. Where a room's
updates pass through a device that does not read the space, each update is sealed with the space's key for its epoch
and passed on unread. The room's lead, which writes and commits the file, is always a reader.

*Corrected with step 7:* no update needs sealing with the epoch's key, as none reaches a device that does not read
the space. A device says, sends and takes a room's messages only with devices whose person reads its document
(`Rooms.reads`, 0066), and the devices an edit passes through are those in its session, readers all. Where two readers'
devices reach each other only through a device that does not read it (a carrier: a server, or a member's computer),
their link is a tunnel through it ([0099](0099-servers.md), `tunnels.ts`), Noise end to end: it passes on
bytes it cannot read, and is told nothing of the room.

## The workspace's own history, sealed

The workspace's own branches are sealed the same way, as servers are carriers of everything (*Decided*). They become
the space whose audience is everyone in the workspace: one key by epoch, lockboxes for every member's devices, a new
epoch whenever a member or one of their devices leaves. A server holding it holds only sealed packs.

Content reaches a server by more ways than git. Each would be sealed or kept from it:

| On the link (`link.ts`) | What it carries | Sealed |
|---|---|---|
| `refs`: branches, spaces, `data` shelves | git content, and components' device data | sealed packs; shelves as spaces of their own |
| `room` | live Yjs edits | each update sealed with the epoch key |
| `work`, `worked` | work sent to a device to run (0368) | never sent to a carrier, which cannot run it |
| `yours` | a person's settings | already only to their own devices |
| `records` | membership, vouches (with device names), key events, policy operations, the workspace's secret | the hard part (below) |

**The policy and its records** say who is in the workspace, their names and devices, the groups and audiences, but no
content. **Servers read them** (*Decided*): a server keeps the policy's key and the workspace's secret, as now, and
settles the policy as an indexer ([0504](0504-the-policy-settled.md)), admits by links, knows whom to serve and whom to
refuse, and checks a pack's signer. A server that did not read them could not be an indexer, and the indexers would
return to the owner's devices, with 0504's finding that two indexers with one lost stop settling; it would also need a
key of its own to find the workspace. The workspace says plainly: *"Kept sealed on* server*: it knows who is in the
workspace, never what is in it."*

**Joining while no member is online.** Today a server admits by an invite link and gives the newcomer everything at
once. A carrier can still admit (a link is a signed record, which it can check), but only a member's device can seal the
key for the newcomer. So the newcomer sees nothing until one comes online. A server that is a member's device is one
while that member is signed in: it seals for the newcomer on a link its person signed, as that person's word. Otherwise,
the link's maker may put the current epoch's key in the part of the
link a server never receives (its fragment). Whoever holds the link can then read, which is what a link grants anyway,
and the epoch is made anew once the link is used or expires.

## What a carrier cannot do

A carrier cannot publish a sealed space, run work for it (0368), search it, compile it, merge it, lead its rooms, or
serve browser sessions for it. The exception is a server that a person made one of their devices (0702), while that
person is signed in: it reads what they read, does for them what a server does today, and their browsers work through
it. Otherwise everything is done on members' own devices, and the server is storage and a relay that is always on.

So **servers are carriers, except as people's devices** (*Decided*). An owner who wants their server to publish, run
work and serve their browsers makes it one of their devices: it then reads what the owner reads, which is no longer
everything, unless the workspace's rule says the owner reads everything. An owner who could not read while their own server did would change little, as a workspace's server is
usually the owner's own machine: the two go together.

## What is still trusted

- **Co-readers, and the devices each of them chooses**, servers among them: a server that is a reader's device, while
  that reader is signed in to it.
- **A group's admins**, for spaces read by a group: whoever they put in it is sealed for (*Decided*).
- **The owner and carriers, for availability only.** They may drop, withhold or remove, but they cannot read, forge or
  reorder.
- **What is seen around the content.** Carriers see that spaces exist, their sizes, when they change, which devices
  sync, and from the policy who is in the workspace, their devices, groups and audiences. They see no path, file,
  commit message or content.
- **Kuraa itself**: the app every device runs.

## Lost

- A space whose readers have all lost every device **and** their recovery and backup keys is gone, kept sealed, as a
  space whose readers lose their copies is now.
- A newcomer may wait for a member to come online before they can read anything (unless the link carries the key).
- What a server does by reading (above), where it is no one's device; and the owner's reading of everything (0110),
  but where the workspace's rule keeps it, said to everyone.
- More key work on every change of readers: a new epoch and its lockboxes, sealed for every reader's devices.
- What a server that is your device did for you while you were away: publishing on its own, work run by itself, merging,
  admitting by your links. It waits until you are there again (a session, or an ask from a device of yours), and that
  waits for what came while it was shut; work you started runs on, up to a day.

## The spike

Made 2026-12-13 (`packages/host/spike/sealed`; its probe in `bare.test.ts`).

- **Carrying, confirmed, on Node and under Bare alike.** A reader device's pack log for a space is a Hypercore sealed
  by a provider of Kuraa's (`epochEncryption.ts`), in Hypercore's own place for one (its `encryption` option): each
  block's epoch, a random nonce and XChaCha20-Poly1305's tag in the padding Hypercore leaves before it, 44 bytes a
  block, the log's key and the block's index its associated data. So Hypercore's block encryption and Kuraa's own
  sealing are not a choice: Kuraa's keys and epochs, in Hypercore's place for them. A carrier with no key checks the
  device's signed word binding the log to it, keeps every block as sealed and reads none; a reader with only the
  current key reads all through the carrier alone, the earlier epoch's key by the chain; one who stopped reading before
  an epoch opens nothing of it; a newcomer fetches only the latest block. The packs' words are on no disk, not even on
  the devices that wrote and read them (Hypercore keeps blocks as they were sealed); a control kept plain is found.
  Under Bare on an iPhone it is still to be run there (the app's build carries the same addons).
- **Packs are about 33 times what they need be** (150 commits to this repository's prose alone): Kuraa's packs
  (libgit2's pack builder) a median 133 KB a commit, git's thin packs 2.7 KB, the change itself (as a patch) 9 KB.
  Each changed file goes whole, and each tree on its path, where a thin pack carries only the change from what the
  receiver has. The prose here is unkind to it (two indexes of 120 KB rewritten by most commits, in a folder of 714
  files), but the cause is general, and it is so of devices' syncing today too: they fetch by these packs from any device
  that serves them (`transfer.ts`, `packLink`), which is nearly every one. Sealed packs are kept by carriers and fetched
  through them, so step 3 makes them thin; syncing as it is would gain from thin packs before that. *Done in
  [0724](0724-thin-packs.md)*: a median of 2,663 bytes a commit, git's 2,671.
- **Lockboxes cost nothing to speak of.** A new epoch for 40 devices: 3 ms, 40 records of about 330 bytes, 13 KB; in 50
  spaces at once (a device revoked), 116 ms and 660 KB. A device opens its own in 30 µs.
- **Returning to a server that is your device takes seconds** (*Decided*, 10, stands): this repository's whole history
  as a workspace (5274 commits, 3606 files, a pack of 42 MB), opened from its sealed snapshot, taken in and its files
  written, in 3.9 s; making the snapshot as you leave, 15 s, most of it the pack. A workspace heavy with pictures, which
  deltas do not shrink, is not measured; at about 12 MB a second taken in, a gigabyte would be over a minute.

## Order of work

Each step is a worktree and a merge of its own. Made specific on 2026-12-13, from what the code had then.

0. **The keys, and what leaned on everyone reading.**
   - *Built, with 0702's break:* each device's encryption key (its box key) in the statement that makes it its person's,
     and each person's backup key, derived from their recovery key, named in the rotation (*Keys*).
   - *Built:* a run or a render is asked only of a device whose person reads the document (`workElsewhere.ts`,
     `readersOf`). Before, the asking device left that to the device asked, which refused it, after it had been sent the
     code, the path and the comments; safe only while the servers asked first read everything.
   - Device data needs nothing: a shelf holds nothing of a space's documents (0319), runs of a space's documents stay off
     it, and its frames about a document go to the devices with it open, which read it.
   - What else leans on servers reading everything changes with step 4: they make the merges, members skip fetching from
     each other where a server holds their work, they publish from their own copy, and they admit a newcomer by giving
     them everything at once.
1. **A spike**, as the policy's base had under Bare (`policy-base-probe.ts`). *Built* (2026-12-13), but on an iPhone
   (*The spike*):
   - pack logs as Hypercores replicated on the link, a carrier on Node, a reader on Bare and on an iPhone;
   - Hypercore's own block encryption, or each block sealed by Kuraa;
   - the size of packs of ordinary commits;
   - the cost of a new epoch and its lockboxes in a workspace of about 40 devices;
   - how long a server that is your device takes to open its snapshot as you return, for a large workspace (*Decided*,
     10).
2. **Space keys.** Nothing is sealed with them yet.
   - *Built* (2026-12-13; `spaceKeys.ts`, `spaceKeyring.ts`):
     - Epochs chained: each named by a hash of its key, its workspace and its space, so a key opened is checked to be
       its epoch's; each later one seals the keys of those it follows (XChaCha20-Poly1305, sodium's, its typings in
       `vendor.d.ts` widened). Two made at once are both heads, and the next follows both.
     - Lockboxes as signed records, each saying how it is sealed, for every device of every reader (the box keys
       their persons' statements name) and each reader's backup key. Readers are the space's audience alone
       (`Policy.audienceReaders`: no server, the owner where named), as *Decided* 1 has it, not today's reading.
     - Passed only among readers' devices: a hash of what a device holds of each space said to each device whose person
       reads it, the records sent where they differ (a message of its own, `space-keys`, which a device of before
       ignores), and taken only from such a device. Kept in `space-keys.json` beside the workspace's records; the keys
       opened are never written down.
     - A new epoch before sealing (`prepare`, step 3's to call): where every head is sealed for a box key that reads
       no more, or several heads open; an epoch made by a key that is no reader's now is no head to seal under, so a
       revoked device cannot put a key of its own before readers, but a new epoch still follows the latest, whoever
       made them, so that the history stays one chain.
     - The backup key opening a space after a recovery (`recover`), the new device then sealed for.
   - **2b, sealing only on a reader's word**, an audience widened by anyone else a proposal to its readers: what every
     device judges, so it comes in with the sealed marker (*Decided*, 15). *Built* (2026-12-13), with the marker:
     - **The marker** is a policy operation, `sealed`, the owner's alone, said once (`PolicyMaking.seal`, `POST
       /api/workspace/seal`). `Policy.sealed` says it, and a fresh start carries it (`StartState.sealed`).
     - **Protocol 25.** A device of before drops the operation as unreadable, and would judge the workspace without
       it. So within a sealed workspace a device syncs only in 25 (`SEALED_PROTOCOL`): its hello says so as the oldest
       it syncs in, and a hello of an older one is turned away. A device linked as the marker comes is let go with a
       bye that says why. Elsewhere 24 still syncs (`MIN_PROTOCOL`), so no workspace stops for one sealed.
     - **Agreed audiences.** In a sealed workspace each space keeps, beside its audience, the audience its readers
       last agreed to (`agreed`, where the two differ; a fresh start carries it). A change made by the space's maker,
       or by someone who read it as it was, is agreed to as it is made. A change by anyone else, such as the owner or an
       admin who does not read the space, takes away at once whom it removes, from both. Whom it adds waits:
       `Policy.spaceHolds` holds only those both audiences hold. Someone taken out and put back by a non-reader waits
       again.
     - **Who reads follows it:** `mayRead`, `audienceReaders` (whom keys are sealed for and pack logs said to), and
       the files listed to each person. The owner still reads every space by 0110 until step 5.
     - **A reader's yes** is the audience said again, unchanged, by someone who reads it (`PolicyMaking.agree`, `POST
       /api/audience/agree`). A reader may say that of a space they did not make, though they may not change its
       audience. Who waits is said with a file's readers (`readers.proposed`).
     - **Groups** are sealed for at once, as the table above has it: an audience naming a group holds whoever its
       admins put in it.
     - `policy-sealed.test.ts`:
       - the marker is the owner's alone;
       - a non-reader's addition waits for a reader's yes, and someone who is not a reader cannot give it;
       - a reader who did not make the space agrees but does not change it;
       - removals by a non-reader count at once;
       - groups are read at once;
       - a fresh start judges the same;
       - only a sealed workspace turns older protocols away.
     - `sealed-packs.test.ts`: the owner seals and adds herself to Bo's space. Bo's device seals nothing for her and
       she gets nothing, until Bo agrees. She then gets the space by his sealed packs.
     - *Not yet:* the marker and proposals in the app (Settings and a file's readers), which wait for the steps the
       marker brings in (4 and 5), so that the owner seals a workspace only once the build that seals is out.
   - *Not yet:* `recover` asked by the app's recovery itself.
3. **Packs between readers.** Bundles made from Kuraa's packfiles (`writePack`, behind a header of the refs and the
   commits they build on), in an envelope, sealed in blocks of about 1 MiB; a log per space per device; snapshots.
   Readers exchange them first, so packs are proven before any carrier keeps one. **Thin** (*The spike*): a pack
   carries each changed file as a change to what the commits it builds on hold, not whole. *Built* before the rest, in
   [0724](0724-thin-packs.md): Kuraa writes the deltas itself, with libgit2's own encoder, for every device's syncing.
   Made specific on 2026-12-13, in three merges:
   - **3a, sealed pack logs between readers, beside plain git.** Each reader's device keeps, for each space its person
     reads, a Hypercore of its own (a key of its own, never the device's, bound to the device by its signed word), sealed
     by the space's keys (step 2's `prepare`) in Hypercore's place for encryption, as the spike had it: each block's
     epoch, nonce and tag in its padding. As the space's branches move here, a pack is appended: an envelope (the
     branches it carries, the commits it builds on, how many blocks follow) and the thin pack from the tips of the pack
     before (`writePack`), in blocks of 1 MiB. Its binding is said to readers' devices alone, which replicate the log on
     the link and take each pack in as a fetched pack is taken (quarantined, checked, kept), on refs of their own
     (`refs/kuraa/sealed-spaces/<device>/…`), not yet brought into the space: plain git still syncs it, and the two are
     compared. A pack whose commits it builds on are not here yet waits.
     *Built* (`peers/sealedPacks.ts`):
     - Each pack log is a Corestore's core in the device's state (`pack-logs`), sealed by `SpaceSealing`, its blocks
       bound to the log and their place in it. A pack is an envelope block, then the pack in blocks of 1 MiB.
     - A log's binding is said in a `pack-logs` message to readers' devices alone. One said before this device's policy
       knows who reads its space is judged again when it does.
     - The store is replicated on every link let in. Refs under `refs/kuraa/sealed-spaces/` are hidden from every fetch,
       as `refs/kuraa/peer-spaces/` are.
     - A log is read again as keys come (`changed`, from the keyring) and as it grows. A block whose epoch no key here
       opens waits for one.
     - Space keys and pack logs are said again whenever records are taken, by gossip or from the base: who reads a
       space may have changed (gossip's `readersChanged`). Before, a device that heard of keys before it knew who read
       their space never asked again.
     - `sealed-packs.test.ts`: two devices in a space of two readers each take the other's pack in, on refs of their own,
       the same commits as plain git brings, and the log's store holds no commit id or ref name in the clear.
     - Its test found a pack libgit2 could not take: mended in [0724](0724-thin-packs.md) (*A change undone*).
   - **3b, spaces brought in from sealed packs** as from a device's fetched spaces, plain git between readers kept.
     *Built* (`peers/bringing.ts`, `bringSealed`):
     - A pack taken in on a device's sealed refs brings each of its branches into the space at once, as a fetched
       space's branch is brought (fast-forwarded, or merged by the one device that merges for the two, with the
       policy's word on who may change what), whether or not that device is linked now. The device is found by the
       log's signer (`devicesSigningWith`); one that may not read the space here, or this device not, is not brought.
     - The merger's tips weigh its sealed refs as well as its fetched ones, so either way one merge is made.
     - Sealed refs left from before are brought in as the peers start. A space not brought yet (a word of the policy
       not yet here) is tried again later, backing off, and at once on `retryNow`.
     - Plain git still fetches spaces as well. A test option, `spacesSealedOnly`, fetches branches alone, so spaces
       come by sealed packs or not at all.
     - `sealed-packs.test.ts`: by sealed packs alone, a space reaches its other reader, each change goes both ways,
       and edits made on both at once end in one merge both hold.
   - **3c, snapshots**: from time to time a pack of the whole space, at the current epoch, after which a log may start
     again from it.
     *Built* (`peers/sealedPacks.ts`), in the same log, not a new one:
     - A snapshot is a pack whose envelope says `snapshot`: every branch of the space, built on nothing. It is a log's
       first pack, and the next one once the packs since the last snapshot come to as many bytes as it. As the space's
       history grows, snapshots come further apart. A log then holds about two and a half times the space's history at
       most: the last two snapshots and the packs after the newer.
     - It is sealed, as every pack is, at the epoch current as it is made. No snapshot is made only because the epoch
       changed: a reader who left had read everything before it anyway, and what comes after is sealed at the new
       epoch.
     - Every device holding a log keeps its last two snapshots and the packs after the newer. It clears the rest from
       its store (Hypercore's `clear`): the log's owner as it makes a snapshot, others' devices as they take one in.
     - A log's binding is said with its latest snapshot (`snapshot`: the index of its envelope). That is not signed,
       and need not be: the block there is the log's own, signed by its key, and read from only if it is a snapshot's
       envelope. A device that has not read so far starts there, and never fetches the blocks before it. One partway
       behind does the same, as the packs it lacks may be cleared.
     - Readers changing now prepares each space's keys on each of its readers' devices, even where the space has not
       moved. A reader new to a space so gets its lockbox at once, not at the space's next change, and starts at the
       latest snapshot.
     - `sealed-packs.test.ts`: in a space Ada alone reads, her log's first pack is a snapshot, and a second follows as
       she changes it. Her device keeps both snapshots and the packs after the newer, not those between. Given the
       space then, Bo's device starts at her latest snapshot, fetches nothing of the log before it, and holds the
       space's whole history.
     - Its test found the logs' store opened twice at once, the second finding it locked, after which the device read
       no log: now opened once for all who ask meanwhile.
     - Left to step 4: a carrier keeping the older snapshot to fall back on, where the newer one does not open or is
       refused.
4. **Servers as carriers, and a server that is your device sealed while you are away**, not merged without each other.
   - A server reads no space. It keeps pack logs, checks each pack's signer against the policy and counts it against
     them; admits a newcomer without giving them content; passes packs on, not commits; merges nothing it cannot read;
     publishes, runs and renders only as someone's device, while they are there.
     **4a, servers as carriers**, *built* in a sealed workspace (one with the sealed marker), for a server that is no
     one's device (`peers/sealedPacks.ts`, `Policy.mayRead`, `SpaceMoves.dropSpaces`):
     - The policy gives a server no space to read there (`mayRead`; and no `readAll`), so no device sends it a space by
       plain git, and it fetches none.
     - As it finds the workspace sealed, it lets go of the spaces it held: their refs, those fetched from devices, and
       their files on its disk. Their objects stay in its repository until it is next repacked (libgit2 has no `gc`).
     - It carries each reader's log for each space without opening it: it is told of logs as readers are (readers tell
       a carrier of every log they hold, their own and others'), takes them whole, and keeps them unopened. It keeps
       a log only while it is bound by a device of a current reader of the space. It lets go of one whose signer is no
       longer one, and of one over its signer's budget (`CARRY_MOST`, 20 GiB, against the signer's logs together).
     - It clears what a log's owner has cleared: below the older of the last two snapshots its owner says it has.
     - Readers take from a carrier the logs they lack, as from another reader. So two readers never online at once sync
       through the server.
     - `servers-network.test.ts`: a server holding a space Bo and Cy read lets it go as Ada seals the workspace. Bo
       changes it while Cy is away; the server carries his log without reading it; Cy, starting after Bo has gone,
       takes the change from the server alone.
     - In its first run, once in twelve, Cy never had the change; not seen again. A reader now waits at most 10 s for
       its peers to say how long a log is (Hypercore's `update`, which waits on every peer, one whose link is going
       too). Before, nothing more of that log was read while it waited.
     - Not yet: pages and work that need a space's files on a server (publishing, runs) wait for step 4b, as the
       server's own device. A carrier keeps both snapshots, but a reader whose newer snapshot does not open or is
       refused does not yet fall back on the older one (step 3c's *Left to step 4*).
   - On a server that is your device: your copy sealed at rest as you leave, rebuilt as you return (*Decided*, 10); an
     ask from a device of yours opening it (its vault sealed for your devices' box keys, as an account's is, and an ask
     of its own kind).
     **4b, your copy sealed while you are away**, *built* (`packages/server/src/sealedCopy.ts`, `ServerDevices.stop`
     and `startHub`):
     - As a server device stops (once you have gone and your work is done, 0710, or as the server stops), what it
       keeps of yours is sealed: your workspaces with their history, your settings, your credentials. They are packed (tar,
       `tar-fs`) and sealed in parts by a key from its vault key (libsodium's `secretstream`: no part dropped, reordered
       or cut off unseen). The copy is written whole beside its keys' files (`copy.sealed`), and the plain folders are
       then deleted. What the device reads before its vault opens (its keys' public halves, its vouch, its sessions)
       stays as it was.
     - As you come back and your passkey or session opens its vault key, it opens the copy before its hub starts and
       deletes the sealed one. It then takes in what came meanwhile, as any device does once it is online again.
     - Where sealing fails, the copy stays plain and the failure is said; it is sealed as the device next stops. A copy
       that does not open (another's, damaged, cut off) is refused, and nothing of it is deleted.
     - **Changed from *Decided*, 10: a copy a crash left plain is kept, not deleted** (`plain.json` says it is plain).
       It is newer than any sealed copy: deleting it would lose what the device did since it was last sealed. Its own
       pack logs would then run behind the copies its carriers hold, and the device would write past the place they
       have. It is used as you come back and sealed as the device next stops. A plain copy left by a sealing cut short
       is older than the sealed one, and is deleted.
     - **While you are away, the device does not run at all.** The record had it carry your sealed packs meanwhile. It
       cannot do that without its own key, which 0709 opens only while you are there. A workspace's servers carry
       instead (4a), and your device takes in what they carried as it opens.
     - A server device from before 0709, with no vault, is not sealed.
     - **Mended with the work on it (below):** a copy opened again left its pack logs unwritable. Each Corestore keeps a
       file bound to its own inode (`CORESTORE`), which no copy keeps, and refused the store as moved. The copy now
       leaves that file out, and the store makes it afresh as it opens: the copy is a move, the plain store deleted. And
       a pack log's store could open again as its device stopped, writing files in the folder being sealed, which then
       failed; once closed, it opens no more, and its last pack is written first.
     - `sealedCopy.test.ts`: a copy sealed whole, nothing plain left, and opened as it was (a symbolic link, a large
       object, a Corestore that takes more after); refused with another vault key, for another device, a byte changed, or its last part cut off, nothing
       deleted; a copy a crash left plain kept; what a sealing cut short left deleted. `web.test.ts`: Cy's server device
       seals her copy as it stops, holding nothing of the plan in plain, and opens it again at her next request.
     **4b, an ask from a device of yours** (*Decided*, 7), *built* for its opening (`device-vault` and `device-open`
     in `serverAdd.ts`; `ServerDevices.vaultFor`, `openFor`; `YourServers.openDevice`):
     - As your server device stops, its vault key is sealed to each box key your identity names for a device of yours
       in its workspaces (`vault.json`'s `devices`), in place of those before: a device removed since is left out.
     - A device of yours asks the server, as itself (signed, its identity's word for it naming its box key), for the
       key sealed to it, opens it, and gives it back over the same encrypted connection. The server starts your server
       device with it, as a passkey's session would, for a quarter of an hour, and any work it starts runs to its end
       (0710). A key not its own opens nothing.
     - A server made one of your devices is kept among your servers, marked so (`device`), for each computer of yours
       to reach it. One where you have no role and that keeps nothing of yours is not shown among them.
     - The computer holding your identity asks as its device too, saying your identity's word for its key there.
     - `POST /hub/api/servers/<key>/open` opens it from a computer. Nothing in the app asks yet.
     - `web.test.ts`: Cy's server device, stopped, is opened by her computer alone: its key as sealed to her box key,
       opened there, given back; another key refused; her copy opened, and sealed again as it stops.
     **4b, work on your server device**, *built* (`ServerDevices`' `runCode`, `Identity.serverOfDevice`,
     `Host.openServerDeviceFor`):
     - A server that runs code (`runCode`) gives your server device its engines, environment, time limit and
       components too, for your own code alone (`runFor: 'own'`), whatever the server's hub runs for its members:
       your server device is you, and runs only what you send it. A server that runs no code gives it none, as before.
     - A run you start that waits for a device of yours able to run it, where one of yours is a server device,
       asks that server to open it (as above, from the computer keeping your servers), so that the run is taken
       up as it comes online. Where the opening fails, the run waits as before, and the failure is said.
     - `web.test.ts`: Cy's computer, which runs no code, has her server device, opened by it, run her echo chunk,
       and shows the run done there with what it said. The opening asked for by a waiting run is not tried end to
       end: the test's computers keep no servers.
   - Packs in backups to git servers.
     **4c, packs on a personal backup**, *built* (`SealedPacks.backupRefs`, `fromBackup`; `Backups`' `packs`):
     - Each sync of a personal backup puts on it each of the device's own logs, one ref each:
       `refs/kuraa/packs/<space>/<log>`, not `refs/kuraa/packs/<space>` as above, since a space has a log per reader
       device and each device writes its own. Its commit holds the log's binding (with where its latest snapshot is)
       and each block the device keeps, as Hypercore stores it, sealed (`blocks/<index>`). The same block is the same
       blob, so a backup is sent only what it lacks; the ref is pushed forced, as only its device writes it, and drops
       what the log no longer keeps.
     - Each sync's fetch brings the logs a backup holds (to `refs/kuraa/backup-packs/<remote>/`). Each is judged as a
       log said by a device (bound to the signing key of someone who reads its space, which this device's person reads
       too), and read from where this device left it, before its core: the same log, the same place in it. Its blocks
       open here by the space's keys alone, each where it was written (its log and index). Its packs are then taken in
       and brought into the space as a carried log's are.
     - Until now a personal backup carried no space at all: only the workspace's branches are pushed. It now carries
       every space its person reads, sealed, in any workspace, sealed or not.
     - Both kinds of ref are hidden from every fetch between devices.
     - `sealed-packs.test.ts`: Ada's change to a space she and Bo read reaches the backup, where no ref of a space and no
       blob holds the plan, its commit or a branch's name; Bo's device, back with no device of the space online, takes
       it in from the backup alone.
   - **The keys in a process of their own** (*Decided*, 8), built alongside, from a record of its own: how it is asked,
     and what it shows before signing. Decided in [0743](0743-the-keys-in-a-signer-of-their-own.md).
5. **Readers only:** the owner reads what they are a reader of, and servers read only as people's devices (0110 and
   0687 replaced), said where readers and servers are said: *Kept sealed on* server, and the owner no longer named among
   every file's readers. With it, *the owner reads everything* as a workspace's rule: shown before anyone joins and in
   every readers line (*You, Cy and the owner*), and put to the readers of each space already there.
   - **5a, the rules.** *Built.* In a sealed workspace the owner reads a space only where its audience holds them, as
     its readers agreed to it (`Policy.mayRead`, `spaceHolds`); `readAll` is no one's there. Unsealed, as 0110 has it.
     - The owner as an audience: `owner`, which holds whoever has the role, so that a handed-on role hands on the
       reading, as 0110 had it. Only in a sealed workspace: refused in any other, which no older device judges.
     - *The owner reads everything* is the owner's operation `owner-reads` (`on`, or off), in a sealed workspace only,
       said in a fresh start (`ownerReads`). On, a space made after it names `owner` at once, its maker's device
       sealing for the owner's as for any reader; each space there already has `owner` proposed, as an audience
       widened by someone who does not read it is (step 2b): the owner reads it once one of its readers says yes.
       Off, `owner` taken from every space at once, from what was agreed to as well, so the next epoch is sealed
       without the owner; a space read by the owner alone by the rule names them by name instead.
     - A reader says no to what a space proposes by saying the audience agreed to again (`decline`, as `agree` says
       the latest again): whom it proposed is taken out, and nothing was sealed for them. One reader's yes is enough,
       as in step 2b; a no taken back only by whoever may change the space proposing again.
     - Founded again in a lost owner's place (0740), `owner` then names the founder: it waits for a reader's yes, as
       their own name does.
     - Routes: `POST /api/workspace/owner-reads` (`on`), the owner's; `POST /api/audience/decline` (`path`), a reader's.
     - Readers lines say, in a sealed workspace, who reads by the audience agreed to alone, the owner among them only
       where it names them (*You, Cy and the owner*, for `owner`); unsealed, as 0110.
     - PROTOCOL 26, SEALED_PROTOCOL 26: a device of 0.29 would send the owner every space of a sealed workspace, and
       drop the rule as unreadable, so it is not synced with there; elsewhere nothing changes. The first release with
       it is a minor one (0.30), with 5b.
   - **5b, the app.** *Built.*
     - Workspace settings' **Permissions** says first how the workspace is read: the owner and its servers reading
       everything, or sealed. The owner seals it there (**Seal…**, asked first: it stays sealed, and everyone needs the
       release that seals to go on syncing), and says whether they read everything (**I read everything in it, as its
       owner**); everyone else is told where they do.
     - Readers are asked there, by a file of each space that proposes someone they have not agreed to (**Yes**, **No**,
       or all at once; `RulesInfo.asked`), and in a file's **Permissions…** (`readers.asked`).
     - The Permissions dialog offers **The workspace's owner** (`owner`) among whom to choose, in a sealed workspace,
       and says who else reads: no one, or the owner by the rule. New private file says nothing first where it is
       yours alone.
     - Said before anyone joins: an invite link says how its workspace is read (`s:r`, readers only; `s:o`, the owner
       too), unsigned as its maker's name is, as once in the policy says it; **Add a workspace** says it as a link is
       pasted (`POST /hub/api/invite-about`). *Since 2026-12-23 it no longer does, nor is there the route: the owner
       found it not needed there. The link still carries it.*
     - Where servers are said, in a sealed workspace: that a server keeps the files only some people read without
       being able to read them (at first *it knows who is in the workspace, never what is in it*, which holds only from
       step 8: corrected with step 6).
     - The owner's **Not in your file list** stays, for what they kept from before the workspace was sealed: said as
       no longer reaching them, as whoever is taken out of a space keeps what they had (0072).
6. **Any device a carrier**, by the device's mode (*Decided*, 16). *Built.*
   - In a sealed workspace a device of full history that is no server (`carriesForOthers`: a computer, as `programsHere`
     says; `PeerOptions.currentContent` says otherwise) takes the logs it is passed of spaces it does not read, signed
     by a device of a current reader, and keeps them whole, unopened, as a server does (4a): it carries them on to
     readers who lack them, and lets go of them as a server does, once their signer no longer reads or the device comes
     to read the space itself.
   - Every device of a sealed workspace is told every log a device it meets reads, and takes logs passed on by any
     device, judged by their signer, not by who passed them: so two readers never online at once sync through any
     member's computer that meets them both, with no server.
   - A device of current content (a phone) takes only the logs of spaces its person reads.
   - A reader reads through a carrier only with the space's key, which reaches it from a reader's device alone
     (lockboxes are never given to carriers): one who went away before its lockbox came, or after an epoch made while
     it was away, waits for a reader's device to meet it. The test asks this of its readers first.
     Lifted by [0755](0755-sealed-to-devices-against-a-quantum-computer.md), built: carriers keep the epochs and the
     lockboxes sealed with X-Wing, and pass them on.
   - Nothing new on screen: what a carrier learns is said where servers are, and the cost is the rule's.
7. **Rooms through a carrier.** *Built by what was there* (see *Rooms through a carrier*, corrected): rooms go only
   between readers' devices, and through a carrier only in a tunnel it cannot read. Nothing sealed by the epoch's key.
   `servers-network.test.ts` (step 7): in a sealed workspace, Bo's and Cy's devices, which reach each other only
   through Ada's computer (the owner, reading neither), are in one session of their plan and see each other's words as
   they are written; Ada's computer is sent no message about the plan's room and can open none. The tunnel's Noise is
   X25519, as every link is ([0755](0755-sealed-to-devices-against-a-quantum-computer.md), *What it does not do*).
   What step 8 changes: a document of the workspace's own history is read by everyone in it, its servers too, so its
   rooms reach a server; once a server that is no one's device no longer reads that history, the same rule keeps them
   from it.
8. **The workspace's own history sealed**, so that a server that is no one's device reads nothing but the policy, and
   makes no merges. *Built* by [0757](0757-the-workspaces-own-history-sealed.md): its history in packs of a space every
   member reads, merged by members as people merge; a server's copy dropped, and pages and `/git` made only by a
   person's device; devices' data shelves sealed with it; a personal backup a copy of its device; the key in the link
   for joins while no member is online. Where servers are said, a sealed workspace's say *it knows who is in the
   workspace, never what is in it* (Permissions, a server's page under People, **Add a server…**).

**After 0712.** Steps 2's sealing on a reader's word, 4 and 5 change what every device judges. 0712 keeps one set of
rules, with no version to move to, and its step 5 takes the old judging away straight after the release that carries
it: these come after that, so that no rule is written for the old judging too (*built*: step 5 is merged). They come
in by the sealed marker (*Decided*, 15). Steps 0 and 1, and the keys and packs of steps 2 and 3, can go before.

## Decided

Of the four questions the amended record left open, the owner, 2026-12-13:

1. **The owner's reading: readers only.** Every space is read by its readers alone, the owner among them only where
   its audience names them, so that Only-you files mean only you (*"Yes, B"*). 0110 is not kept as a default beside it.
   Amended by (5): a workspace may still make *the owner reads everything* its rule, said to everyone, as an audience
   rule, never a way of sealing.
2. **Groups: sealed for at once.** *"Admins are trusted. Key sent automatically, as that's functional what defines
   group membership."*
3. **Servers: carriers.** *"Servers would switch to carriers except when functioning as devices for people."* No
   server is admitted as a host that reads; a server reads only as a person's device, what that person reads. With
   (1), the workspace's own history is sealed too.
4. **Servers read the policy.** *"Servers can know policy. They have far less utility other wise."* They settle it,
   admit by links and check what they carry; they read no content.
5. **Sealing universal, not a workspace's option** (*"yes, record universal sealing in 0073"*): one way to sync and keep,
   for every workspace (*Universal, not an option*). What varies is who reads: readers only, or the owner reading
   everything by the workspace's rule, for spaces made after it and for those whose readers agree.
6. **A server that is your device reads only while you are there**, built with carriers (*"Add level 2 as part of
   carriers when that update comes. We need to do this, or encryption ceases to be meaningful"*): your key on it sealed
   by your passkey, everything of yours sealed at rest, a carrier for you while you are away.
7. **"There" by an ask from a device of yours, and work run to its end** (the owner, on someone who keeps their own
   identity asking the server to run an R script: *"yes, add both to 0073 and merge"*): an ask from one of your own
   devices opens your key on the server for it, as a browser session does, and work you started there keeps it until
   it ends, at most a day. Answers when a server that is your device shuts.
8. **The keys in a process of their own, with this release** (the identity review's item 5.2, put off by the owner
   to this record: *"5.2 we'll postpone for the 0073 release. Make a note there that it should be included."*): a
   small signer, apart from the host, holds a device's and an identity's keys (the space keys too, once there are
   any) and signs or opens only what it is asked for, so that a fault in the host, a component or a runner cannot
   copy a key. It belongs with step 3: a server's keys opened by a session or an ask, and kept by work you started,
   are the signer's to hold. How it is asked, and what it shows before signing, is for its step.

Of the questions still open, on the recommendations made for each, the owner, 2026-12-13: *"yes, record all of these
recommendations"*:

9. **Lockboxes against a quantum computer: not now.** Lockboxes go only to readers' devices, over a link whose own
   exchange (Noise, X25519) a quantum computer could open too, and that link carries readers' plain git: a seal against
   one would keep nothing the link gives away. Each lockbox says how it is sealed, so that X25519 with ML-KEM can come
   beside it without a break, sealing only the current epoch's key again, as that opens those before. Looked at again
   once the link can be sealed so too.
   *Changed by [0755](0755-sealed-to-devices-against-a-quantum-computer.md):* with carriers keeping lockboxes at rest
   (step 6) and a server device's vault key already so, lockboxes and the rest sealed to devices are sealed with X-Wing
   too, and carriers keep them.
10. **Your copy on a server that is your device: thrown away as you leave, rebuilt as you return**, from a snapshot
    sealed by your key and the packs that came meanwhile; a plain copy found as it starts deleted first (*A server that
    is your device reads only while you are there*). Its known limit: between a crash and the next start, your copy is
    plain on its disk (*changed in step 4b*: a copy a crash left plain is kept, the newest, and sealed as the device
    next stops). Set aside: an encrypted volume (gocryptfs, LUKS), which asks root or FUSE of whoever runs the
    server and differs by platform, kept as the fallback where returning proves too slow; and sealing git's own store,
    which asks a storage backend of libgit2's.
11. **Carriers keep packs until a snapshot**, and a snapshot holds the space's whole history: the last two snapshots and
    the packs after the newer. A carrier is still a backup; a snapshot sealed at the current epoch opens to no one who
    stopped reading before it.
12. *Replaced by 16.* **How widely a space is carried, by default:** by servers always, where there are any; a space read by a group by
    members' computers too, only where the workspace has no server, as many already read it; a space of named people,
    or an Only-you file, never by colleagues' computers, as *"Ana and Ben's space changes every night"* is what a
    colleague should not learn. Each space's readers widen or narrow it.
13. **Packs not padded.** Padding (Padmé) would hide a pack's exact size, at up to 12% more, but not whether a change
    was small or large; the rhythm of changes, which a carrier sees anyway, says more. An exact size matters to someone
    holding a file who wants to confirm it was added, which git's compression, and a pack's commits and trees, already
    blur. The envelope can carry padding, should a need come.
14. **Audiences not sealed from members.** Every device judges the policy, each space's rules among it, and servers read
    it: hiding audiences would mean sealing the policy by space and judging what cannot be seen. Colleagues see who reads
    a space, as now.
15. **Sealing's rules come in by a marker the owner signs** (the owner, 2026-12-13: *"yes, record the sealed marker"*).
    0712 keeps one set of rules, with no version to move to, but devices of 0.29 are about, and judge without sealing's
    rules. So the owner's device marks a workspace sealed by one policy operation (`sealed`), once the build that seals
    is out; from it on, every device judges that workspace by sealing's rules: an audience widened only on a reader's
    word, servers carriers, the owner a reader only where an audience names them. A device that does not know the
    marker is not synced with in a sealed workspace (a protocol of its own, as 0712's start had), so none goes on
    sending plain git to a carrier. The way before stays only to judge a workspace not yet marked; its code goes once the
    owner's own workspaces carry the marker, as 0712's step 5 did for the old judging. The other way, a protocol every
    device must speak at once, would stop every workspace together, and leave its owner no moment to choose.
16. **Carrying follows a device's mode, not each space's choice** (the owner, 2026-12-14: *"This idea of a "budget"
    feels unnecessarily complicated. I thought the design here was just two modes: full history and current content."*).
    A device of full history is a whole copy of the workspace: in plain, of what it reads; sealed, of what it does not.
    A device of current content keeps only what it needs to work, and carries nothing for others. For now computers keep
    full history and phones current content; the record of large files to come gives the choice of mode, by the same
    principle. It replaces 12, and the choice by space and the budgets: a colleague's computer now learns when a
    space of named people changes, which 12 kept from it, while who reads it was already known (14).

## Elsewhere

None of the parts is new; the whole is.

- **git-remote-gcrypt** keeps GPG-encrypted packfiles, and an encrypted list of them, on any remote (rsync, sftp, a git
  server) that cannot read them: sealed packs' idea. It assumes about one writer at a time (two pushes race over the
  list), uses GPG's keys, and has no epochs or removal of a reader.
- **Keybase's encrypted git** kept repositories encrypted under per-team keys, made anew when someone left and sealed
  for each device, its server holding only what it could not read: the model of this record's epochs and lockboxes.
  Keybase stopped being developed after its sale; its design is written down.
- **git-crypt** encrypts each file through git's filters: names, history and which files changed stay plain. 0066 set
  that way aside.
- **Holepunch's apps** carry encrypted Hypercores through blind peers that cannot read them: the carrying, without git.
- **Radicle** is git between peers, unencrypted, kept private by who replicates what, as spaces are today.

A plain `git clone` of a carrier gets sealed blobs. A remote helper that opens packs with a device's key
(`git clone kuraa::…`), as git-remote-gcrypt's does, could come later; nothing here needs it.

## Not decided

- **The keys' own process:** how it is asked, and what it shows before signing (step 4, a record of its own).
  *Settled by [0743](0743-the-keys-in-a-signer-of-their-own.md).*
