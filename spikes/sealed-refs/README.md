# Sealed refs, step 1: measured (0868)

What sealed chains (0868) would cost, measured on copies of three of the owner's workspaces on 2026-12-17. The scripts
only read the copies.

- `measure.mjs <git dir>`: replays a workspace's history push by push and prints what the chains send and hold.
  - **What a push is.** Each commit a device signed is one of its pushes, at the pace Kuraa commits. Merges come in with
    the next push.
  - **How it is sized.** Each push is measured as git's own thin pack, two ways: `alone` builds on the device's last
    push only, and `parents` also builds on the other devices' pushes it reaches (item 3).
  - **When whole packs come.** By item 7's size rule.
  - **Large files** (1 MiB or more) are sent once each (item 6) and held once, apart from whole packs.
- `catchup.mjs <git dir> <scratch>`: times how long a device new to a space takes to take in the history once fetched.
  It compares one whole pack against every push's thin pack taken in one after another.
- `repack.mjs <dir> <pushes> <bytes>`: builds a sealed repository of that many pushes from random blobs, then times
  two things. First a repack. Then the collection after its chain is replaced by a whole pack.

Sizes are git's packs, unsealed. Sealing adds 56 bytes a blob.

## The workspaces

| | field-notes | aging-project | shared-workspace |
|---|---|---|---|
| Span | 4 weeks | 1 week | 3.5 weeks |
| Commits (signed) | 429 (388) | 630 (626) | 1,739 (1,688) |
| Devices that pushed | 6 | 3 | 17 |
| History as one pack, today | 0.98 MB | 1.08 MB + 32.1 MB of jpgs | 17.9 MB |
| Pushes a day, median (busiest) | 9 (44) | 66 (552) | 63 (315) |
| `pack-logs/` on disk today | 4.6 MB | 66 MB | 90 MB |

## What the chains cost

In MB. *Held* is what a carrier holds at the end, every chain together: what the refs reach, as git keeps it. A chain
that built on another's commit (item 3) keeps that commit, and all it reaches, until its own next whole pack, whatever
`sealed-before` says. The most held at any push was the end in every workspace. aging-project's 32.1 MB of jpgs are held
once, on top of its figures.

| | field-notes | aging-project | shared-workspace |
|---|---|---|---|
| Sent, every push and whole pack: alone | 5.40 | 103.3 | 255.7 |
| Sent: with parents | **3.43** | **36.4** | **31.7** |
| Held by pack logs, as modelled | 3.67 | 4.61 | 203.5 |
| Held, 0868 as written (`sealed-before` the previous tip): alone / parents | 4.52 / 3.27 | 6.50 / 3.71 | 237.6 / 30.7 |
| Held, `sealed-before` the previous whole pack only: alone / parents | 3.67 / **2.79** | 4.61 / **2.66** | 203.5 / **30.4** |
| A new device fetches: alone / parents | 3.36 / **2.37** | 3.34 / **2.06** | 186.3 / **30.4** |
| Whole packs written: alone / parents | 19 / 7 | 6 / 3 | 38 / 11 |

What the table shows:

- **Parents are what make the chains small.** Where many devices write (shared-workspace, 17 devices), each device's
  chain built on its own pushes alone carries everyone else's work again. With parents, the workspace sends 8 times
  less and carriers hold 8 times less. Where one device writes nearly everything (aging-project), parents still halve
  the packs. Without them 0868 would hold more than the pack logs do.
- **Parents also keep old packs.** A chain keeps every commit it built on, and through them those chains' older commits,
  until its own next whole pack. A device that pushes a few times and goes quiet never reaches the size rule, so its
  chain keeps what it built on. In shared-workspace, 17 devices, most of them pushing a handful of times:
  - carriers hold 30.4 MB, nearly all 31.7 MB ever sent: whole packs free almost nothing there;
  - a new device fetches the same 30.4 MB, where the history packs to 17.9 MB.

  That is about 1.7 times the history, against 5 times for `pack-logs/` on disk today. It grows as the history does,
  with no extra growth over time: what is kept is the thin packs once each, and they are not sent again.
- **`sealed-before` on the previous whole pack only holds a little less, and is what pack logs keep now:** the older
  snapshot, without the packs after it. Where few devices write, it saves a fifth (field-notes, aging-project). Where
  parents keep the old packs anyway, it saves almost nothing (shared-workspace).
  - A reader that finds the new whole pack broken falls back on the previous whole pack, as it does on the older
    snapshot now. Its own work since is in its history, which it seals again (item 8).
