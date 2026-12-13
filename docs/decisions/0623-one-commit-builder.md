---
status: done
area: sync
---
# 0623 · One commit builder

> Answers [0613](0613-what-the-core-review-of-10-december-found.md)'s 2B, and
> [0249](0249-what-the-audit-leaves-open.md)'s "one commit builder". Adds to [0037](0037-host-safety.md) (links),
> [0066](0066-permissions-without-a-centre.md) (spaces), [0136](0136-what-a-review-of-the-whole-application-found.md) and
> [0618](0618-one-process-to-a-folder-and-no-link-committed.md).

**Status: accepted; built.**

Eight places wrote a commit out step by step (a tree, the commit, signing it, the ref moved where it was still what was
read): the Committer's `commitFromIndex`, `commitToBranch` and `commitRemoval`, `signing.commitSigned`,
`Spaces.commit`, the merge commit, device data's publishing and the repository's `commitAll`. They took a file's mode
three ways, links two, told others of some commits and not of others, and a commit of the workspace's own files
hashed them three times (staged, staged again into an index of a second repository opened for it, staged again after).

## The builder

- **`Repository.commitFiles`** (`commit-files.ts`, for every git behind the interface: libgit2's, and the git program
  the tests measure it by): files changed in a base's tree (a commit's, or a tree's; none for a first commit or a
  snapshot), each as the working tree has it, as bytes, as an object, or taken out; the commit made and stored, signed
  where a signer is given (stored once, signed); its ref moved only where it is what was expected. None where its tree
  is the base's, unless asked (a merge); a caller may look at the tree before it is made (device data's size).
- **The working tree's files staged once.** Into the repository's index where the commit is of the branch checked
  out (HEAD), and the tree made from what was staged; the index is then up to date before the branch moves, so
  there is no step after it to fail (0613 L6's), and another program holding git's index lock stops the commit
  before anything is made. Elsewhere (a space's history) into an index of its own, read from the base, a file named
  taken though ignored (a space's files are kept from plain git by the exclude file).
- **One rule for links:** a link in the working tree is never committed (0618): the base's entry at its path stays
  as it is. A space's file put in place by a link is no longer refused with an error: it is left out, as the
  workspace's own are.
- **One rule for modes:** a file from the working tree as git's `core.fileMode` says (where it is false, and on
  Windows, a file keeps the base's mode, a new one 100644). Before, the workspace's own commits took the executable
  bit from an index in memory that heeded no setting, and the spaces read it from the disk whatever git was told:
  both now as the index takes it. Bytes given keep the base's mode for their path where it is a plain file's, else
  100644 (a room's text was given a link's mode where the branch had one there). An object given, as given.

## The Committer

It keeps the policy: the trailers, and the key that signs. **What follows a commit is done once, for every commit it
makes** (`committed`): said in the log, other devices told a branch moved, housekeeping counted towards (looked at every
50 commits), components told (`commit`), and the pages told of its files where they are the branch checked out and
were not told already. Before, a room's file committed onto a branch not checked out, a file taken out for a space, a
file committed into a space and a space's files kept on the branch switched from were neither counted for housekeeping
nor told to components; the files of several spaces committed together were told as one commit, the last.

## Device data

Published as it is signed: the commit's object made, signed and stored once. Before, it was stored unsigned, read
back, signed and stored again, an unsigned commit left beside each publish, and one more each time nothing had
changed.

## What went

`Repository.treeWithFiles` and `writeSnapshot`, which `commitFiles` does. `commitSigned` stays, as `commitFiles`
signed, for a repository with no host (tests).
