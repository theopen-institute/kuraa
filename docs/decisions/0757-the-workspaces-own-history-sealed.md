---
status: done
area: people
changes: [0073, 0099, 0112]
---
# 0757 · The workspace's own history sealed: servers that are no one's device read nothing but the policy

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0846](0846-a-copy-holds-the-workspaces-history.md), [0868](0868-sealed-packs-on-refs-of-their-own.md), [1128](1128-a-server-joins-sealed-at-once-and-the-welcome-keeps-asking.md) and [1135](1135-back-by-a-new-link-and-a-link-s-key-used-at-once.md).
<!-- /made -->

[0073](0073-encrypted-spaces.md)'s last step, its step 8, written out before it is built, as
[0743](0743-the-keys-in-a-signer-of-their-own.md) was for its step 4d. Steps 1 to 7 sealed every **space** where it
leaves its readers. The workspace's **own history**, its branches (`refs/heads/*`), is still sent in plain to every
device in it, servers too. So a server that is no one's device reads every file not in a space, merges the
workspace's work, publishes it, serves it over git, and lets a server device copy it. Until this step, *"Kept sealed
on* server*: it knows who is in the workspace, never what is in it"* is not true, and the server page and Permissions
say less (corrected with step 6).

## What it decides

1. **The workspace's own history is a space whose audience is everyone in it**, sealed as any space is:
   - **Its id** is made from the workspace's (a hash with a label of its own, 32 hex digits, the shape a space's id
     has), so every device knows it without a record, and nothing is added to the policy. Made by one exported
     function, which 0756 uses for what it calls the workspace's own history (`''`).
   - **Its readers** are every person in the workspace (`Policy.persons`: no server). Its keys are epochs and lockboxes,
     sealed to every member's devices and backup keys, X-Wing where named
     ([0755](0755-sealed-to-devices-against-a-quantum-computer.md)). A new epoch before the next sealing whenever a
     member, or a member's device, is taken out.
   - **Its packs** carry `refs/heads/*`, in a pack log for each member's device, carried as a space's are: by servers
     and full-history computers (0073, *Decided* 16). Members keep plain git among themselves, as readers of a space do.
   - **A first pack need not be a snapshot.** Today a device's first pack for a space holds its whole history, and a
     device with no snapshot starts no log (`SealedPacks.pack`). A device of current content, which keeps only what it
     needs (0073, *Decided* 16; 0756, large files, on a branch of its own, lets go
     of past versions), could then never send its changes in a space it never wrote to, the everyone-space included.
     So a first pack may build on commits another log's snapshot holds (`builds` naming them), and a reader new to a
     space starts from another log's snapshot. *Asked by the thread of 0756.*
