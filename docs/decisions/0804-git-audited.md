---
status: done
area: sync
changes: [0071, 0136, 0263, 0283]
---
# 0804 · Git, audited

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0814](0814-narrower-losses-closed.md), [0825](0825-libgit2-1-9-7.md), [0826](0826-history-checked-and-mended.md), [0966](0966-names-from-other-devices-taken-one-way.md), [0968](0968-the-git-program-runs-nothing-a-repository-names.md) and [0984](0984-back-from-the-background-without-a-wait.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-15), built.** The owner asked for an audit of Kuraa's git: its use of
libgit2 and es-git, and Kuraa's own code around them (what is custom, whether it is needed, sound and clean, what is
missing or redundant), and then *"fix them all"*. The findings, each with what was done:

## Decided

1. **Devices fetch from each other by Kuraa's packs alone** (built). Git's own fetch between them, kept since 0283 for
   `KURAA_PEER_PACKS=0` and the command line, is gone: the helper `git-remote-kuraa` and the local port it reached
   the host by, serving `git upload-pack` to a device (0071's hidden refs and protocol v0 with it), the fallback to it
   in a fetch, the CI leg that ran the suite over it, and `KURAA_PEER_PACKS`. Every device a link is made with (13 and
   up since 0283; 24 now) serves packs. A device still says `servesGit: false` to those it is paired with, so an
   older one fetches by packs whatever it was told (until 0.33). A carry (`git-helper-gone`) takes the helper and its
   port file out of each workspace's git folder. `git fetch laptop` from the command line no longer reaches a device;
   its refs (`laptop/main`) are still there, fetched by the host.
2. **Every fetch checked as a device's pack is** (built). A fetch from an online copy (a backup, a workspace made from
   a repository, 0788), by the git program or by libgit2, had nothing checked: git checks objects only where asked
   (0136 asked only for devices). Now what the refs it set reach is read as what a device's pack brings is
   (`checkReached`); where it is not sound, each ref is put back where it was and the fetch fails, saying why.
3. **A pack's files are all there, and it brings nothing else** (built). `checkReached` read every commit and tree a
   pack's new tips reach, but not whether each file they name came: a pack missing one was kept, and the file was
   missing from then on. Now each file must be here, but those the pack names as left out (0769, had from a whole copy
   before it is kept) and those this device let go of (0756). And every object the pack holds must be one its tips
   reach, or one here already: a pack of objects nothing reaches would have been kept for nothing, fetch after fetch.
4. **What a pack taken in may make, bounded as it comes** (built, in es-git). libgit2's indexer makes each delta whole
   in memory, its base too, and a pack of a few megabytes can say it makes gigabytes. A guard reads the pack as it
   streams in, before the indexer, and refuses it whole where one delta makes, or is made from, more than 512 MiB (no
   pack builder deltifies a larger object: libgit2's and git's big-file thresholds), or one whole object would be
   larger than the room on the disk. Not all of them together: a history of small changes to a large file makes many
   times its pack's size, and is no less sound.
5. **Housekeeping's packs written straight into the pack folder** (built, in es-git). Kuraa's housekeeping (0256)
   made each pack whole in memory, then took it in as a fetched one: a folder of recordings was gigabytes in one
   buffer, twice. libgit2's pack builder now writes the pack and its index into the pack folder as it makes them
   (`writeInto`), and is freed once it has written.
6. **A pack given up, let go of at once** (built, in es-git). A pack refused part way kept its file open until its
   repository was collected; on Windows its folder could not be taken away till then. The writer is now dropped
   (`abort`) as the pack is given up.
7. **Fetches and pushes by libgit2 wait for a server only so long** (built, in es-git). libgit2 waits on none by
   default: a server that took a connection and said nothing held the fetch for ever. Now 30 seconds to connect, two
   minutes between reads, as git's own is long enough for a slow link.
8. **The quarantine** (built). Its packs and their folder are on the disk before they are renamed into the
   repository's (as git's fetch does, `core.fsync`), so a power cut never leaves a ref naming a pack cut short; a
   folder left is one nothing has written in for an hour, by its newest file, not its making; a small pack is unpacked
   by reading its objects, not by a second pack.
