---
status: done
area: sync
changes: [0127]
---
# 0288 · The desktop app brings no git program

Changes how the desktop app gets git: since [0127](0127-a-tauri-shell.md) (and the Electron app before it) it brought
its own git program, GitHub Desktop's builds of it (dugite-native, 9.8 MB), so that every device ran the same git.
Follows [0285](0285-a-host-without-the-git-program.md), which left this open.

**Status: built**, and merged (on the owner's word) before a release of libgit2 was pinned (0281). One is since
2026-12-03, `es-git-326e273-kuraa.2` (with [0290](0290-libgit2-compares-names-one-way.md)), released first in 0.22.0.
Without one, no desktop app can be staged: staging refuses a platform it has no libgit2 for, as an app without it
would have no git. A computer's own build stages it (`KURAA_GIT_NATIVE_LOCAL=1`).

The owner (2026-12-03): *"Yes, stop bundling git. I'm positive on using standard git for advanced purposes, but we
can't depend on it. If people need the server features, for example, it's BYO."*

## What changed

- **The app's git is libgit2 alone**, carried in its code's `native/` (0281). Staging (`stage.mjs`) refuses a platform
  it has no libgit2 for, naming how to get one; the release's smoke test refuses an app without it.
- **No git program in the app**: `fetch-git.mjs` and its test are gone, and so are `staged/git/`, the app's `git/`
  resource, and the `KURAA_GIT_DIR` the shell gave its host (and `useGitFolder`, which ran it). A new shell, so the
  release after this is a whole-app update (0145).
- **The computer's own git program, where there is one**, beside libgit2 for what it does better (0248, 0283): serving
  `/git` to git, git's housekeeping, the person's git sign-in, GPG signing. Where there is none, libgit2 alone (0285).
  Settings › Host's *Use the git program too* turns it off.
- **On a Mac, the stub is not a git**: `/usr/bin/git` without the developer tools asks to install them (a dialog). Where
  the git on the PATH is that stub and `xcode-select -p` finds no tools, there is no git program, and nothing is run.

## What it costs

- **Not every device the same git program**: each uses its own, of whatever version, for the little it does. What
  must agree between devices (objects, history, merges) is libgit2's and Kuraa's own (0222, 0248), the same everywhere.
- **Bring your own for the server-like features**: a computer without git serves no `/git` and has no git
  housekeeping; people's own scripts that call `git` need one installed.
- **Where the app looks**: started from the Finder or a launcher, a desktop app's PATH is the system's (on a Mac,
  `/usr/bin:/bin:/usr/sbin:/sbin`), so a git installed elsewhere alone (Homebrew's, without the developer tools) is not
  found.
- **Smaller**: 9.8 MB less in each download; git's licence (GPLv2) no longer the app's to honour by offering its source.
