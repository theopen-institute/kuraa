---
status: done
area: sync
---
# 0258 · libgit2 answers history, renames, the zip and the size

The last of what `LibgitRepository` handed to the git program for a host's own work
([0248](0248-libgit2-the-core-git-beside-it-on-servers.md)'s item 1): logs limited to paths or by their messages,
a file's history through renames, renames found by likeness, a tree as a zip, and the repository's size. Now
libgit2 answers them itself, with or without the program. What the program still does is only what 0248 gives it
for good: serving git to git (`/git`, upload-pack) on servers and computers that have it, and git's own housekeeping
there.

## History limited to paths, as git log walks it

libgit2 has no history simplification (its revwalk takes no paths), so Kuraa walks as `git log -- <paths>` walks:

- by commit time, newest first;
- a commit the same at the paths as one of its parents (the first such, not one left out) walked through to that
  parent alone, and not said;
- a commit the same as any parent, even one left out (`not`), not said; its other parents walked;
- a commit that differs from every parent said, and all its parents walked; a first commit said where it has any of
  the paths;
- `deleted` and `added`: only a path's taking away (or its adding) counts as a difference (`--diff-filter=D`, `A`);
- by message (`grep`): any line of the message matching, as a JavaScript regular expression (the host's patterns,
  `^Kuraa-Refused: ` and the like, read the same in git's).

The same paths' objects are compared, so a folder's path compares its tree. Counted (`count`) as logged. Here git's
`rev-list --count` leaves `--diff-filter` aside and says 0; nothing in Kuraa counts with one.

## A file through its renames

As `git log --follow`: the walk above on one path, and where a commit (not a merge) brought the file in under this
name, renames between it and its parent found, and, where one came to this name, the walk goes on under the old
name. Each commit is said with the name the file had in it.

## Renames by likeness

The changes as before, exact, then the files taken away and those added paired by libgit2's likeness
(`findSimilar`, half the same or more, as git's default), each pair one change with `from`. libgit2's measure of
likeness is its own, not git's: where a file is mostly the same they agree (checked on renames with edits), and at
the edge (near half) they may not. What reads renames is the history shown (history.ts) and where a deleted file
went (integrate.ts), not merges, which pair renames by exact content or a recorded trailer (0222).

## The zip and the size

- **The zip**, as `git archive --format=zip`: each file under the prefix, deflated, with its mode (a script runs, a
  link is a link); a submodule's entry left out. Made by fflate, which the client and importers already use (pure
  JavaScript, under Bare too). Not byte for byte git's (times, directory entries); the same files, and nothing reads
  it but the person who downloads it.
- **The size**, as `git count-objects -v` counts: loose objects by the disk they take, packs and their indexes by
  their size, each in whole KiB. The same number, checked loose and packed.

`repository-libgit.test.ts` asks the git program and libgit2 the same: fourteen logs (paths, a merge, a rename, a
deletion and a file added back, left-out commits, merges or none, by message), four histories through renames,
renames between trees and of every commit, the zip's files and the size.
