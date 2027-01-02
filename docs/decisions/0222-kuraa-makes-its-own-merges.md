---
status: done
area: sync
---
# 0222 · Kuraa makes its own merges (merge version 8)

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0756](0756-past-versions-of-large-files-fetched-when-opened.md), [0960](0960-links-to-private-files.md), [1141](1141-a-document-both-renamed-alike-merged-as-one.md), [1142](1142-what-one-side-went-on-with-follows-the-other.md), [1164](1164-merged-from-the-latest-version-both-had.md) and [1166](1166-a-document-kept-is-kept-with-its-comments.md).
<!-- /made -->

Step 1 of [0221](0221-a-host-on-phones.md), worth doing whether or not a phone ever runs Kuraa. It
interprets [0025](0025-merging.md): the rules there stand, but git no longer merges anything.

## Why

A merge must be the same on every device (0025), and a device checks a merge another made by making
it again (0066, 0099). Until now git merged the trees (`git merge-tree`) and the lines of any file
both sides changed without clashing; Kuraa merged only what git left in conflict. So how a device
merged depended on which git it ran, and the merge signature named git's version. A server runs the
computer's git (any from 2.38), the desktop app the one it bundles: they nearly always counted as
merging differently. Between such devices a merge was not made again but judged by what it changed,
where a file merged cleanly could count against the merger's right to change it; and a server's
merges, which are always made again (0099), could differ where the two gits did. Each update of the
bundled git was, unseen, a change to merging.

## What a merge is now

Git stores the objects, and is asked only what depends on nothing but them: which paths differ
between two trees (`diff-tree`, no renames), the merge bases, an object's contents, and a tree
written from an index. `merging.ts` decides every file itself, from its three versions:

- changed on one side: that side's;
- changed alike on both, or deleted on both: so;
- changed on one side and deleted on the other: kept, changed (as 0025);
- changed on both: merged by its type (a document by blocks, then words), the core's own files as
  JSON (0208), anything else by the kernel's lines, even where git would have merged its lines.
  A mode only one side changed (a script made runnable) is that side's;
- binary on either side: the first kept, the second saved beside it (as 0025); a link or submodule:
  the first kept;
- a file where the merge has a folder of its name: the folder kept, the file saved beside it as
  `name.conflict-<its commit>`.

**Several merge bases** (each side merged the other's work at another point) are merged with each
other first, in order of their ids, as git's own merges do; a choice the two sides made differently
then stays a conflict, not one side's choice taken unseen.

**Renames** by Kuraa's own rule, never git's guess by likeness:

- the same content gone from one path and come at another, where that content left and came at just
  one path each;
- a move the host recorded. Its rename and move commits (the file list's, and a space's carrying of
  them, 0069) say each move as a trailer, `Kuraa-Moved: "notes.md" "field/notes.md"` (the paths as
  JSON, so on one line whatever the name). A move recorded where the file did not go (it was not
  taken from the one path, or the other not added) is no move, so a trailer cannot send another's
  change anywhere else. Moves are followed one to the next in any order (a folder moved, then a file
  in it); where two take a path to different places, it was not moved.

Where one side renamed a file and the other changed it (and did nothing at the new name), the change
is made under the new name, merged with whatever the move changed (a new title, references
rewritten by 0109).

**A room's outside change** (a file changed by another program while it was being written) is merged
the same way, by its type or by lines, not by `git merge-file`.

**The signature** is the merge version and the types that merge their own way; git's version is no
part of it. `MERGE_VERSION` is 8.

## Devices on 7 and 8 together

No `PROTOCOL` bump: devices whose signatures differ are already handled (0038, 0071). Only one of
each pair makes merges, and a merge naming another version is judged by what it changed rather than
made again. 0221 assumed a bump; none is needed. One case is weaker while both versions are about:
a server's merges are made again whatever they name (0099), and where version 7's git merged a file
differently (a rename found by likeness, a line merge where the type would merge otherwise) the
difference counts as the server's own change. That is today's case between a server and a desktop
with different gits, and it ends when the server is updated: servers should be updated first.

## Measured

- **Kuraa's own repository**: every two-parent merge in it (294), made again by version 7 and by
  version 8. The same tree every time, and the same conflicts. All of them took 35 s with version 8
  and 26 s with version 7 (a median of 106 ms a merge against 41 ms).
- **A workspace of 2,000 documents** in 40 folders (made up, about 10 KB each), merged after one side
  edited 100 and renamed 20 of them with a new title, and the other edited 100, 30 of them the first's
  (15 of those renamed). With the renames recorded as the host records them, the same tree as
  version 7. Without (renamed and retitled outside Kuraa), version 8 keeps the other side's changes to
  those documents under their old names, beside the renamed ones: git found them by likeness. A merge
  took about 200 ms against git's 50.

Version 8 starts fewer processes than at first (three of its reads made one, the merge bases asked
once), and compares lines as numbers; what is left is processes (step 2 of 0221 is to cut them) and
documents merged as documents (each both sides changed is read three times, which git, merging lines,
never did). Merges run in the background, at sync, so this is not felt.

## Not done

- A file renamed and changed outside Kuraa (in a terminal, another git program) is not followed:
  the other side's change to it is kept under the old name, beside the renamed file. Git would have
  guessed it.
  *Partly built in [0800](0800-a-move-made-in-the-file-browser.md) and [1104](1104-small-open-items-the-host.md);
  left: one committed by another git program.*
- A folder renamed outside Kuraa: files the other side added in it stay in the old folder.
- 0151's oldest git (2.38, for `merge-tree --write-tree`) is no longer needed for merging; it stands
  until what else needs a newer git is checked. *Done in [0346](0346-libgit2-the-hosts-only-git.md).*
