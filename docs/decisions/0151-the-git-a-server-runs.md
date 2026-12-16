---
status: done
area: sync
---
# 0151 · The git a server runs

> Follows [0099](0099-servers.md) (a server, in workspaces as itself),
> [0112](0112-server-hardening.md) (`server status`) and
> [0025](0025-merging.md) (merging by document, with `git merge-tree`).

**Status: built.** A server on a VPS would not join a workspace: `kuraa-host server join` said
`spawn git ENOENT` at once, with git installed, on the service's PATH. Its log showed two more
things: one workspace on its list *could not open: Its folder is gone*, and merges of work from two
devices failed with `git merge-tree failed: usage: git merge-tree <base-tree> <branch1> <branch2>`.

## What happened

- **A join waited on every workspace listed.** Before joining, a server asks whether it holds the
  workspace already (`heldWorkspace`), by running `git config` in each listed workspace's folder.
  Node starts a program in a folder that is not there as it does one that is not installed:
  `spawn git ENOENT`. That was not caught (`allowFail` covers git's exit, not its not starting), so
  one workspace whose folder had gone stopped every join, saying git was missing.
- **The server's git was too old.** Kuraa merges with `git merge-tree --write-tree`, which came in
  git 2.38 (2022). Ubuntu 22.04 ships 2.34, which knows only the old form and prints its usage.
  The desktop app carries its own git; a server, and a host from a release or the repository, run
  the computer's, and nothing said which they needed.

## What changed

- **A join passes over a workspace whose folder is gone.** It is still listed, with why (*Its folder
  is gone*), and `server remove <id>` takes it off; but it holds nothing to compare, so it is not
  looked into, and a git that fails to start there is taken as not this workspace.
- **Git not starting says which.** A git run whose folder is gone says *… is gone: git cannot run
  there*; with the folder there, *git could not be started (git): is git installed, and on the
  PATH?* Both were `spawn git ENOENT`.
- **A git too old says so.** `gitProblem` names a git that is not there, or older than 2.38. A host
  and a server say it as they start (`warning: git 2.34.1 is too old to merge: …`); `server status`
  names the git it runs (`git: …`, and the same warning); a merge that meets the old usage message
  fails with that sentence, not git's usage.
- **Said, not refused.** A server that would not start for its git would, updating itself, count as
  a release that did not start, and be put back a release
  ([0052](0052-the-server-updates-itself.md)'s launcher) for something no release changes. Everything but merging works with an older git, and members' devices merge
  meanwhile; so it starts, and says what to do.
- **Written down.** The README's requirements and a server's install steps say git 2.38 or later;
  [Running a server](../wiki/Running-a-server.md) says what an older one does, and how to take a newer
  one into the running service.
