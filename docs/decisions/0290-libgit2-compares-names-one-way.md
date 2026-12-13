---
status: done
area: sync
---
# 0290 · libgit2 compares names one way, on Windows

Interprets [0281](0281-libgit2-carried-by-the-app-and-the-server.md)'s builds of libgit2: a change to libgit2 itself,
the first Kuraa makes (es-git.patch changes es-git, not the libgit2 it builds).

**Status: built**, found by the libgit2 workflow's try on Windows on Arm before 0.22.0.

## What was wrong

In a repository that ignores case (`core.ignorecase`, Windows' default) libgit2 compares paths ignoring case in two
ways. It sorts the index with `strcasecmp`, which on MSVC it makes the C runtime's `_stricmp`, and walks the working
tree with its own `git__strcasecmp`. On Windows on Arm the two order a name with a letter beyond ASCII differently:
the runtime's before `a`, libgit2's after `z`. So the index and the working tree are not walked in step, and a file
named `ünïcode.md`, `café.md` or `日本.md`, committed and unchanged, is had as deleted and as new at once: status says
so, and a checkout or a move forward refuses to overwrite it. Windows on x64 orders them as libgit2 does, by chance
of its runtime; Linux and macOS have no `_stricmp`.

## What changed

- **libgit2's own comparison alone, on MSVC**: its `msvc-compat.h` maps `strcasecmp` and `strncasecmp` to
  `git__strcasecmp` and `git__strncasecmp` in place of `_stricmp` and `_strnicmp`. `build-es-git.mjs` takes
  libgit2-sys (the crate that builds libgit2) from crates.io as es-git's `Cargo.lock` pins it, its checksum checked,
  changes that one header, and gives es-git's build that copy (`[patch.crates-io]`). Windows' builds only.
- A new release of the builds, `es-git-326e273-kuraa.2`: the Windows ones differ from what `kuraa.1` would have been
  (never published).

## What it costs

- A step of the build to keep: a libgit2-sys of another version is taken as `Cargo.lock` says, and the build stops
  if the header is no longer as it was, to be looked at again (libgit2 may have changed it upstream).
- Comparing ignoring case, libgit2's way folds ASCII letters alone (`Ü` and `ü` differ), as `_stricmp` does in the C
  locale: nothing lost.
