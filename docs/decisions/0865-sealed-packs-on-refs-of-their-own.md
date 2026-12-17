---
status: proposed
area: sync
changes: [0073, 0756, 0757, 0769, 0859]
---
# 0865 · Sealed packs on refs of their own

> Asked by the owner (2026-12-17), reading how sealed pack logs work: *"It seems like a lot of infrastructure built on
> top of git. Is there a more git-native way to handle it?"*, then *"I'm really trying to avoid building complex
> architectures on top of what already exists. Is there an even more git-like way to do it?"*, and, of this record's
> way: *"yes, write the record."*

**Status: proposed.** Nothing is built. Step 1 measures what step 7 depends on.

## Why

0073 carries a space to devices that do not read it as sealed packs: thin git packs, sealed by the space's keys, in a
Hypercore of each device's for each space it reads (sealedPacks.ts, step 3a). The pack inside is git's; everything
around it is a second store and a second way to sync, beside git:

- a Corestore of the device's (`pack-logs/`) beside its history, and its own record of what it holds (`pack-logs.json`);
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

## What it decides

**Each device's sealed packs of a space are a chain of signed commits on a ref of its own, in a bare repository kept for
them alone, moved by the fetch the devices already use.** Hypercore keeps only the policy's base (0504).

1. **The sealed repository.** A bare git repository in the workspace's git folder, `kuraa/sealed.git`, beside what the
   host keeps there now. Only sealed commits and blobs go in it: the history people read never holds a sealed object,
   and nothing in either repository names an object of the other, so each is collected, packed and counted on its own.
2. **One ref for each device and space:** `refs/sealed/<space>/<device key>`, the everyone-space (0757) among the
   spaces. By the device's key, which a rotation does not change (0806): a device whose signing key is cut goes on
   appending to the same ref, each commit signed by its key now. No binding, and no new log (0859's step 1 goes).
3. **A sealed commit** is a commit as git writes it:
   - its tree: `envelope` and `pack`, two sealed blobs, and `large/<id>`, a sealed blob for each large file version
     the pack leaves out (item 6);
   - its parent: the ref's last commit; a device's first has none;
   - signed as the device's commits are now (signing.ts: git's SSH signature, `gpgsig`), so `git log --show-signature`
     checks it, given the allowed-signers file;
   - its author and committer the device's key, never a name; its message empty but for trailers that say nothing of
     what is sealed.