9. **Letting go of past versions in the host's turn** (built). A round took versions out that no ref's tree held when
   it began, minutes before, after asking the whole copies: a file put back as it was meanwhile held one again. Now
   the trees are read again, and the versions taken out, in the host's turn for changing the repository, between its
   commits.
10. **Packs fetched and served** (built). Ref names are taken only as git takes them (`check-ref-format`'s rules), so
    a name it refuses is left out rather than failing the whole fetch as its refs are set (`..` within a part, as in
    `a..b`, let through at first, found by the test written for it after); and a branch's space is read
    in one way (`spaceOfRef`: a space's id is 32 hex digits, as a device reading what a pack left out requires), for
    serving and for letting go alike.
11. **Git's housekeeping not started by a fetch where versions were let go** (built). The git program's fetch ran
    `gc --auto`, whose repack stops at the first version this device let go of (0756), at every fetch.
12. **Kuraa's additions to es-git, trimmed** (built). Unused: ancestry counts, inserting a commit, tree or tree's
    objects into a pack, a pack builder's threads and counts, a commit's parent ids, `statuses` with options (the host
    asks `statusList`, which frees its list, 0404). `Odb.find` says null only where the object is not there, other
    errors thrown; `createReference` says the id; a thin pack's deltas are made only from bases a delta may be made
    from, and deflated as they stream out, not whole first.
13. **SHA-1, said plainly** (built). libgit2 as built opens only SHA-1 repositories: the object format asked, and
    SHA-256 branches of the code that reads pack indexes, are gone; a pack's index is read in one place
    (`pack-index.ts`).
14. **The build and the binary** (built). The loader takes this computer's own build first (`-gnu`, `-musl` only where
    there is none). The build unpacks libgit2-sys from its checksum on every platform, and checks that libgit2's delta
    functions, its insides, which thin packs call, are declared as Kuraa calls them; it refuses a build whose
    Cargo.lock cargo had to change. The libgit2 release's builds are attested (`gh attestation verify`).
15. **The git the tests ask of the program** (built): staging, what a folder is, a git for merging, kept in `test/`, as
    nothing in the host asks them of the program since 0346.
16. **A sealed pack's files are all there, or fetched** (built). A sealed pack (0073) was checked as a fetched one
    was before 3, its commits and trees but not its files. Now each file its new snapshots hold must be here too, but
    those it names as left out (0769: listed as let go of before it is taken) and those this device let go of (0756).
    One that is neither is not refused at once: it was sealed by a member of the space, not sent by a stranger, so it
    is fetched first, from where a log of the space holds it whole, else from a whole copy (asked by its space, the
    commit and path `checkReached` first saw it at), and written in. Only a file none can give refuses the pack.

## Left as they are

- Calls on one repository from several of libgit2's threads (0266, 0739) are not made one at a time: a call's
  callbacks (a signature asked for, a file accepted) call back into the repository, and waiting on them could stop
  the host.
- SSH without the git program (0285): by design.
- The settings Kuraa writes into a repository's own config (files as stored, `core.autocrlf` false; how much memory
  packing takes): so the person's own git reads the files as the host does (`worktreeRepo`), and packs within bounds.
- How small a past version a device may ask to be left out of a pack (0769): a pack leaves out at most 4,000, each
  read once for its challenges, so asking for small ones costs the device serving no more than asking for large ones.
- Android: there is no Android app.
- A sealed pack holding objects nothing reaches (3's second check), not refused: only a member of the space can seal
  one, into a log it pays for itself, and taking a pack apart from its log would leave the log unread from there.

## Before the next release

es-git.patch changed, so the pinned libgit2 is no longer this checkout's: CI builds es-git from source until the
*Dependency: libgit2* workflow is run and its builds pinned (`node packages/git-native/build/release.mjs --pin`), and a
release waits for that pin (0408). Until then the host keeps working with the old pinned build where it meets one:
housekeeping writes its pack whole and takes it in, as before, a pack given up is not let go of early, and libgit2
waits on servers as before (each marked `TRANSITION(0804, until 0.33)`).

*Done 2026-12-15: es-git-326e273-kuraa.6 published and pinned for all six platforms, with 0809's `enableFsync`. Its
first run failed on Windows only, by this record's own lock check: there libgit2-sys is patched from a folder, which
cargo writes into the lock with no source or checksum, and the check now leaves those two lines of that crate out.*
