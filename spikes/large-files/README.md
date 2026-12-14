# Spike: old versions of large files fetched when opened (2026-12-14)

The question before reopening [0401](../../docs/decisions/0401-memory-let-go-large-files-wait-for-libgit2.md): can a
device keep every commit and tree, and every blob of its current files, but let go of old versions of large files,
with libgit2 as Kuraa carries it (1.9.2, git2 `=0.20.4`), and no partial clone in libgit2 itself?

The way tried: an object store plugged into the repository's object database (`git_odb_backend`, at priority 0, after
the packs and loose objects). It knows the ids the device let go of, with their type and size. It answers
`read_header` and `exists` for them from that list, and fetches one only on `read`, from a holder (here another
repository on the disk). libgit2 checks the bytes fetched against the id (strict hash verification is on by default),
so a holder cannot send something else.

```sh
cargo run --release -- <empty work folder>
```

The workspace: four commits with 2–3 MB files. The device lets go of `paper.pdf` v1 and v2 and `old.pdf`, and keeps
`paper.pdf` v3, `keep.pdf` and `renamed.pdf`. The device's pack is 8 MB; the holder's history is 17 MB.

## What it found

**It works.** No change to libgit2 itself is needed, only a plugged-in store. Each line was run.

| What | Fetched |
| --- | --- |
| Without the store, any read of an old version | fails (`NotFound`): what every caller sees today |
| Every commit, tree and file size (history view, `list()` with sizes) | nothing; sizes from the store's list |
| `exists`, status, checkout of current files, Kuraa's own tree diff (ids only) | nothing |
| A tree naming a version let go of (restore by tree; strict object creation) | nothing |
| A pack of c4 for a device that has c3 | nothing |
| Read a past version (merge base, past version shown) | that version, once; again each time unless kept |
| Restore one file (`checkoutFiles`) | that file's version only |
| Whole-tree checkout of an old commit | only the let-go versions it writes |
| Thin pack whose delta base was let go of | the base, which the indexer then writes into the pack |

**What Kuraa would have to change.**

1. **Whole-tree checkout is not all-or-nothing.** With the holder out of reach, a checkout of c1 failed partway:
   `notes.md` was already c1's while HEAD and the index stayed. `fastForward` and `checkoutBranch` check out whole
   trees, and the host would take the folder's difference as edits to commit, undoing others' work. **Fetch first:**
   diff to the target, fetch and keep each blob the checkout will write, then check out. Tried: offline it fails
   before touching anything; online it fetches only `old.pdf`. In ordinary sync the target's files came in the same
   pack, so there is nothing to fetch, but this has to be guaranteed rather than assumed.
2. **Rename by likeness fetches.** `withRenames` (`findSimilar({ renames: true })`) read the deleted `old.pdf` to
   compare it with `renamed.pdf`: showing that commit in history downloads 3 MB. Offline, `findSimilar` failed with an
   empty message ("no error"). Renames by the same content only (`exact_match_only`) fetched nothing. **Compare
   likeness only for files on the device**, and treat a missing one as no rename.
3. **The merge reads the base of every file both sides changed** (`merging.ts`, `readMany`), even when the file is
   binary and the base only decides that it is binary. **Decide binary from the two sides first, and read the base
   only when both are text.** The results are the same as now, so `MERGE_VERSION` stays. A text merge still needs its
   base, and fetches it.
4. **Packs from a partial device.** libgit2's pack builder, packing history for a device that has none, read every
   let-go version (v1 twice), fetching it all through the device. Kuraa's `writeThinPack` (es-git patch) reads a
   parent's version as a delta base. **A partial device leaves out of its packs what it let go of, and never takes a
   let-go version as a delta base.** The asker gets those from a holder, or goes without them if it is partial too.
5. **The list of what was let go of** (id, type, size) is the device's own record, written as it lets go. A device
   that starts partial gets it with its first pack. Without it, the store can't answer sizes without fetching.

**Holder out of reach.** Errors are clean: a read fails saying so, and a thin pack is refused ("missing delta bases")
with nothing left behind. History, sizes and current files go on. Taken again once the holder is back, the pack
fetches its base and keeps it: that version is back on the device until it is let go of again.

**The git program on the same repository** (computers run `git gc --auto` and the like, 0248):

- **Unmarked**, `git fsck` and `git repack -a -d` fail (`fatal: unable to read …`). `gc --auto` passed only because it
  had nothing to do yet.
- **Marked as git's own partial clone** (`core.repositoryformatversion 1`, `extensions.partialClone`, a `.promisor`
  file beside each pack), `fsck`, `repack -a -d`, `gc` and `status` pass without fetching anything, even with the
  holder out of git's reach. A git command that needs a let-go version fails saying it could not fetch. Where the
  holder speaks git (a server with the git program), git fetches it itself.
- **libgit2 refuses to open a repository marked so** ("unsupported extension name extensions.partialclone") unless
  told once per process: `git_libgit2_opts(GIT_OPT_SET_EXTENSIONS, ["partialclone"])`. With that it opens, and the
  store serves it.

**Into es-git.** git2 keeps its accessor for the raw `git_odb` private. The spike reads the pointer by the struct's
layout, which holds for the exact git2 version pinned. The build would give es-git's patch one function to attach a
store (in Rust, beside `thinpack.rs`), and one to set the extension. The fetch itself would be a callback into the
host, which reaches holders over the peer network. That callback is the part the spike could not try: libgit2 calls
the store synchronously, on the host's git thread (0266), so a fetch blocks that thread until it returns.

## Since

[0756](../../docs/decisions/0756-past-versions-of-large-files-fetched-when-opened.md) takes the spike's findings but
not its store. The host fetches what an operation will read before it calls libgit2, so nothing fetches on the git
thread and es-git is not changed. Kuraa's own housekeeping and packs replace the git program's on a device that let go.