- **Against `pack-logs/` on disk today, with parents and the previous whole pack only:**
  - field-notes: 2.8 MB against 4.6 MB;
  - aging-project: 2.7 MB plus the jpgs once (34.7 MB) against 66 MB;
  - shared-workspace: 30.4 MB against 90 MB.

  The model of today's logs is not exact. It begins each log with a whole snapshot, where 0757 builds a log's first
  pack on what its device has taken from others. So the disk is the fairer comparison.
- **Large files are sent once each.** aging-project's user imported the same 11 jpgs, deleted them, and imported them
  again, three times. Git's thin pack looks at the previous push's tree, not its whole history, so it sends files put
  back again. The pack logs did the same, and 66 MB on disk is about two copies of the jpgs. Item 6, sealing large files
  by id, sends them once: 36.4 MB in all against 103 MB.
- **Whole packs come rarely.** With parents, a chain gets about one whole pack a week where its device is busy, and
  none where it is not: 11 in 3.5 weeks across shared-workspace's 17 devices, 3 in aging-project's busiest week.

## A busy day, and housekeeping

- **The busiest day** is aging-project's 552 pushes: 1.3 MB and about 2,200 sealed objects (a commit, a tree, an
  envelope and a pack blob for each push).
- **No push came near 8 MiB** without its large files. The biggest was 1.15 MB, in shared-workspace, so every push is
  one pack blob. Only whole packs and large files are split. The 8 MiB bound costs nothing and can stay: a broken link
  loses at most 8 MiB, about 8 s at 1 MB/s.
- **Repack and collection are quick.** A synthetic sealed repository the size of shared-workspace's history, 1,688
  pushes and 31.7 MB, makes 8,440 loose objects (61 MB).
  - `git repack -a -d` makes one pack of 32 MB in **2.7 s**.
  - Replacing the chain by a whole pack, then `reflog expire` and `gc --prune=now`, leaves 15.5 MB in **0.44 s**.

  Housekeeping already runs at that pace for the workspace's own history.

## A device new to a space

| | field-notes | aging-project | shared-workspace |
|---|---|---|---|
| One whole pack taken in (`index-pack`) | 0.02 s, 0.98 MB | 0.22 s, 33.1 MB | 0.18 s, 17.9 MB |
| Every push taken in one after another (`index-pack --fix-thin`) | 5.7 s, 398 packs | 13.0 s, 627 packs | 73 s, 1,695 packs |

- **Time.** Opening and taking in a whole pack takes a fraction of a second. A chain of a thousand thin packs takes
  more than a minute, before any sealing is opened.
- **Whole packs keep a new device's catch-up short in time.** Most of what a new device takes in comes as whole
  packs, and the rest as thin packs. With parents, that is 30.4 MB for shared-workspace, against 186 MB with chains
  built alone.
- **The network.** It costs about as much as the bytes. Fetching a blob at a time (item 5) loses at most one blob, 8
  MiB, on a link that breaks. A Hypercore block is 1 MiB, but a whole pack fetched by blobs resumes as surely.

## What Hypercore does that becomes Kuraa's

Corestore stays, as the policy base runs on Autobase. Of `sealedPacks.ts` (1,708 lines), what Hypercore does for the
pack logs, and what replaces it:

| Hypercore does | Sealed refs | Kuraa's code |
|---|---|---|
| A signed log that only grows, with its own key, and a binding to say whose it is | A signed commit on the device's ref. A carrier accepts a fast-forward, or a `Kuraa-Sealed: whole` commit with `sealed-before` moved. A reader also checks the signature against the device's key. | ~60 lines. The binding, its log key and its storage go (~120 lines). |
| Storage, and sealing in each block's padding (`SpaceSealing`) | git's object store; each blob sealed whole by `sealBlock` | ~40 lines. Corestore setup, `SpaceSealing` and the 1 MiB blocks go (~150). |
| Sparse, resumable replication on the link | The `kuraa-sealed-pack` service: commits and trees as one pack, then blobs by id, a blob at a time, what is held skipped | ~250 lines, beside the link's git transfer (`transfer.ts`) |
| `clear()` of blocks a log keeps no more | Refs moved, then git's collection | ~20 lines |
| Which blocks are held (bitfields: `held`, `heldTo`) | Which blobs are held: `cat-file --batch-check` | ~30 lines |
| Block proofs for lent past versions (`proveBlocks`) | The same hash challenge, over a blob | about the same; proofs over block runs become one blob |

About 400 lines of Kuraa's code in place of about 450 that Hypercore's model needs now. The logic that does not depend on
Hypercore stays as it is: taking packs in, budgets, letting go, Health, about two thirds of `sealedPacks.ts`. The change
is not fewer lines but fewer kinds of thing: no second key, no binding, no block store and no replication state beside
git's. Every sealed object is a git object, checked and collected as git does.
