---
status: done
area: apps
---
# 0401 · Memory let go of when it runs short; large files fetched on demand wait for libgit2

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0756](0756-past-versions-of-large-files-fetched-when-opened.md).
<!-- /made -->

**Status: decided by the owner (2026-12-05). Memory: built. Large files on demand: held until libgit2 has partial
clone itself.**

*Since [0756](0756-past-versions-of-large-files-fetched-when-opened.md): held no longer, for past versions of large
files. A store plugged into libgit2 fetches them, without partial clone in libgit2 itself; current files stay whole on
every device.*

The fifth of the owner's six threads on mobile (2026-12-04) asked for two things: large files (PDFs, images, audio)
fetched when first opened rather than all at sync time, for every device; and the host letting go of what it keeps
in memory when the system says memory is short. A record of options was written for it on a branch of its own
(`worktree-large-files-on-demand`, numbered 0355 there; main has since given 0355 to another record). This record
takes its findings and the owner's decision.

## Large files on demand: held

**Decided:** Kuraa does not build partial clone of its own. It waits until libgit2 itself has partial clone (a
promisor remote and fetching a missing object, as git has), and the owner wants neither to write nor to maintain the
code it would take before then. Until then every device holds every version of every file, as now, and 0301's dialog
warns before 10 MB or more is added.

**Why** (from the record's findings, libgit2 1.9.2 as Kuraa carries it, 0281):

- libgit2 has no partial clone: its protocol knows no `filter`, it has no promisor remote, and a missing object is
  `GIT_ENOTFOUND` to every caller. No libgit2 release adding it was found.
- Built by Kuraa, it would be Kuraa's own for good: a version of the devices' packs that leaves large blobs out and
  serves them by id (with a rule so that asking by id cannot read a hidden space), devices that keep everything
  checking that they do, every reader of a blob ready for one that is missing, merges fetching what they read first,
  libgit2 told of the `partialClone` extension (a patch to the carried es-git), and, for current versions too, the host
  keeping files out of the working tree that libgit2 cannot (checkouts, status, commits, the file list, search,
  renders). Its bugs would show as files missing long after.
- The options weighed and set aside: pointer files as Git LFS has them (a new workspace format, and an online copy no
  longer a whole backup), and a store outside git (losing history, spaces and signatures for those files).

**When to look again:** when a libgit2 release has partial clone (and the es-git Kuraa carries can reach it). Then
the protocol work above is mostly libgit2's, and the record's tiers still hold: past versions fetched when opened
first, current versions later, a setting of each device, the same on every kind of device; a device that pushes an
online copy, and a server, keeping everything.

## Memory let go of when it runs short: built

The host is told when memory is short on the device, and lets go of what it can make again. Never what is not yet
saved.

**How it is told.** `low` or `critical` (`MemoryLevel`; critical: the system may end the app soon), said to the hub
once in a burst (again if worse, or after 30 seconds), and by it to each workspace's host (`DeviceMemory`,
`packages/host/src/memory.ts`):

- **iPhone:** the system's memory warning (`didReceiveMemoryWarning`), told on Bare's channel as `{ "memory":
  "critical" }`.
- **Mac:** the system's memory-pressure source (Grand Central Dispatch, *warning* and *critical*), told by the
  desktop app to its host (`memory` request; `src-tauri/src/memory.rs`).
- **Windows and Linux** (the desktop app there, servers, containers): the host looks itself every 15 seconds at what
  memory is left for it (`process.availableMemory`, which takes a container's limit): under a tenth, `low`; under a
  twentieth, `critical`. No code of the system's to carry on either. Not on a Mac or a phone, where what is free says
  little (the system keeps memory full of caches).

The same for every device: each says it, and the host does the same with it.

**What the host lets go of:**

- rooms nobody is in, closed now rather than kept warm (their edits saved first, or kept if they cannot be, as when
  a room closes after a while);
- libgit2's cache of commits and trees (up to 256 MB): the repository opened again as it is next asked;
- Kokoro's model (some 450 MB), if nothing is being said: loaded again for the next passage (`letGo` on a voice
  source, run contract's voices 1.1);
- the search index: kept on the disk, let go of, read back at the next search, which reads again only the files
  changed meanwhile (not while a search reads it, nor while PDFs' text is read into it);
- whatever a component says it can: `onMemoryLow(fn)` on the host's halves (`FeatureContext`, `PersonContext`;
  feature contract 4.15). Third parties' components get the same.

**Bounds, so the peaks come less often (every device, now):** the repository's own settings, written once before the
first pack is built where nothing says otherwise (the computer's, the person's or the repository's settings):
`pack.windowMemory` 64 MiB and `pack.deltaCacheSize` 16 MiB, which libgit2 also reads as the size above which it
looks for no deltas (it looked among files of up to 512 MiB, with no limit on memory, so a folder of photographs was
compared image by image in memory), and `core.bigFileThreshold` 16 MiB for the git program beside it.

Not done: a large blob streamed to the page in pieces rather than held whole, and the PDF text reader reading from
the file rather than holding it (up to 64 MB): each a change of its own, if a device shows it is needed. Tried in
tests (the signal and the host's look; the search index let go of and read back); not tried on a device under real
pressure.
