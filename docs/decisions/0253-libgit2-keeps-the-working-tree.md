---
status: done
area: sync
---
# 0253 · libgit2 keeps the working tree and index

The first of [0248](0248-libgit2-the-core-git-beside-it-on-servers.md)'s *What it takes*, item 1, in part:
the working tree and index, which every edit touches, answered by libgit2 ([0227](0227-libgit2-in-the-host.md))
rather than handed to the git program. A phone, which has no program, can now see what changed, stage it,
commit it, check files and branches out, and move its branch forward.

## What it answers

`LibgitRepository` now answers all of the interface's working tree and index (0224) itself:

- **status**, as `git status --porcelain --untracked-files=all --no-renames`: each untracked file (not its
  folder), a repository inside the workspace listed as one folder and never looked into (0136), the index's
  record of each file's time and size brought up to date as git's status does (not when quiet);
- **the files**, as `ls-files` (tracked, untracked not ignored, by paths, by a pattern);
- **staging**, as the program's (git.ts, `stage`): each path by its name alone, those gone taken out first,
  then those here added, a folder's files under it, its files gone taken out, a repository inside left out,
  what is ignored left out; **unstaging**, as `rm --cached`;
- **whether the index differs from HEAD** at some paths, and **the index as a tree**;
- **a tree of the working tree's files** on a base, from an index of its own (an index in memory, in a
  repository opened for it alone): the repository's index is not touched;
- **checking out** files from a commit over what is here (one not there left, as git refuses it), and a
  branch made or moved and checked out (`checkout -B`): the files first, refused where they would overwrite
  a change here;
- **moving forward** (`merge --ff-only`): the files as the commit has them, refused where that would overwrite
  a change here, then the branch, where it is still where it was, with git's reflog line;
- **a first commit of the working tree** (making a workspace), its message as `git commit -m` keeps one.

Each is checked against the git program by `repository-libgit.test.ts`: the same changes made in two copies of
one repository, one kept by each, and their index trees, statuses, files and heads compared after each step.

## Files as they are stored

The host runs the git program with `core.autocrlf=false` and `core.eol=lf` on every command (git.ts,
`AS_STORED`): files are compared with their blobs, and rooms are seeded from blob ids that must be the same on
every device, whatever line endings anyone's settings ask for. libgit2 takes no settings on the side; it reads
the repository's. So before it first works on the working tree, `LibgitRepository` writes those two into the
repository's own settings where what it reads says otherwise (a person's `~/.gitconfig` with
`autocrlf = true`, as Git for Windows sets; `core.eol` unset on Windows, where it means crlf).

In the repository's own settings rather than kept in memory, which libgit2 cannot do: so the person's own git
then takes the files as the host does, too. A person's git with `autocrlf = true` would otherwise check out
Windows line endings, which the host, reading files as stored, takes for a change. As `core.symlinks=false`,
which the host already writes there (0037).

## A lock held, said as git says it

Where another program holds the index (or one stopped midway and left its lock), libgit2 says "the index is
locked"; git names the file (`Unable to create '…/index.lock': File exists`). The host tells a lock apart from
other failures by that name (saving.ts: "another program is using git in this folder"), so `LibgitRepository`
says it as git does, whichever git the host asks.

## The interface made smaller

`stage`, `unstage`, `files` and `indexTree` took another index file (`index`). Nothing asked for one; it is
gone from the interface and from the program's side.

## es-git's additions

Three, in es-git's style, with the earlier ones in `es-git.patch` (not offered upstream: the owner's call):

- `repo.statuses(options)`: the options es-git declared and never passed;
- `Index.inMemory()` and `index.readTree(tree)`: an index with no file, read from a tree;
- `repo.setIndex(index)`: that index the repository's, in that instance alone, so it can add working
  files and be written as a tree.

Found on the way, in git2-rs under es-git: `index.addAll` with a callback and no paths reads the pattern each
file matched where there is none, and the process falls over. The whole workspace is staged as the pattern `*`.

## Not yet

- **Settings and remotes** (0248's item 1): since done, [0255](0255-libgit2-keeps-settings-and-remotes.md). *Done in [0255](0255-libgit2-keeps-settings-and-remotes.md).*
- **Hooks.** The program's `git commit` runs the repository's hooks for the first commit; libgit2 runs none.
  Kuraa sets none, and a workspace's first commit is Kuraa's own. *Decided against: Kuraa sets none, and a workspace's first commit is Kuraa's own.*
- **Files checked out, one of them not in the commit.** The program refuses the whole command; libgit2 checks
  out the others. The host asks for one file at a time, one it has seen in the commit. *Decided against: the host asks for one file at a time, one it has seen in the commit.*
- **An ignored path named to be staged.** The program refuses it (`add` names it and fails); libgit2 leaves it
  out, as it leaves out what is ignored under a folder. Nothing in the host names one. *Decided against: nothing in the host names one.*
- **The default.** As 0248 says: once libgit2 answers all of the core, and packs have run beside git's
  fetch a while. *Done in [0283](0283-libgit2-and-packs-the-default.md).*
