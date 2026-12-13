---
status: done
area: sync
---
# 0259 · Packs sent as they are made

[0248](0248-libgit2-the-core-git-beside-it-on-servers.md)'s *What it takes*, item 3, and the last of
[0227](0227-libgit2-in-the-host.md)'s *Not yet* about packs: a device serving a pack (peers/packs.ts) made it whole
in memory before sending it, so a server could not send the first copy of a large workspace.

## Written to a file as made, then sent from it

The repository's `writePack(want, have, file)` (in place of `packFor`, which gave back the pack's bytes) writes the
pack to a file as it is made, and says how many bytes it has:

- **libgit2**: its pack builder gives the pack in pieces as it writes it (`git_packbuilder_foreach`); es-git's
  `packBuilder.writeFile(path)` (an addition, in `es-git.patch`) writes each piece to the file as it comes;
- **the git program**: `pack-objects --stdout` piped into the file.

The protocol says a pack's size before its bytes (the asking device refuses one larger than the room it has, 0121),
so the pack is made whole before any of it is sent: on the disk, not in memory. Then it is streamed from the file,
as fast as the asking device reads it, and the file taken away once sent (or once sending fails). The files are kept
in the repository's own `.git/kuraa/outgoing`; any a process left there a day ago, stopping midway, are taken away
by the next.

A device that stops reading and keeps its link open is let go of after five minutes, so the file and the link are
not held for it.

## What is still held in memory

libgit2's pack builder keeps what it needs to find deltas (the objects' sizes and names, and a cache of deltas it
bounds), as git's `pack-objects` does; not the pack. Taking a pack in was streamed already (0227).

## Not yet

The pack is made in the host's process, holding it while libgit2 finds deltas: seconds for a large first copy. In a
worker, once that is measured to matter (as housekeeping, 0256). *Done in [0266](0266-libgit2-on-threads-of-its-own.md).*
