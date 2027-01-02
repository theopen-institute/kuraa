---
status: in progress
area: sync
changes: [0073, 0756, 0757, 0769, 0859]
---
# 0868 · Sealed packs on refs of their own

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0876](0876-the-invite-and-move-pages-say-less.md), [0924](0924-every-health-line-said-plainly.md), [0954](0954-end-to-end-encrypted-said-not-sealed.md), [0956](0956-the-sealed-repository-collected-by-what-is-kept.md), [0961](0961-a-copy-that-cannot-fill-says-why.md), [1043](1043-a-sealed-commit-here-without-its-trees.md), [1079](1079-a-phone-open-for-seconds-still-syncs.md), [1081](1081-history-read-through-a-little-at-a-time.md) and [1162](1162-a-removed-devices-work-held-by-a-whole-pack-at-once.md).
<!-- /made -->

> Asked by the owner (2026-12-17), reading how sealed pack logs work: *"It seems like a lot of infrastructure built on
> top of git. Is there a more git-native way to handle it?"*, then *"I'm really trying to avoid building complex
> architectures on top of what already exists. Is there an even more git-like way to do it?"*, and, of this record's
> way: *"yes, write the record."* Decided by the owner the same day: *"mark 0868 decided and start step 1."* Step 1's
> three changes, by the owner the same day: *"yes, write those changes to 0868 and keep moving forward."*

**Status: in progress (2026-12-17).** Step 1 measured, the same day; steps 2 and 3 built; step 4
built (the switch with it), but for step 3's letting go of a chain no longer read (built in step 7, part 4); step 5 built, but for fetching back a
let-go version; step 6 built. Step 1 measures how soon whole packs (item 7) come, and what the change costs; steps 2 to 6 are tried in workspaces that choose them, labelled experimental, before step 7 makes them the one way.
**Step 7 begun (2026-12-28)**, planned again as what came since leaves it (*Step 7, in order*); its first four parts built and merged, the fourth with one full copy of a space shared by its
chains (*One full copy for a space, shared*); its fifth built.

## Why

0073 carries a space to devices that do not read it as sealed packs: thin git packs, sealed by the space's keys, in a
Hypercore of each device's for each space it reads (sealedPacks.ts, step 3a). The pack inside is git's; everything
around it is a second store and a second way to sync, beside git:

- a Corestore of the device's (`pack-logs/`) beside its history, and its own record of what it holds (`pack-logs.json`),
  a second Corestore beside the policy's base (`base/`), which stays;
- a key for each log that is not the device's (Corestore keeps its cores' secret keys on disk), so a signed **binding**
  that says whose the log is, judged by everyone; 0859 was a binding outliving its key;
- an envelope in the first block of each pack, the pack cut into 1 MiB blocks, each sealed in Hypercore's padding;
- snapshots, the last two kept and the gaps cleared, so that a new device need not read the whole log;
- for large files (0756, 0769): where each sits inside a pack (`large`), what a snapshot left out and where it is
  (`away`), blocks lent to carriers and checked (`lent`, `lentChecks`), all to reach one file inside a pack;
- a message of its own on the link (`pack-logs`), and carriers that replicate logs rather than fetch refs.

Kuraa already moves signed commits between devices on refs of each device's own, passed on by any device and judged by
their signer: its device data (0319, `refs/kuraa/data/<channel>/<device key>`, deviceData.ts). And git already keeps
anything as blobs. A sealed pack can be a blob, and a device's packs of a space a branch of signed commits.

What is git's here is the format and the store: objects, refs, signatures, fast-forwards, collection. Moving them
stays Kuraa's, on the link, as moving the history is since 0804; nothing standard fetches a sealed ref until the remote
helper under *Later* exists.

## What it decides

**Each device's sealed packs of a space are a chain of signed commits on a ref of its own, in a bare repository kept for
them alone, moved by the fetch the devices already use.** Hypercore keeps only the policy's base (0504): its Corestore,
and the libraries, stay; the pack logs' store goes.

1. **The sealed repository.** A bare git repository in the workspace's git folder, `kuraa/sealed.git`, beside what the
   host keeps there now. Only sealed commits and blobs go in it: the history people read never holds a sealed object,
   and nothing in either repository names an object of the other, so each is collected, packed and counted on its own.