4. **A sealed blob** is a header (the epoch's name, 32 bytes; a random nonce, 24), then the bytes sealed by the epoch's
   key with XChaCha20-Poly1305, as each block is now (signer.ts, `sealBlock`). Its associated data: the space, the
   device's key, and its name in the tree, so a blob opens only where it was sealed. The epochs, lockboxes and
   keyring (spaceKeyring.ts) do not change.
   - The `envelope` opens to what an envelope says now: the branches the pack leaves the space at (`refs`), the
     commits it builds on (`builds`), and in the everyone-space the device's shelves (`data`).
   - The `pack` opens to a thin git pack, from `builds` to `refs`, written as now (`writePack`).
5. **Moving them is fetching them.** A device says its sealed refs as it says its branches, in the link's `refs`
   message (a `sealed` field beside `heads`, `spaces` and `data`), and serves the sealed repository on the link's
   streams as it serves its history (packs.ts), under a service of its own (`kuraa-sealed-pack`), with the same
   frames: the refs it may give that device, and a pack of what they reach. Which sealed refs it gives:
   - to a device of a person who reads the space, a carrier (a server of the workspace), or any device of a sealed
     workspace (0073, step 6): that space's;
   - to no one else.
6. **Large files** (0756) are sealed one by one, `large/<id>` in the commit's tree, `<id>` a hash of the version's id
   keyed by the space (one key for the space, not the epoch's, so a version's name stays put across epochs). A reader
   asks for one by the name it can work out, and opens it; the oid it opens to proves it. A device that lets past
   versions go fetches them back this way, from any device that holds the sealed repository. `large`, `away`, `lent`
   and the block proofs go; checks that a carrier still holds what a device let go of stay what they are, hash
   challenges (letGo.ts), asked of a blob.
7. **Whole packs, later and only if step 1 says so.** A chain of thin packs grows as the history does; a new device
   fetches all of it, as `git clone` fetches the whole history. Where step 1 finds that too much, a device may replace
   its chain by one commit with no parent and a pack of the whole space (`Kuraa-Sealed: whole`), its previous tip kept
   on `refs/sealed-before/…` until its next. That is the one move that is not a fast-forward.

### Taking a sealed ref

A device fetches another's sealed refs into its sealed repository (as a fetch into a quarantine, objectCheck.ts), and
sets `refs/sealed/<space>/<device>` only:

- as a fast-forward of the ref it holds (or to a whole pack, item 7, from the ref's own device);
- where each new commit is signed by that device: by its signing key now, or by a key cut since, for commits before
  its cut (cuts.ts);
- where that device's person reads the space now, or read it when the key was cut (0830, 0859 step 2);
- within what it keeps of that signer (CARRY_MOST), counted as the bytes its refs reach in the sealed repository.

Who passed it on does not count, as device data has it (deviceData.ts, `adoptNow`). A ref of a signer who reads the
space no more is let go of a week after (UNREAD_GRACE_MS), and collected.

### Reading a sealed ref

A device that reads the space opens, from where it left each ref, each new commit's `envelope`, waits until the
commits it `builds` on are in the history (from this ref or another's), opens its `pack`, takes it in through a
quarantine and checks what it reaches (`takePack`, `checkReached`), and sets
`refs/kuraa/sealed-spaces/<signer>/<space>/heads/<branch>` as now. From there nothing changes: the work is brought into
the space (bringing.ts) and judged commit by commit, by its signer's cut, at the write gate (gate.ts).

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

The sealed refs it is given: which space and device each is, how many commits and when, how large each blob is. That
is what a pack log shows now (its length, its blocks' sizes, when it grows). Branch names, commits and files are inside
the sealed blobs.

## What does not change

- Readers keep plain git (`refs/spaces/<id>/…`), merge, and judge as now; rooms, and the link's own encryption.
- Who reads a space, its epochs and lockboxes (0073, step 2; 0755).
- The policy's base on Autobase (0504) and its store.
- Personal backups, copies of their device read plain (0757).

## Steps

1. **Measure**, on a copy of the owner's workspace: its history packed as thin packs at the pace Kuraa commits (30 s
   idle, 5 min most, `DEFAULT_TIMINGS`), the chain's bytes beside one whole pack, month by month; the largest blobs, and
   how libgit2 and Kuraa's pack code take a blob of hundreds of MiB; how long a new device takes to fetch and open the
   chain. It says whether step 7 is needed soon, and whether a large pack is split into several blobs.
2. **The write side:** the sealed repository; sealing a pack into `envelope` and `pack` blobs; the commit, signed, on
   the device's ref.
3. **Offering and taking sealed refs:** the `sealed` field, the `kuraa-sealed-pack` service, the checks of *Taking a
   sealed ref*, the budget.
4. **The read side:** opening, taking in, setting `refs/kuraa/sealed-spaces/…`, in place of `takeFrom`.
5. **Large files one by one** (item 6), in place of `large`, `away` and lent blocks.
6. **Carried over:** each device seals its spaces once as the first commit of each ref (a whole pack), readers and
   carriers read the pack logs they hold as far as they go for one release, and the pack logs, their store and the
   `pack-logs` message go then (marked `TRANSITION(0865, …)`). PROTOCOL raised.
7. **Whole packs** (item 7), if step 1 says so.

## Not decided

- Whether a large pack is one blob or several (step 1).
- The space's key that names large files (item 6), and that someone who read the space once keeps it: they could ask
  whether a version they can name is held. Whether that is accepted, as they read it once, or names change with epochs
  and a version is then sealed again.
- Whether the sealed repository is served on the link as a second service or as a field of the first.
- Whether a git host that is no one's device (a personal backup's kind of server) could carry sealed refs for a whole
  workspace, unable to check signatures, readers judging all as they take it in.

## Later

- A `git clone kuraa::…` remote helper that opens a sealed repository with a device's keys (0073, *Elsewhere*).
