---
status: done
area: sync
---
# 0255 · libgit2 keeps settings and remotes, and makes repositories

The rest of [0248](0248-libgit2-the-core-git-beside-it-on-servers.md)'s *What it takes*, item 1, that a device
asks every day, after the working tree ([0253](0253-libgit2-keeps-the-working-tree.md)): a repository's
settings, its remotes, and making one. With these, a phone can make a workspace, join one, and keep the settings
the host keeps there (peers/config.ts, peers/identity.ts, sync-git's online copies), with no git program.

## What it answers

`LibgitRepository` answers them itself, as `git config`, `git remote` and `git init` do:

- **settings read** as git reads them: the computer's, the person's, the repository's own, and what they
  include; a setting's last value, every value of one, those whose names match a pattern (a regular expression,
  as git takes it), and the repository's own alone;
- **settings written** to the repository's own: one set (refused where it has several values, as git refuses
  it), one added beside the others, one taken away, every value or those matching; nothing said where there was
  nothing to take away. A change that finds them locked is tried again for two seconds, as the program's is;
- **remotes** listed, added (with git's fetch refspec), and removed with their remote-tracking refs and
  settings, as `git remote remove`;
- **a repository made**, on the branch named or as the settings say (`init.defaultBranch`), with what git's
  `init` sets for this computer (whether file modes hold, whether names' case does); made again over one, nothing
  lost.

`repository-libgit.test.ts` checks each against the git program: the same reads after each change, in two copies
of one repository.

## Where a new setting goes

Where a repository's settings have a section twice (`[kuraa]` written by two programs), git adds a new setting to
the last, libgit2 to the first. Each setting's values, and their order, are the same; nothing in Kuraa reads
settings by their place in the file. Not made alike.

## After a change to git's own settings

libgit2 keeps what `core.…` settings say as it first reads them (whether links are checked out as links, file
modes, line endings). After a change to one through `setSetting` and the rest, the repository is opened again, so
the next checkout follows it: the host sets `core.symlinks=false` (0037) as it starts.

## es-git's addition

One: `repo.deleteRemote(name)`, libgit2's `git_remote_delete`, with its spec, in `es-git.patch` with the others
(not offered upstream: the owner's call).

## Not yet

What libgit2 still hands to the program, where there is one (0227, 0248): a log of some paths or by message, a
file's history through renames, renames found by likeness, a zip, the network (fetching from and pushing to
remotes that are not Kuraa devices), and serving `/git`; housekeeping; then the defaults. *Settled by [0346](0346-libgit2-the-hosts-only-git.md).*