2. **One ref for each device and space:** `refs/sealed/<space>/<device key>`, the everyone-space (0757) among the
   spaces. By the device's key, which a rotation does not change (0806): a device whose signing key is cut goes on
   appending to the same ref, each commit signed by its key now. No binding, and no new log (0859's step 1 goes).
3. **A sealed commit** is a commit as git writes it:
   - its tree: `envelope`, the pack in sealed blobs of at most 8 MiB each (`pack/0001`, `pack/0002`, …), and
     `large/…`, a sealed blob for each large file version the pack leaves out (item 6);
   - its parents, as a merge commit's: first the ref's last commit (none for a chain's first); then, for each other
     device's chain whose work this device took in since its last push, the commit of that chain it took it from. Its
     pack builds on all of them, so it holds only what this device added: work one device wrote is carried once, in
     its own chain, not again in the chain of each device that merged it (as each pack log carries it now, its packs
     building on its own last pack alone). A chain's first commit builds on the chains it took the space from (0757),
     or holds a whole pack and has no parent. So what a pack needs to be opened is always in its git ancestry:
     fetching a chain brings it, and collecting never takes it while the chain is kept;
   - signed as the device's commits are now (signing.ts: git's SSH signature, `gpgsig`), so `git log --show-signature`
     checks it, given the allowed-signers file;
   - its author and committer the device's key, never a name, and their time zero: a carrier learns when it was given
     a commit, never when it was made; its message empty but for trailers that say nothing of what is sealed.
4. **A sealed blob** is a header (the epoch's name, 32 bytes; a random nonce, 24), then the bytes sealed by the epoch's
   key with XChaCha20-Poly1305, as each block is now (signer.ts, `sealBlock`). Its associated data: the space, the
   device's key, and its name in the tree, so a blob opens only where it was sealed. The epochs, lockboxes and
   keyring (spaceKeyring.ts) do not change.
   - The `envelope` opens to what an envelope says now: the branches the pack leaves the space at (`refs`), the
     commits it builds on (`builds`: what its own last pack and each chain it names as a parent left the space at),
     and in the everyone-space the device's shelves (`data`).
   - The `pack/…` blobs, put together in order, open to a thin git pack, from `builds` to `refs`, written as now
     (`writePack`).
5. **Moving them is fetching them, a blob at a time.** A device says its sealed refs as it says its branches, in the
   link's `refs` message (a `sealed` field beside `heads`, `spaces` and `data`), and serves the sealed repository on
   the link's streams as it serves its history (packs.ts), under a service of its own (`kuraa-sealed-pack`). A fetch
   is in two parts, so that a poor link loses at most one blob:
   - the new commits and their trees, which are small, as a pack of those alone;
   - then the blobs they name that this device lacks, asked for by id a few at a time, as past versions are
     (pastVersions.ts), each kept as it comes; a stream that breaks is taken up at the next blob.

   Which sealed refs it gives:
   - to a device of a person who reads the space, a carrier (a server of the workspace), or any device of a sealed
     workspace (0073, step 6): that space's;
   - to no one else.
6. **Binary files** are sealed one by one, each version a copy of its own in the commit's tree, `large/<ab>/<name>/0001`
   on, its name random and the envelope saying which version each copy is (as built in step 5; below). Which: a file git takes as binary (a zero byte in its first 8,000 bytes, as
   `git diff` tells), or that `.gitattributes` says is (`binary`, `-text`), of 64 KiB or more; text stays in the packs at
   any size, where its versions are deltas of each other. Decided by the owner (2026-12-17), asked whether 0756's 1 MiB
   was right, *"I would think that this would be appropriate for nearly all binary files"*, then: *"go with binary over
   64 KiB"*. Why: most binary files a writer keeps are compressed already (jpg, png, pdf, docx, xlsx, zip), so a pack
   gains nothing from them, and sealed alone each version is sent once however often it is put back, and fetched alone;
   below 64 KiB that saves little, and each is an entry in every whole pack's tree. What it costs: a binary that deltas
   well (a Stata `.dta`, a SQLite file, a TIFF) is sent whole at each change; `.gitattributes` (`-binary`, `text`)
   keeps one in the packs. Each is sealed in parts of at most 8 MiB, under a folder of its name's first two characters,
   so no tree grows past a few hundred entries; a fetch asks for blobs by their bytes (the serving device gives those
   asked in order until they come to 8 MiB, the rest asked again), not a few at a time. A version already sealed, by
   this device or in a chain it read, is named again, not sealed again, so a whole pack holds each by name only; two
   devices that seal the same version at once each hold one. Nothing is sealed again when an epoch begins: a copy
   keeps the epoch it was sealed under. A copy's parts are bound to their place and to no device, so each chain may
   name the one copy; the id the opened file hashes to proves it. 0756's 1 MiB stays what it is: which past versions a
   device may let go of.

   **Named at random, not by a keyed hash** (step 5, 2026-12-17): the record first had `large/<epoch>/<id>`, `<id>` the
   version's id keyed by the epoch's key, so a reader could work out where a version is. The signer holds the epoch keys
   and offers no keyed hash, only sealing, so that way meant a new operation in the signer, its pipe and its fallback;
   a random name, said in the sealed envelope, tells someone who cannot open it as little, and a reader finds a version
   by the envelopes it has opened (`sealed-copies.json`, each version's copy, its own and those it read). A device that
   lets past versions go fetches one back from those (*Later*). `large`, `away`, `lent`
   and the block proofs go; checks that a carrier still holds what a device let go of stay what they are, hash
   challenges (letGo.ts), asked of a blob.
7. **Whole packs.** A chain of thin packs grows as the history does, and keeps the chains it names as parents as long
   as it is kept (item 3). So its device replaces the chain by one commit with no parent (`Kuraa-Sealed: whole`), its
   previous whole pack kept on `refs/sealed-before/…` until its next: that commit alone, not the thin packs after it,
   as a pack log keeps its older snapshot (step 1). That is the one move that is not a fast-forward. It does so:
   - once the packs since the chain's last whole pack come to as much as one would (as snapshots come now), and to a
     floor of 4 MiB at least (`WHOLE_LEAST`, the trial, 2026-12-18: a small history was made whole again every few
     kilobytes, its chain replaced under each fetch; a busy device's week still comes to one). Never by
     the clock: so a chain is never much more than twice the history, what is sent again stays a small share of what
     was written, a space that changes little is never packed again, and a busy one in step with what it writes;
   - and sooner, where a chain it names as a parent has been let go of (its signer reads the space no more): until
     then this chain alone keeps that one's objects. Its device knows its chain's parents, so this costs a look.

   A whole pack packs the history afresh, each version's delta against the best of all the others, so it is mostly
   smaller than the packs it replaces; a new device fetches one commit and its blobs; and once nothing reaches the old
   chain (its `sealed-before` moved on, and each chain that built on it has written a whole pack since), the sealed
   repository's collection clears it. (Changed by [0956](0956-the-sealed-repository-collected-by-what-is-kept.md):
   something always reached it, a quiet chain most of all, so the collection is Kuraa's, by each chain's own line from
   its tip to its whole pack; a chain's line it has passed goes, whoever names it.) What it costs: the whole history sent again to every carrier and every device
   holding the chain, two copies held until the next, and one whole copy for each chain until new packs share again
   (item 3).
   - Its pack is the whole history, not the files as they are: every commit the space's branches reach, back to the
     first, as 0073's snapshots were.
   - Its tree names again every `large/…` blob of the chain that those commits still reach: the same blobs, by their
     ids, so nothing is sealed or sent again, and git keeps them.
   - What no branch reaches any more (a branch taken away or forced back) is left out, as a collection leaves it.

   A device that let go of past versions never writes one (0756, *Whole copies* 7): its chain stays whole by its
   parents. How soon one comes, step 1 says.

   **A whole pack stands on its own.** It builds on nothing, so every object its branches reach is in it (its
   `large/…` blobs aside, which its tree names). Its device checks so before it seals it, by the pack alone, not by
   its own history; and a reader checks so again as it takes one in, in a quarantine that sees the pack alone, not the
   reader's own objects: else a reader that has the history would never see a hole, only a device new to the space
   would, by refusing it. A whole pack with a hole (a fault, or a device whose history is damaged) is refused, and said
   in the workspace's Health with whose chain it is; the chain is read no further, and its device mends its history
   from a whole copy (0826, 0860) before it writes another. Carriers check nothing of it, opening nothing: a broken
   chain costs them only room, within its signer's budget.
8. **A device builds on the furthest tip of its own ref.** Before it appends, a device takes its own ref as the devices
   it meets hold it. Where one is ahead of its own (a device brought back from a backup, or one that lost its sealed
   repository), it takes that tip, and seals what it has not passed on again on top of it: the sealed commits are
   wrappers it can make again, as it reads what it seals. So a device's ref never forks, and never needs a new one, as
   a pack log did (0830, 0859).

   *Built otherwise.* A device read no chain of its own, and the next it wrote after taking a further tip began again, in
   that tip's place everywhere. What it had written after the backup was made was then lost where only a server held it.
   And one that wrote before it met another device had a line beside the one held there: each refused the other's, and
   nothing said so, so its later work reached that server no more (both found in the audit of 28 December, by reading;
   shown by test). So, from 0.39.1:
   - a tip of its own further than it has, or on a line beside its own since that began, is taken, and **read back into
     its history before it writes again**, as another device's chain is read;
   - its chain then begins again with a number past both lines', so every device takes it as made whole since;
   - it does not wait for another device to merge what it read back, and it says in the log that it did this.

### Taking a sealed ref

A device fetches another's sealed refs into its sealed repository (as a fetch into a quarantine, objectCheck.ts), and
sets `refs/sealed/<space>/<device>` only:

- as a fast-forward of the ref it holds (or to a whole pack, item 7, from the ref's own device);
- where it is newer than what it holds, by the number its device signed in each sealed commit (`Kuraa-Sealed-Seq`, one
  more than the commit it follows on the ref, a whole pack's too): else anyone passing a chain on could put a device's
  older whole pack back in the place of its newer, as a whole pack need not be a fast-forward (found building step 3);
- where each new commit is signed by that device's signing key now;
- where that device's person reads the space now;
- within what it keeps of that signer (CARRY_MOST), counted as the bytes its refs reach in the sealed repository that
  the chains it names as parents (item 3) do not.

**A key cut since.** A cut names commits of the plain history, and says whether a commit counts by its ancestry there
(cuts.ts, `commitCounts`). A sealed commit is in no such ancestry, a carrier opens nothing, and a commit's time is its
maker's word, so no one can tell which sealed commits were made before the cut. So, as 0859 step 2 has it: what a
device holds of a ref when its key is cut it keeps, while that key's person reads the space; a carrier takes no new
commit signed by a cut key; a reader may, and judges each plain commit inside it by the cut, at the write gate, as now.

Who passed it on does not count, as device data has it (deviceData.ts, `adoptNow`). A ref of a signer who reads the
space no more is let go of a week after (UNREAD_GRACE_MS), and collected; what another chain reaches through its
parents stays until that chain's next whole pack (and only that, since [0956](0956-the-sealed-repository-collected-by-what-is-kept.md):
not what a chain still held reaches of its own past line).

### Reading a sealed ref

A device that reads the space opens, from where it left each ref, each new commit's `envelope`, its parents before it
(as git walks a history, oldest first), waits until the commits it `builds` on are in the history, opens its `pack`,
takes it in through a quarantine and checks what it reaches (`takePack`, `checkReached`; a whole pack by itself
alone, item 7), and sets `refs/kuraa/sealed-spaces/<signer>/<space>/heads/<branch>` as now. Packs from different
devices never match byte for byte (each packs what its branches reach, git chooses its deltas, every blob has its own
nonce), and need not: their objects are named by their hashes, each checked as it is taken in, so what two packs both
hold is the same, and each commit in them is still signed by whoever made it. From there nothing changes: the work is brought into
the space (bringing.ts) and judged commit by commit, by its signer's cut, at the write gate (gate.ts).

### What the chains hold

Together, a space's chains hold its whole history: every commit, tree and version, as each pack holds what is new
since those it builds on, and a whole pack the history entire. So a carrier is a whole copy of each space it carries,
which it cannot read. Until a chain's next whole pack it holds a little more: work no branch reaches any more.

A chain let go of (its signer reads the space no more) takes with it only what no one else took in: what readers took
in is in their histories, and in their own later packs or their parents. A device's own history keeps its work either
way.

## Tried first, in workspaces that choose it

Sealed refs come in as an experimental choice, beside the pack logs, before they replace them. Asked by the owner
(2026-12-17): *"what about making this optional (and marking the feature experimental)?"*, and, of the way below: *"yes,
add that to the record."* Why: carrying is where a workspace's safety lies (0849 and 0859 were both a server saying it
held work it did not), and a few weeks on real devices (a phone, a computer, a server, a link that breaks) find what
tests do not, while the pack logs are still there to fall back on.

1. **A workspace's choice, not a device's.** Unlike 0803's choice, which each device makes and devices that differ
   still sync, every device and carrier of a workspace must carry its sealed work one way: a server keeping pack logs
   cannot pass on a chain, nor the other way round. So the choice is the workspace's, written in its start when it is
   founded, as `sealed` is (0778, `StartState`), and every device and carrier follows it.
2. **Made when a workspace is founded, or by the owner switching one.** Off unless chosen. An existing workspace is
   switched only by its owner's word (item 6), and only one way: nothing is carried back to pack logs before step 7.
3. **Said experimental wherever it shows,** as 0803 has it: where a workspace is made (*Sealed refs (experimental)*),
   in the workspace's Health, and on the wiki's page for workspaces.
4. **Joined only by devices that know it.** A device of a release before it cannot join such a workspace, or sync in
   it, as a sealed workspace refuses releases before sealing (link.ts, `minProtocolFor`).
5. **An end set now.** Two ways of carrying in the code means every change to carrying is made, and tried, twice
   (0073, *Universal, not an option*). So within two minor versions of the release that brings step 6, sealed refs
   become the one way (step 7) or are taken out again, the workspaces that chose them carried back to pack logs. The
   pack logs' code is marked `TRANSITION(0868, until <that version>)` once step 6 is released, so that
   `transitions.mjs --due` names it.
   - **The one way a workspace is made sealed, from 2026-12-19** (the owner, after Stage 3 passed and the workspaces
     switched had run clean on 0.34: *"we can make sealed refs the default for new workspaces"*; then, with sealing
     itself made a choice, 0914: *"I don't think we should even offer to make new sealed workspaces with log packs.
     Sealed refs only option if sealed is picked."*). The box is gone from New workspace…: a workspace made sealed
     there, a copy or duplicate made sealed, and an unsealed one sealed by Seal… (the `sealed` operation, then the
     owner's switch, 6) all carry their sealed work on refs of their own. Every release that syncs at all knows the way
     (0.34's least protocol is past 30). Pack logs stay for the workspaces sealed on them before, until their owner
     switches them (6) or step 7.
6. **An existing workspace switched, by its owner.** Asked by the owner (2026-12-17), told that otherwise only new
   workspaces would be tried and the carrying over first run on every workspace at once: *"yes, add the switch to 0868
   and keep going"*. Why: it is step 7's carrying over, for one workspace, while every other one keeps its pack logs to
   fall back on, so the move is tried on real history, with a phone and a server, before it is every workspace's.
   - **The owner's operation `sealed-refs`**, in a sealed workspace only, as `sealed` is (0073, *Decided* 15): the
     owner's word alone, said once, never undone. Judged, the workspace's policy has `sealedRefs`, as a start that
     chose it does; a fresh start and a founding again carry it on.
   - **Every device follows it:** from then on the workspace needs `SEALED_REFS_PROTOCOL`, as one that chose sealed
     refs at its founding does. A device of a release before it reads the operation as no record it knows and is
     refused on the link until it is updated; what it wrote meanwhile comes in by its pack log.
   - **Each device carries over on its own**, as step 7 has it: a whole pack of each space it reads as its chain's
     first commit, and no pack log written again once reading chains is built (step 4). Pack logs already there, and
     those a device not yet carried over writes, are still carried and read until the trial ends.
   - **Said where the owner turns it on**, under Permissions beside how the workspace is read, *experimental*, with what it costs: about
     one whole copy of the history for each device, once, and devices of older releases left out until updated.

## What is git's, and what is Kuraa's

| Git's, used as it is | Kuraa's, as it is now | New |
| --- | --- | --- |
| A bare repository, blobs, trees, commits, refs; fast-forwards; collecting what no ref reaches | Kuraa's own packs and fetch on the link (packs.ts), refs hidden by who may read them | Sealing and opening a blob |
| Commits signed by SSH (`gpgsig`), checked by plain git | Saying refs moved (`refs` message) | A ref per device and space, moved by its own signed fast-forwards |
| Thin packs, and taking a pack in | Quarantine and checks (objectCheck.ts), the write gate, cuts, bringing | A service on the link for the sealed repository |
| | Epochs, lockboxes, the keyring | Which sealed refs are offered to whom |

Two git tools already work this way: **git-remote-gcrypt** keeps sealed packs as blobs on an ordinary git remote (its
one list of packs is raced by two writers; a ref per device has none), and **Radicle** keeps each peer's refs apart and
signed, held by seeds that store them (0073, *Elsewhere*).

## What a device that does not read sees

The sealed refs it is given: which space and device each is, how many commits, how large each blob is, which other
devices' pushes each push built on (its parents: roughly, whose work a device took in before it pushed), and when it
was given each (their own times are zero). That is about what a pack log shows now (its
length, its blocks' sizes, when it grows). Branch names, commits and files are inside the sealed blobs.

## What does not change

- Readers keep plain git (`refs/spaces/<id>/…`), merge, and judge as now; rooms, and the link's own encryption.
- Who reads a space, its epochs and lockboxes (0073, step 2; 0755).
- The policy's base on Autobase (0504), its Corestore and Hypercore's libraries. (Gone since, with
  [0903](0903-the-policy-settled-by-checkpoints.md): the pack logs are the last to use them, so step 7 takes out
  Corestore and RocksDB too.)
- Personal backups, copies of their device read plain (0757).

## Steps

1. **Measure**, on a copy of the owner's workspace (its `pack-logs/` is now about as large as its history: 4.5 and 4.9
   MB in one workspace, 2026-12-17):
   - its history packed as thin packs at the pace Kuraa commits (30 s idle, 5 min most, `DEFAULT_TIMINGS`): the
     chains' bytes beside the pack logs', month by month, and when item 7's whole packs come;
   - the same with packs building on their own last pack alone, to show what the parents of item 3 save, beside what
     they tell a carrier;
   - how many sealed objects a busy day makes, and what a repack of the sealed repository costs;
   - how long a new device takes to fetch and open the chains, over a link that breaks;
   - what Hypercore does for the pack logs that becomes Kuraa's code again (a chain checked as only growing, sparse
     and resumable fetching, clearing), and about how much code each is.

   **Measured** (2026-12-17), on copies of three of the owner's workspaces: `spikes/sealed-refs/`, whose README has
   the tables. What a carrier holds is counted as what the refs reach, as git keeps it.
   - **Parents (item 3) make the chains small.** In the workspace 17 devices write to, the parents cut what is sent
     from 256 to 32 MB and what a carrier holds from 238 to 30 MB. In one written by one device they halve the packs.
     Without them, chains would hold more than the pack logs do.
   - **Parents also keep old packs.** A chain keeps what it built on until its own next whole pack, and a device that
     pushes a few times and goes quiet never comes to one. So in that workspace whole packs free almost nothing: a
     carrier holds 30.4 MB of the 31.7 MB ever sent, and a new device fetches it all, where the history packs to 17.9
     MB. About 1.7 times the history, growing as it grows; `pack-logs/` on disk there is 90 MB, 5 times.
   - **`sealed-before` on the previous tip holds more than on the previous whole pack alone:** a fifth more where few
     devices write, almost nothing where parents keep the old packs anyway. With parents and the previous whole pack, a
     carrier holds 2.8, 2.7 (plus large files once) and 30.4 MB, against `pack-logs/` of 4.6, 66 and 90 MB on disk.
   - **Large files sent once by id (item 6)** spare what git's thin packs send again: a file taken out and put back is
     sent again, as the pack logs did. One workspace's 11 jpgs, imported three times, cost 103 MB, against 36 MB by id.
   - **Whole packs (item 7) come about weekly** on a busy device, none on a quiet one. A new device takes one in within
     0.2 s, against 73 s for the same history as 1,695 thin packs.
   - **A busy day** made 552 pushes, 1.3 MB, about 2,200 sealed objects. No push came near 8 MiB without its large
     files (the most 1.15 MB). A repack of a sealed repository as large as the busiest workspace's history took 2.7 s,
     its collection after a whole pack 0.44 s.
   - **Hypercore's part** becomes about 400 lines of Kuraa's code, in place of about 450 its model needs now: the
     signed chain checked as only growing, the `kuraa-sealed-pack` service with blobs fetched one by one, held blobs
     looked up, clearing by refs and git's collection. Corestore stays, for the policy base.

   Decided from it, by the owner the same day: `sealed-before` keeps the previous whole pack alone (item 7); the
   parents stay, what they save (8 times, where many devices write) outweighing what they tell a carrier of who took in
   whose work; 8 MiB stays,
   as no push comes near it and a broken link loses no more than that. **Done.**
Steps 2 to 6 are built for workspaces that choose sealed refs (*Tried first*), the pack logs going on unchanged in all
others; step 7 ends the trial.

2. **The choice and the write side:** the workspace's choice in its start, where a workspace is made, labelled, and in
   Health (**built**: `sealedRefs` in the start, signed, carried by a fresh start and a founding again; *Sealed refs
   (experimental)* in Add a workspace; said in How it is kept; PROTOCOL 30, such a workspace synced in only from it,
   `SEALED_REFS_PROTOCOL`; until the steps after are built, such a workspace's sealed work goes on in pack logs); the
   sealed repository; sealing a pack into `envelope` and `pack/…` blobs; the commit, signed,
   on the device's ref, with its parents (item 3), built on its furthest tip (item 8); the sealed repository repacked in
   housekeeping. **Built** but the parents and the furthest tip, which need others' chains taken in (step 3), so come
   with it: `sealedRefs.ts`, a chain written beside each pack log in such a workspace (nothing reads it yet); parts
   sealed by the epoch's key, each bound to the workspace, space, device and path (the commit's signature binds them to
   it); a whole pack first and by the size rule, the previous whole on `sealed-before`; housekeeping after each.
3. **Offering and taking sealed refs:** the `sealed` field, the `kuraa-sealed-pack` service and fetching a blob at a
   time, the checks of *Taking a sealed ref*, the budget. **Built**: `sealed` in the hello and `refs` messages, said
   again as a chain moves; the sealed repository served on the link under `kuraa-sealed-pack` (`sealed=1`, a protocol
   of its own on packs.ts's frames) to every device let in; a fetch in two parts on one stream, the new commits and
   their trees as plain objects, then the blobs they name that are not here, asked for by id four at a time and each
   kept as it comes, so a fetch broken off is taken up at the blob it broke at (a device gives only blobs of the
   commits it sent); each ref then taken as checked, the signed number among the checks, and each commit as one is
   made (an `envelope` and parts `0001` on), all of it here; CARRY_MOST counted as the bytes of the signer's chains, a
   chain over it neither fetched nor taken; a device's own chain, further on another, taken, and its next written whole
   on it (item 8). Left: the parents of item 3, which need a chain's envelopes opened (step 4), and letting go of a
   signer's chains once its person no longer reads the space: built in step 7, part 4, on a base's word, not after a week.
4. **The read side:** opening, taking in, setting `refs/kuraa/sealed-spaces/…`, in place of `takeFrom`; then no
   pack log written in a workspace that chose sealed refs, and **the switch** (*Tried first*, item 6), as without
   reading chains a workspace switched could not stop writing pack logs. **Reading built:** each other device's chain
   of each space this device's person reads, read from the commit after the last read (`sealed-read.json`), or from its
   whole pack where it was made whole since; envelope and parts opened by the epoch's key where they are bound, put
   together, and taken in as a log's pack is (`SealedPacks.takeIn`), its branches on the signer's
   `refs/kuraa/sealed-spaces/<key>/<space>/`, from where bringing.ts brings them in unchanged; a pack whose commits it
   builds on, or whose epoch, is not here yet waits, read again as chains are taken and keys come. Its own chains a
   device does not read. In such a workspace no pack log is written, and a log's pack of a device whose chain of the
   space is read here sets no refs (a log from before a switch, older than the chain). Tried between two readers'
   devices with spaces by sealed work alone: a space brought both ways, and a merge, with no pack log on either.
   **What a server holds built:** in such a workspace a server says with its health, beside 0849's `logs`, the commit
   of each device's chain of the workspace's history it holds (`chains`, said again as it takes one); a member's latest
   work is held once its chain's last commit has its branch at that commit or past it, and the server holds that commit
   or a later one, by the number it was signed with: as a log held to where the pack with it ends. Tried on the chains
   alone; untried with a server on a link. **The parents built** (item 3): a commit names its last, then the commit
   of each other device's chain it read since its last push (`named` in its state), and its pack builds on what each
   left the space at (kept as each is read); a chain is followed by its first parents, in taking (signatures), reading
   and counting (CARRY_MOST), the commits of other chains in its ancestry taken only whole, as made; a device reads
   those it names first, each checked by its own device's key now, so one that holds that chain's ref no more, or never
   did, reads it all the same. A chain's first commit stays a whole pack (not built on the chains it took the space
   from, as 0757 has a log's: later, where a first whole pack is found to cost). **The switch built** (*Tried first*
   6): the owner's operation `sealed-refs`, judged only from the owner, only in a sealed workspace, once; *Switch to
   sealed refs (experimental)…* for the owner under Permissions, beside how the workspace is read (not in How it is
   kept, which says facts and offers no action), asked first, said once done; on the wiki's page for workspaces. Tried
   between two readers' devices with spaces by sealed work alone: work before it by pack logs, then refused to the one
   who is not the owner, made by the owner; each device's chain begun, and the next change carried by it with no pack
   log written again. **Done**, but for step 3's letting go of a chain no longer read.
5. **Binary files one by one** (item 6). **Built** (2026-12-17): which by `binaryFiles` (git's zero-byte test, the
   attributes over it), left out of the pack git writes (thin or whole) by taking it in apart to learn each entry's id
   (a version may be a change of its last) and writing the pack again without them (`packLeaving`: libgit2 writes no
   change by offset, so the rest stand as they were); each sealed in parts by a random name, or a copy held named
   again; the shape checked with `large`; a reader opens each, checks its id and writes it into the history before the
   pack. The fetch asks by bytes. Not built: a device that let go of past versions fetching one back (*Later*); `large`,
   `away` and lent blocks are the pack logs' and go with them (step 7).
6. **Whole packs** (item 7), each checked as standing on its own by its writer and its readers, a failed one said in Health.
   **Built** (2026-12-17; the whole packs themselves since step 2): a whole pack is taken in apart, in a quarantine that
   sees none of the device's objects, and every object its branches reach looked for in it, its binary files aside
   (item 6, named by its envelope); by its writer before it seals it, and by each reader before it takes it in. A writer's
   with a hole is not written, its chain left where it was, and tried again at each change; a reader's is refused, its
   chain read no further until it moves (a later whole pack); each said in the workspace's Health with whose it is
   (`sealed-refused.json`, cleared once one stands). Mending the history is 0826's and 0860's, as ever; nothing here
   starts it. **Done.** Mended in the trial (2026-12-18): the owner's workspace switched refused its own whole pack
   ("missing delta bases"), as a pack keeps an entry stored as a change of a binary file left out (a version of a picture
   under the size, of one over it), which a reader has before the pack but an empty quarantine did not. Checked now with
   the binary files it names beside it: the writer's with those its kept entries are changes of (`packLeaving` says
   which), a reader's with all it names, opened first. Tidied the same day, from the Mac's log: its own chain, said by
   the phone behind its own (as every push leaves it), was logged as not taken at every refs message, now passed over
   in silence; and the whole-pack floor (item 7). The pack logs' code is marked `TRANSITION(0868, until 0.35)` (*Tried
   first*, item 5: step 6 shipped in v0.33.0). From the server's log on v0.33.1: any chain said behind what is held,
   by its device's number (which runs on across its whole packs), is passed over in silence too, as the phone, waking
   each quarter hour, says the Mac's chain as it last saw it; a chain moved back is still not taken, only not logged.
   From Stage 3 the same day (the phone joining App Testing by a link, only the server on): the join failed, "the
   server offered a history that does not hold what the link's maker had". The server still held the plain copy it had
   before the workspace was sealed (0832 keeps it until a member's sealed packs it carries are known to hold it), and
   offered that. Mended: a joiner of a sealed workspace sets such a copy aside and starts with none (0846), its history
   read from the chains by the key in the link, as from a server that offers none; a server counts the devices whose
   chains it holds among those whose packs it carries; and two first uses of the sealed repository at once share one
   `init` (the second failed on git's lock). Still open: what a member said in the clear is known only while the server
   runs (0832), so a server restarted since keeps that copy for good. The phone's join then waited empty: it had been
   under 1 GB free for a moment as it joined, and the room a chain may bring was that moment's, measured only by a
   fetch of branches, which a sealed workspace's server never answers; every chain was refused while the app ran, said
   as the server's fault. Mended: the room measured at each fetch of chains, and said as this device's. Its history then
   waited on the workspace's policy, which its commits named and only the Mac could answer for, and came once the phone
   was open while the Mac was on; meanwhile the phone showed an empty workspace and said nothing but a passing note, as
   it opened. Mended in part: while a copy waits for its history (0846) its host says why (the disk all but full; the
   policy, the devices named whose work waits on it; connected, its history coming; or no device online that has it),
   and the app says it under the workspace's name, in a band that stays until it has come, and on its row in the menu
   of workspaces (`ConnectionInfo.waiting`, shell.surfaces 2.7). Why its history waited on the policy at all, a
   commit's trailer naming policy from before the workspace's fresh start (0712), is left to a record of its own (0898,
   built: such policy is not waited for). Three gaps the stage left, mended after: a server restarted since sealing
   keeps no plain copy for good, as a member's device whose latest work it holds sealed says back which of the server's
   own plain heads that work holds (its own commits, nothing it did not know), and the server lets them go as it would
   for heads said in the clear; a copy of one of your workspaces dials its servers where they take TCP, and waits for
   your computers only a while where there is a server (0789); and a copy waiting for its history begins no new
   document, whose text would be written into the workspace once the history came (0846). And a fourth: a server that
   let go of its plain history kept its objects for good, as only a fetch or a commit packs a store anew and such a
   server makes neither (App Testing's, 6,336 objects, 18 MB, with no ref; its index still listing 422 files, and their
   files in its folder, as its refs had been taken by hand). Mended: where no ref at all is left, each time it
   looks at what to let go of, the server takes what the index still lists out of the folder and the index, then every
   object and the reflogs (`dropUnreached`). Where some other ref is left, nothing is taken until the next time. (Once
   each run and after each let-go, until 28 December: a fetch under way as the workspace was sealed left its ref just
   then, nothing was taken, and nothing asked again, so the server kept the history readable until it was restarted.
   What such a fetch leaves is looked for now after each sync.)
   From the Mac's log the same day (the Issues review): another device's chain refused at every fetch, "not a
   fast-forward of what is held, nor a whole pack", eight times since the morning. A device writes on its whole pack at
   once, so a holder that missed the moment the whole pack was the tip is offered it only with packs on it: neither a
   fast-forward nor whole at its tip, refused until the next whole pack happened to be the tip as it fetched. Mended: a
   chain whose own line (its first parents) comes down to a whole pack of that device numbered past what is held is
   taken as that whole pack would be; one no newer is a fork (item 8), refused, its numbers and first commit said. A tip
   refused for what it is (a fork, or a commit not a sealed pack of that device) is fetched no more while the app runs;
   one refused for whose it is, the room, or a fetch broken off is asked again.
   On v0.33.3 (the same evening), a copy of App Testing from You on the phone, the Mac closed: it reached the server at
   once (0789, step 6), and was turned away there, "not in this workspace", for as long as it tried. A copy is a new
   device key of its person, signing with their key; all it has to show is its word that it signs with that key, as the
   person's vouch for the key is known already. The server weighs what a device not known sends only where it could show
   it is in (`mayProve`): a vouch new to it, a server's key, a link's join; not a person's key it holds a vouch for.
   Mended: that too is weighed, and weighed in full as any proof is.
7. **The trial ended**, by the end set in *Tried first* (item 5): sealed refs made the one way, or taken out. Made the
   one way, every workspace is **carried over**:
   - **each device on its own** writes a whole pack (item 7) of each space it reads as the first commit of its ref,
     and is done once the ref is there. No device waits on another, and each chain holds the whole history by itself.
     About one whole copy for each device, once: half what carriers hold now (two snapshots a log), and what item 7
     comes to anyway. A device that let go of past versions begins its chain on another reader's, as item 3 has it;
   - **no pack log is written again** by a device that has carried over. Its own work is in its history, so its whole
     pack holds it, and nothing of its old log needs reading;
   - **pack logs are still carried and read**, by today's code, unchanged: what a device not yet updated still writes
     comes in, no release stops another syncing, and a lost device's last work that only carriers hold stays where a
     recovery finds it (0830, 0863);
   - **they go at the transition's end**: their code, their store and the `pack-logs` message are marked
     `TRANSITION(0868, until …)` two minor versions after the release that carries over (0754's default), and go when
     `transitions.mjs --due` names them.

   PROTOCOL not raised (2026-12-19): every release that syncs at all knows sealed refs already (0.34's least protocol is
   past 30, as *Tried first* item 5 has it), and pack logs are still carried and read until the transition's end, so no
   device of a release since stops syncing with one that has carried over. The carrying over is still a cost for the
   whole release, in bytes and time on every device, said in its notes.

   **Step 7, in order** (2026-12-28; the owner, of this plan: *"yes, update 0868 and start on the missing-key case"*).
   What changed since step 7 was written:

   - **No device of a release before syncs at all.** The least protocol is the protocol itself, 36, not yet released
     (0.38.0 speaks 35). Carried over in the release that brings 36, every device that syncs writes chains alone, so pack
     logs need not go on the link for two versions more: each device reads those it holds once, on its own disk. This
     takes the place of the last two points of the carrying over above, and of the paragraph before this one.
   - **Pack logs are all that uses Corestore and RocksDB** (*What does not change*), and what
     [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md) does for them goes too: several workspaces'
     logs on one connection, and logs that do not open on a computer restored from a backup.

   And what still travels by pack logs alone: **your settings' store** (0830), sealed and never switched; **spaces sealed
   in a workspace not sealed** (0938); and **past versions a device let go of** (0756), fetched back from a carrier and
   proved held by it through its logs' blocks.

   1. **A space whose key does not open here.** Found on the owner's Mac: in a workspace on sealed refs since the 18th it
      had begun no chain, and nothing said so. The space's latest epoch, made by the phone, had no lockbox for anyone. From
      [0871](0871-nothing-sealed-to-a-box-key.md) a device whose person's identity had named no X-Wing key made an epoch
      sealed to no one, itself among them; it held the key in memory until it stopped, and every device then waited for
      it for good. (That the phone made this one so is read from the code and what the Mac holds, not from the phone.) So:
      - an epoch is sealed to a key its maker has, always: to the device's own where none of its person's is named, or
        here; a device with no such key makes none;
      - an epoch sealed for no one, as far as a device knows, is not waited for: a new one is made, following the latest
        that open there. One sealed for others is waited for, as before;
      - a device that can seal nothing of a space for want of its key says so in its log, and in Health and the sync
        light as a key long awaited is (0777), which now counts chains as well as pack logs;
      - each device looks at its chains once as it starts, not only at its next change: one with none begins it then.

      What was sealed under a lost epoch stays closed; the device that wrote it has it in its history, so in its whole
      pack. *Built.*
   2. **Your settings, and spaces sealed on their own, on chains.** `sealedRefs` no longer asked: a space that is sealed
      goes on a chain. A server lets go of a space it held plain once the chains it holds have it, as it did by the logs.
      So:
      - every workspace sealed on pack logs goes on as each of its devices starts, nothing asked: the owner's switch and
        its words are gone, and what a policy says of `sealedRefs` is read still and changes nothing;
      - in a workspace sealed in part, a space's chains are said and served to its servers and to the devices of those who
        read it, and to no one else; in a sealed one, to every device, as before (item 5);
      - a server takes what a device said in the clear as held only where it holds that device's chain of that very space;
      - a device that let past versions go (0756) names each by its sealed copy in a whole pack. One with no copy here is
        had from another device and sealed, never written into the history again; until it can be had, no chain is written,
        Health says so, and it is tried again as a device is met or a chain read. Before this, such a device could neither
        begin a chain nor make one whole again. Reading another's whole pack, it checks those it let go of by the copies
        the pack brings, where it fetched each back first, and refused the pack where one could not be had.

      Pack logs are written no more; those there are said, carried and read until they are carried over (5). *Built.*
   3. **Past versions.** Let go only on the word of a whole copy that reads the space, never a carrier's; those let go of
      against a carrier's log fetched back before that log goes. Fetching one from its sealed copy stays under *Later*.
      So:
      - a round of letting go asks whole copies alone. Where only carriers are linked (a sealed workspace's server, say),
        nothing is let go of and nothing asked; the challenge about a log's blocks, and its answer on the link, are gone;
      - what was let go of on a carrier's word is fetched back first at each round, whatever the device's setting, while
        there is room on the disk: from the log's blocks, opened here, else from a whole copy. It is let go of again only
        on a whole copy's word, so a phone whose workspace has only a server beside it keeps its past versions from then;
      - no more of a log's blocks are lent to a carrier, and those lent are not fetched back: this device has read what
        they hold, so the log can go without them;
      - Health counts a server as keeping the whole history only where it reads the workspace. It counted a sealed one's
        too.

      Found on the way, there since 0756: a device set to keep its past versions again took those let go of off its list
      without fetching them, as the host's own repository says it has every version listed. It lacked them from then, and
      knew it only as its history was next checked (0826), which mends it from a whole copy. *Built.*
   4. **A chain let go of** once its signer reads the space no more and a base holds it (*One full copy for a space,
      shared*, which comes with it). So:
      - each device looks at the chains it holds as it starts, and as who reads a space changes. One whose signer reads its
        space no more is from then neither said nor served, as no device would take it; read again, it is said again, and
        nothing is sent twice. A key cut counts as its person's, who may read the space still;
      - it is let go of, and collected, once a base says it holds all of it: a base here that some chain still said begins
        on, signed by its maker's key as it is now, its maker someone who reads the space, not the one
        who left. Never by the clock. Without such a base it is kept, however long, as it may be the last copy;
      - where the policy does not say who reads (none here yet, a space it does not name, a device not known, this device
        out and listening), it stays as it was. A device never lets go of a chain of its own, whose numbers run on;
      - a device that still says a chain another let go of is not asked for it;
      - who reads each space, not only which are sealed, is what a device looks at as its policy is read again: someone
        given a space has its chains taken then, not as something next moves. Not while it joins, as its history comes first.

      First built with a week's wait, and every chain that named the one let go of made whole again; both taken out for the
      base (2026-12-28).

      A person leaves a space by leaving the workspace, or a group it is read by; a file given other readers goes to another
      space, and its old one's chains stay. A space no one left can open stays too, on servers and all, until someone takes
      it out by hand (the owner, 2026-12-28); nothing in the app does that yet. *Built.*
   5. **The logs let go of**, each only once its work is on a chain, never by the clock. No log is written any more, and every
      device that may link (36) writes chains, so none grows. So:
      - a device that reads a log's space sees so by itself: it has read the log to its end, and each branch and shelf the
        log left the space at is held by this device's own chain. Or the log's own device has a chain, read here, which
        began with all it had. It then deletes the log, notes that it did and which chain holds it, and says so to the
        devices it meets (`held` in the `pack-logs` message: the log, the chain, its number, how far the log was read);
      - one that does not read the space, as a server, goes by such a word, from a device whose person reads it, once it
        holds that chain as far as the word says, and has no more of the log than the word covers;
      - one of its own is let go of the same way, by its own chain, and with it those it wrote under keys it has no more;
      - a log that holds a past version still to be had back (part 3) waits for it, on the device that let the version go,
        unless a chain it holds has a copy. A server can't know who still waits, and deleted such a log on a reader's word.
        The chain that word names holds each such version, sealed, but it was looked for only in the logs, so it was as
        good as gone where no device that reads the space was there to give it. A version let go of is now had back from a
        chain here first (`versionHere`), asked of no one. A text file of 1 MB or more is in a chain's pack and not a copy
        of its own, so it still comes from a device that keeps every version (the audit of 28 December);
      - a log said again is not taken back, but where it is said to be longer than it was: then it is read on from there;
      - a log whose signer reads its space no more is no longer let go of after a week by those who carry it: as a chain
        (part 4), it goes once its work is held;
      - the shelves of a device that has no chain, one away since before chains, are in no chain but would keep its log for
        good. Each reader's chain now carries those a log left here, until that device has a chain or is out. A shelf of
        one who is out counts for nothing, here or in what a base says it holds (*One full copy*): no device keeps it;
      - the logs' folder is deleted as Kuraa next starts once the last is gone: only where what is kept of the logs
        (`pack-logs.json`) was read and lists none. Set aside as unreadable, or not there, it was taken for none listed,
        and the folder went with every log in it, a carrier's among them (the audit of 28 December). It stays then, and
        the log says so;
      - what stays is said in Health, whose and why, a week after the device first looked. On a server, in its own.

      Not one of the carries (0754), which run as a workspace opens and say in Health at once what they could not: this waits
      on what other devices hold, so it is looked at as chains, logs and words come. *Built.*
   6. **Tried** on a copy of the owner's state (`dev/scripts/trial-on-copy/`), then on the owner's Mac, iPhone and
      server.

      *On the copy, 2026-12-28*, eight workspaces, the copy linked to no device but a server of the trial's: all opened, no
      chain damaged or refused. The logs of the busiest (142 MB) and of two more all went. Its first base was made in
      each space. A server let into the busiest took 15 of its 20 chains, whole. The five others are of
      devices whose key was cut, which a carrier takes no more (*A key cut since*): all their work is in this device's own
      chain, which the server has. Three faults found, mended:
      - a log was read only where another device said it. The last to hold one, hearing of it from no one, never
        opened it, and kept it for good as "not read to its end". It opens and reads it itself now;
      - a device carried to its one key (1040) kept its own log for its shelf under the key it had before, which no chain
        of its own takes in again. Its chain under that key, read here, answers for the log now, as it did for others';
      - a chain read before its number was kept with it was in no base's word. The number is read from its commit.

      Two logs stay, as they should: a device joining on 2026-12-16 wrote before the workspace's history had reached it, and
      what it wrote, a history with no commit in common with the rest, was never merged.

      **A duplicate goes without the sealed copies and logs** of the workspace it was copied from (Duplicate…, and Open a
      folder… on a duplicate; the owner, 2026-12-28). It has spaces of its own, so nothing in it read them or let go of
      them: 132 MB in one of the owner's. A fork keeps its spaces, and them. Those in duplicates made before go as Kuraa
      next starts (`carries/copies-unsealed-data.ts`), where the workspace they are of is on the device too, and none is
      of a space of the duplicate's own. Elsewhere they stay. *Built.*

      *On the owner's Mac* (2026-12-28, a build of `main`, over 0.38.0's state): all eight workspaces open within about
      ten seconds; nothing damaged, refused or lost, every branch holding all it had and every document as it was. In
      the first half minute 30 pack logs went (four of them the settings') and two stayed, those of the copy's trial that
      hold work nothing merges (*Not decided*), and the duplicate's 132 MB went. *Done.*

      *On the owner's iPhone* (2026-12-28, a build of `main`, over 0.38.0's state, copied first): all six workspaces open
      within 13 s, every pack log let go of within half a minute but the same two, nothing said damaged. Each branch is
      at the same commit as on the Mac, and the documents are the same. The week's reading of every object is not timed
      there yet: it falls due from 29 December, in the busiest workspace on 2 January, and the log
      says how long a check in full took from the build after (`history checked in full: …`). Since
      [1081](1081-history-read-through-a-little-at-a-time.md) nothing falls due by the week: the phone reads through a
      little at a time, and says how long it took as each pass ends (`history read through: …`).

      *To do: the check timed on the iPhone; the owner's server.*
   7. **Taken out**: `sealedPacks.ts` but for what chains use of it (taking a pack in, and when a space moved), the
      `pack-logs` message, the switch and its words, Corestore and RocksDB.

## One full copy for a space, shared (2026-12-28)

> The owner, told that each device's chain holds the whole history: *"Isn't that extremely inefficient?"*, then
> *"Doesn't this grow exponentially with number of users?"*, and, of this: *"yes, hold part 4 and write up the design."*
> Decided the same day: *"yes to all three"* (the three at its end), then *"yes, go ahead and build the shared base."*

### What is wrong

Each device's chain begins with a whole pack of its own (item 7). So what every device holds grows with the number of
devices, and what they hold and send together with its square. Item 3 had a chain's first commit build on the chains it
took the space from; it was built as a whole pack always, which is simpler.

Measured on the owner's Mac, 2026-12-28, what the chains hold, by sizes alone (a binary file told by its exact size, so
the last column is an estimate):

| Workspace | Chains | Whole packs | Thin packs | Binary files sealed | of them, held again |
| --- | --- | --- | --- | --- | --- |
| The busiest | 11 | 40.0 MB (3.6 to 4.1 each) | 2.5 MB | 203 MB | 130 MB |
| One of few devices, made whole apart | 2 | 2.1 MB | 0 | 61 MB | 31 MB |
| Another copy of it | 4 | 4.1 MB | 0 | 31 MB | 0 |

**The binary files cost more than the text.** Item 6 has a copy sealed once and named again, but a device names only a
copy it has read; one that begins its chain before it has read the others' seals every file again, and its whole pack
keeps those copies for good. In the busiest workspace each of about 151 files is sealed up to four times. Sharing one
full copy, its 246 MB of chains would be about 80: 4 of text, 73 of files, 3 of thin packs.

### What it decides

1. **A base** is a whole pack as now (item 7), made by one device and begun on by all: a sealed commit with no parent, that
   stands on its own, on its maker's chain. Its message says its generation too (`Kuraa-Sealed-Base: <n>`), one more than
   that of the best base its maker has here. A whole pack from before this says none, and is no base.
2. **Every other chain begins on it.** Such a chain's first commit (`Kuraa-Sealed: based`) has the base as its first
   parent, and its pack holds only what its device has that the base does not: mostly nothing, some hundred bytes. It
   replaces the chain's old line, as a whole pack does now, by the same number that only grows. A chain's line, by first
   parents, then runs from its tip through its thin packs to the base, so what is kept, counted, served and fetched by
   that line (0956) takes the base in with it, and a base many chains begin on is one commit, held and sent once.
3. **Only a device moves its own chain.** It moves once it has read the base, checked by the base alone that it has no hole
   (item 7), and made its first pack from there: base and pack together hold all its line held. No device's word lets go
   of another's work, a base's maker's least of all: a base that lacks something is made up for by each chain that has it.
4. **Which base:** the highest generation; of two alike, made apart by devices that had not met, the lower commit id. A
   chain moves to a better one as its device meets it, and the other goes once no chain begins on it. A device moves only
   to a base it can open.
5. **When one is made:** as the thin packs of all the space's chains, since the best base, come to as much as its text
   does, and to 4 MiB at least (WHOLE_LEAST), counted for the space where it was counted for each chain. By a device
   that has read every chain of it here that it can; it waits a random few minutes first (BASE_WAIT_MS), so that mostly one
   makes it. Where a space has no base, by the first device to seal it. One that let past versions go (0756) may make one
   too, naming each by its sealed copy (step 7, part 2). Where one cannot be made (a hole, a past version not to be had),
   what is new goes on thin packs as ever, and it is tried again an hour later at the soonest.
6. **A device away keeps its base.** Its chain goes on from the base it began on, which every device keeps, until it is back
   and moves. As a base comes only when about as much has been written as the last held, the bases kept each are a good
   part larger than the one before: together a few times the newest at most, however many devices are away. They name the
   same sealed copies of the binary files, so those are not held again.
7. **Whose a base is does not matter once it is made.** It is taken on the word of the chain that begins on it, signed by its
   own device, which names it by its hash and has checked it. So it stays when its maker leaves or changes its key.
   Each commit in it is still judged by who signed it, as ever. In what a device carries for another (CARRY_MOST, 20 GiB), a
   base counts in full for each chain that begins on it, though it is held once: a carrier so bounds what any one device
   has it keep, without asking whose a base is.
8. **A copy to go back to:** a device keeps the base its own chain was on before until it next moves, as it keeps its
   previous whole pack now (`sealed-before`), and says it to no one.

A carrier still opens nothing. It takes a chain begun on a base only once that base is here whole.

### What it changes of part 4

- **No chain is made whole for one let go of.** What another names of it is thin packs, which go at the next base.
- **A chain is let go of on a reader's word that it holds it, not after a week.** A base says which chains its maker had read,
  and how far (`Kuraa-Sealed-Holds: <device> <number>`; who took in whose work the parents tell a carrier already): each
  whose every branch, as its maker read it, is reached by what the base holds. The chain of someone who reads the space no
  more goes once a base made by someone who reads it now says so (step 7, part 4). It costs little until then, being mostly
  thin packs.
- **The shelves of someone who left count for nothing** in what a base says it holds, as no device keeps them once their
  device is out. As first built they counted, so in the everyone-space the chain of someone who left never went (changed in
  part 5).

### What it costs

- **One full copy on each device where there were as many as devices.** Every device and the server still hold one each,
  and git finds a damaged object by its hash; but a device with a damaged base has it from another device, not from
  another chain beside it.
- **A chain is read with its base.** One whose base does not open here waits, as a pack whose key is not here waits now.
- **More thin packs to read for a new device**, from every chain since the base: up to a base's worth in all, where it was up
  to that for each chain. Measured below.
- **The format changes**, so it goes in before protocol 36 is released: no device before reads a chain begun on a base.
  Whole packs from before are not bases: as each device starts, one makes the first, about 4 MB in the busiest workspace
  and its files named again, and the others move to it.

### Measured

Simulated 2026-12-28, devices writing one space in turn, a third of them gone for good after their first change, on the code
before and with this:

| Devices, changes since | | Full copies | A server holds | A new device takes | Sent in all |
| --- | --- | --- | --- | --- | --- |
| 5, 30 | before | 5 | 2.9 MB | 2.9 MB, 2.8 s | 14 MB |
| | shared | 2 | 2.1 MB | 2.1 MB, 0.9 s | 11 MB |
| 20, 30 | before | 20 | 7.7 MB | 7.7 MB, 5.5 s | 134 MB |
| | shared | 2 | 2.5 MB | 2.5 MB, 2.1 s | 46 MB |
| 100, 5 | shared | 3 | 6.3 MB | 6.3 MB, 8.0 s | 993 MB |

The history itself is 1.6 to 1.7 MB in each, and the new device had the whole of it each time. A hundred devices on the code
before, with a full copy each, were not run.

The busiest workspace's own history (a local clone, 2,394 commits, 73.4 MB as git packs it), sealed by six made-up devices
taking turns over its last commits: one full copy, 76.8 MB held by a server, where its real chains are 246 MB; made in 13
seconds; a new device had it in 8 seconds and read it in 14, every object there. Not shown by either: real links, phones,
and the move of chains already there to their first base, which are the trial's (step 7, part 6).

### In steps

1. Bases read, taken, kept, served and counted; the sealed-ref tests with chains begun on another's. *Built.*
2. Chains begun on a base and moved to a better one; bases made for the space; two made apart settled to one. *Built.*
3. Part 4 changed as above. *Built.*
4. Measured and simulated (above). *Done*, but for the trial on a copy of a whole workspace's state, which is part 6's. Then
   part 5.

### Decided by the owner (2026-12-28, *"yes to all three"*)

- Built now, before part 5, which writes chains on every device that has none yet; 36 ships the format.
- A chain let go of on a reader's word that it holds it, not after a week.
- A space no one left can open is kept until someone takes it out by hand.

## Damage looked for, and mended

The owner's (2026-12-28), before the logs' code is taken out (step 7, part 7). Devices compare their chains by the last
commit's id, which says nothing of whether the bytes under it can still be read. So a chain damaged on a disk took nothing
again, and no one was told; and a new device could not have the whole from it. *Built.*

1. **Looked for** as the history people read is (0826), at the same times: each day, and a minute after Kuraa starts, that
   every object a chain needs is there; once a week, each object read, too, and checked against its id. And soon after a
   device could not read something it was asked for.
2. **A damaged object is taken out**, it alone, so that it is one not there, which everything else already knows how to
   treat. A damaged previous full copy (`sealed-before`) is let go of, as it is a spare.
3. **A chain that lacks something is as one not held**: not said to other devices, not served, not said to be had. So the
   next device met that has it gives what is missing, by the same fetch that brings a new chain, and nothing else. A
   device that has given all it has of it is not asked again for the same. No device is asked to do anything new, so
   `PROTOCOL` stays as it is.
4. **Where no device has mended it for an hour**, one that reads the space seals the work again from its own history: its
   own chain begun again, on the space's full copy where that is sound, else as a new one; and in place of another's
   chain, a new full copy that says it holds it, where all of that chain was read here. The hour is only so that a full copy
   is not made for what a device about to connect would bring; nothing is deleted by it.
5. **A server mends by fetching alone**, as it opens nothing: from a member's device that has the chain, or by the new
   full copy one makes.
6. **No chain or log is let go of on the word of a damaged copy** (step 7, parts 4 and 5).
7. **Said in Health** only where still not mended after the hour, and no sound full copy holds the work.

What it cannot mend: work whose only copy anywhere was the damaged one, never read by a device that reads the space.

## Not decided

- Whether a reader keeps the chains of spaces it reads, which it holds plain too, or only its own, leaving the rest to
  carriers.
- Whether the sealed repository is served on the link as a second service or as a field of the first.
  *Settled by its step 3: a service of its own, kuraa-sealed-pack.*
- What, in the trial, says sealed refs are ready to be the one way: weeks of use in a workspace with a phone, a
  computer and a server, nothing a carrier said it held missing, and step 1's measures borne out.
  *Settled: the owner agreed step 7 on 28 December 2026.*
- Whether a git host that is no one's device (a personal backup's kind of server) could carry sealed refs for a whole
  workspace, unable to check signatures, readers judging all as they take it in.
- Whether damage to a device's sealed repository is looked for, and how it is mended. *Settled below: Damage looked for, and mended.*

- What becomes of work in a log that nothing merges (part 6: a history begun apart by a device that was joining), before
  part 7 takes out the code that reads it. Its commits are in the plain history of each device that read the log, on no
  branch. In the one found there is nothing to bring back: a test document, its text deleted by who wrote it.
- Whether the chain of a device whose key was cut goes once a base holds it, its person reading the space still. It is kept
  now (*A key cut since*), at about 4 MB each in the busiest workspace.

## Later

- **A let-go version fetched back from the sealed copies.** A device that let a past version go (0756) finds its copy by
  the envelopes it opened (`sealed-copies.json`) and fetches that copy's parts from any device holding the sealed
  repository, as it once asked a carrier for blocks of a log (step 5 left it, as pack logs still carried it). Until
  then a version let go of in a space its person is then taken out of cannot be had back: a whole copy gives it to no one
  who reads the space no more, and no carrier's log holds it for them (0756's week of grace).

- **A chain that keeps too much of others'.** A quiet device's chain keeps what it built on until a whole pack it never
  comes to (step 1: about 1.7 times the history where 17 devices write). Should that grow further, item 7 could count
  what a chain keeps of others' old commits beside its own packs, at the cost of a quiet device sending a whole history.
  *Done in [0956](0956-the-sealed-repository-collected-by-what-is-kept.md)*: collected by each chain's own line, a
  chain keeps nothing of others' older than their whole packs.
- A `git clone kuraa::…` remote helper that opens a sealed repository with a device's keys (0073, *Elsewhere*).