2. **A server that is no one's device carries it and reads none of it.** In a sealed workspace `Policy.mayRead(server,
   null)` is false: its branches are hidden from it as a space's are (`hiddenRefs`), it is sent no `heads`, and it takes
   none in. It carries the everyone-space's logs, settles the policy, admits by links and checks what it carries, as
   now (0073, *Decided* 3, 4).
   - **It merges nothing.** 0099 and 0112 had a server make the merge whenever one side was a server, so members never
     online at once took one history from it. In a sealed workspace a server merges nothing (`takesMergesOf`); members'
     devices merge as people's do now, the lower key making a merge of work done apart. What a server did, a member's
     computer does when it next meets the other's packs.
   - **Its plain copy goes.** A server's copy of a sealed workspace's branches, from before, is let go of as it starts
     with this step, said in its log. *As built:* not a carry ([0754](0754-transitions-marked-to-go.md)): a workspace
     may be sealed at any time, not only across an update, so a server lets go of its branches wherever it lets go of
     its spaces (0073 step 4), each time it reads the policy sealed.
   - **What it served from that copy it no longer serves**, but as a person's device, while that person is there (0073,
     *What a carrier cannot do*): browser sessions, publishing (`publications.ts`), work run or rendered (0368), live rooms
     of the workspace's documents (0073 step 7: they follow `mayRead`), and git over HTTP (`/git`).
3. **A server device's copy is made from what it can open**, not from the server's plain copy, which is gone: from the
   everyone-space's logs and its person's spaces, opened with its person's key while they are there, as its copy is
   now rebuilt after being sealed (0073 step 4b). Today it is copied from the server's (`copyFromDevice`).
4. **Joining while no member is online: the key in the link.** A server still admits by a link, and only a member's
   device can seal a space's key for the newcomer. So the link's maker puts the everyone-space's current key in the
   part of the link no server receives (its fragment, kept by the app), and the newcomer reads the workspace's own
   history at once, whoever is online. Only that key: a space's readers still seal its key to the newcomer. A link
   grants reading the workspace anyway; a new epoch is made at the next sealing once the link is used or lapses, so a
   used or old link opens nothing written after it, and its packs are given by carriers to members alone. A server
   device whose person made the link also seals for the newcomer while its person is there, as that person's word.
   *The owner, 2026-12-14: "Key in link".*
5. **By protocol, not a marker of its own.** Every sealed workspace (0073, *Decided* 15) is sealed so from this step:
   SEALED_PROTOCOL rises, so no device that would send its branches in plain to a server is synced with there. The
   owner is asked nothing again. A minor release (0.31), as 0.30 was for step 5.
6. **Devices' data shelves sealed.** Each device's newest data for each component (`refs/kuraa/data/…`; run outputs,
   tables and plots among them, which are content) goes to every device, servers too, in plain. It is carried in the
   everyone-space's packs, sealed, so it still passes between devices never online at once, and a server reads none
   of it. Shelves still go to no backup. *The owner, 2026-12-14: "Yes, sealed".* (The other way, sending servers no
   shelves, was simpler, and lost outputs between devices never online at once.)
7. **A personal backup is a copy of your device, plain where you read.** *The owner, 2026-12-14:* "Personal backup is
   for personal use. Whatever is there should be stored unsealed, and it's the user's responsibility to keep it
   secure. This is like any backup of the main directory. … This is like a plain file backup in time machine." So a
   backup holds what its device holds (0073, *Decided* 16: a whole copy, plain where it reads, sealed where not):
   - **The workspace's own history and the spaces you read, plain**, as branches (`refs/spaces/<id>/…` for spaces).
     This undoes 0073 step 4c for spaces you read: they went sealed, as pack logs, and your other devices took them in
     from those (`fromBackup`). Restoring now needs no key.
   - **The spaces you do not read, sealed**: the logs a full-history device carries for others, pushed as 4c pushes
     a log (`refs/kuraa/packs/<space>/<log>`). Only from a device that is itself full history; a phone carries none.
     Their readers never fetch from your backup, which is yours: they are there so that a computer of yours restored
     from it goes on carrying without fetching it all again. The cost: the backup holds every member's logs of those
     spaces, and its site sees when they change, as colleagues' computers do (0073, *Decided* 16).
   - **Said where a backup is added**: what you read in the workspace is kept there as it is, and whoever can read that
     repository reads it, colleagues' work among it.

## What is left as it was

- **The policy and its records** stay readable by servers (0073, *Decided* 4): who is in the workspace, their names and
  devices, groups and audiences. Nothing here seals them. *Known limit.*
- **Members keep their copies plain** on their own devices, and sync plain among themselves, as readers of any space do.
  *Known limit.*
- **The link stays X25519** (0755, *What it does not do*). *Known limit.*

## Lost

- **A server's merges.** Work done apart by members never online at once is joined later: when the device with the
  lower key next takes the other's packs, from a carrier. Until then each sees the other's work only once it is merged.
- **What a server did alone** for a workspace (publishing on its own, serving browsers of people who made it no device,
  git over HTTP, a copy to start a server device from) waits for a person whose device it is (0073, *Lost*).
- **A newcomer joining while every member is away** reads the workspace's own history from the key in the link, and
  waits for a reader of each space for its key.

## Steps

1. **The everyone-space's keys and packs**, inert until step 2: its id; epochs and lockboxes for every member's devices
   (`spaceKeyring.ts`, with `audienceReaders` of the everyone-space being `persons()`); its packs of `refs/heads/*`
   (`sealedPacks.ts`, now only `refs/spaces/<id>/heads/`); first packs that build on another log's snapshot (where 0756
   has a device that let versions go write no snapshot of its own, which this keeps: whichever merges second takes
   this rule in `SealedPacks.pack`). *Built:* `everyoneSpace` (`policy.ts`), which no space's operation may take
   (`judging.ts`); `Policy.sealedSpaces`, whose keys the keyring seals; each member's device packs `refs/heads/*` in a
   log of it, brought in as a space's (`bringing.ts`, `bringBranch`, the everyone-space's sealed refs among what it
   merges); a log's first pack builds on the tips taken of others' logs where there are any, and its own first
   snapshot comes once its packs come to about as much as theirs did (`SealedPacks.takenOfOthers`), the log said at
   its first pack, not at its first snapshot. Tests: `sealed-packs` (0757, step 1). Not inert: members' devices pack
   the workspace's branches from now on in a sealed workspace, beside plain git, which still carries the same.
2. **Servers carriers of it**: `mayRead(server, null)` false in a sealed workspace; no merges by servers there; the
   server's plain copy let go of (a carry); SEALED_PROTOCOL raised. *Built:* `Access.withholdsBranches`: such a server
   is told no branches (hello, `refs`), fetches none (`hiddenRefs`: branches, others' fetched, tags, HEAD; its own
   fetch asks for none), brings none in, and reads no file of the workspace's own (`mayReadSpace`, so no work or room
   of one either); `takesMergesOf` counts no server in a sealed workspace; the server lets go of its branches, their
   files and the index (`SpaceMoves.dropBranches`) beside its spaces (`Peers.dropSpaces`), not by a carry (*What it
   decides* 2); PROTOCOL and SEALED_PROTOCOL 27. Test: `servers-network` (0757, step 2): two members never online at
   once, each taking the other's work from the server's sealed packs alone, the lower key merging, the server holding
   no branch throughout. Until step 3 a server of a sealed workspace serves browsers nothing of its own history, and a
   server device's copy cannot be made from it.
3. **What a server served**, only as a person's device: a server device's copy made from the logs; browsers,
   publishing, work, `/git` and rooms refused to a server that is no one's device in a sealed workspace. *Built:* a
   server device's copy from the server (`copyFromDevice`) starts empty on its branch where the server fetched it none
   in a sealed workspace, its node bringing the history in from the everyone-space's sealed packs once a member's
   device has sealed its key for it (a fast-forward into the empty branch); a copy with no history yet makes no commit
   of its own (`ensureFormat`), which would be a root apart, merged with what comes. A page published from a sealed
   workspace is made by a running server device of someone who reads it (`ServerDevices.publishedPage`), the server's
   hub saying it waits for one while none runs. `/git` refused (403) by the server's own copy. Browsers already reach
   only server devices (0170), and work and rooms were refused with step 2 (`mayReadSpace`). Test: `server-device-copy`
   (0757, step 3), a server device taking the workspace's whole history from sealed packs alone (`branchesSealedOnly`,
   a test's, as `spacesSealedOnly`), one history with Ada's, and its change reaching her. Publishing and `/git` not
   tried by a test.
4. **Backups and shelves** (*What it decides*, 6 and 7): shelves in the everyone-space's packs; a backup given the
   branches of spaces its person reads in plain, and the carried logs sealed from a full-history device; the key in
   the link (4).
   - *Shelves, built:* each device's own shelves in its log of the everyone-space (the envelope's `data`, beside
     `refs`), taken from a log's sealed refs (`…/data/<shelf>/<device>`) as a fetch's are, each checked by who signed it
     (`DeviceData.adopt`, given where they are). A server of a sealed workspace is told none, fetches none, is sent no
     live data, and lets go of those it held with its branches. Test: `sealed-packs` (0757, step 4), shelves by the
     packs alone.
   - *Backups, built in part:* the spaces its person reads pushed plain with the branches (`refs/spaces/…`), fetched to
     `refs/kuraa/backup-spaces/<remote>/` and brought in as their own device's work (`Integrator.bringInFrom`); no log
     put on a backup any more (`backupRefs` gone), those put there before still taken in (`fromBackup`, a transition
     until 0.33). Said where a backup is added (Personal backup's words). Test: `sealed-packs` (a personal backup, a
     copy of its device), which replaces 4c's. *Not built:* the carried logs on a backup (*Later*).
   - *The key in the link, built:* the signer never gives an epoch's key back (0743), so a link carries the seed of a
     new X-Wing key (`historyKey`, the `e:` field: never in a link shown to another device or held by a server, as the
     link's secret half), and the maker's device seals the everyone-space's epoch for it (`SpaceKeyring.sealForLink`), a
     lockbox carriers keep (0755). The newcomer's device opens it with the seed and seals the key for itself
     (`fromLink`, as a recovery does with the backup key), as space keys come. A join through a server alone starts
     empty on its branch, its history from the packs. *As built, stricter than decided:* the next sealing makes a new
     epoch at once (an epoch sealed for a key that reads nothing is not reused: `prepare`), not once the link is used or
     lapses, so a link opens the history to when it was made, and a member seals what comes after for the newcomer, as
     for any new reader. Test: `servers-network` (0757, step 4), Bo joining by a link through the server alone and
     reading the history at once.
5. **Said**: the server page and Permissions say *it knows who is in the workspace, never what is in it* once it holds;
   the wiki (*Servers*, *Keys and codes*, *Backups*); 0073's step 8 marked built. *Built*: Permissions' reading line,
   a server's page under People and **Add a server…** (which said a server read everything, sealed or not) say it, and
   **Seal…** asks for 0.31, the release with SEALED_PROTOCOL 27; *Servers* (what a server of a sealed workspace knows,
   merges and serves: pages by a reader's server device, no `/git`), *Keys and codes* (the everyone-space, the key in
   the link), *Personal backup* (a copy of your computer's, plain) and *Working together*.

Then, a record of its own: the way before sealing taken away (0073, *Decided* 15), once the owner's own workspaces are
all sealed.

## Later

- **The logs a full-history device carries, on its person's backup** (*What it decides* 7). A backup holds a log as its
  sealed blocks (0073 step 4c), which a reader opens and takes one by one; a carrier cannot open them, and passes a log
  on only with the proofs its core signs its blocks with, which a backup does not hold. So a computer restored from a
  backup could not carry what the backup held of them, which was their only use. Built once a backup can hold a log's
  core as it is stored (its blocks with their tree and signature), or not at all: a restored computer fetches them
  again from the carriers, as one new to the workspace does.
  *Settled by [0868](0868-sealed-packs-on-refs-of-their-own.md): no pack log is written any more.*
- **The partial clones thread's refinements** (0756), for its record, not this one: places in the everyone-space's logs
  for past versions let go of; carriers never trimming a log below a device's places; and what a device let go of
  fetched back before it stops reading a space. (Which devices keep full history needs no word of its own: an asker
  tries servers, then every other device linked, and one that keeps current content refuses; built on 0756's branch.)
