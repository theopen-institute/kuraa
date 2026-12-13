---
status: done
area: process
---
# 0408 · No release, and no host built, without libgit2 pinned

Interprets [0281](0281-libgit2-carried-by-the-app-and-the-server.md)'s carried builds, after
[0346](0346-libgit2-the-hosts-only-git.md) made libgit2 the host's only git.

**Status: built.**

## What was wrong

A host carries libgit2 as sources.json pins it (`carry.mjs`). Where nothing was pinned, or a platform had no build,
`carry.mjs` carried nothing and said "the host asks the git program": true before 0346, not since. The desktop app's
staging refused an app without it, but only once the Release workflow had started building; the server's build went
on, and would have released a server with no git. And nothing said so before a release began: after an addition to
es-git ([0404](0404-status-lists-freed-at-once.md)), main is unpinned until the "Dependency: libgit2" workflow has
published the new builds and `release.mjs --pin` has pinned them, and `pnpm release` would have tagged and pushed a
release that could not be built.

## What changed

- **`unpinned()`** (`packages/git-native/build/pins.mjs`) says why sources.json gives no build of this es-git (none
  pinned, built from another commit or es-git.patch, none for a platform), or nothing. `carry.mjs`, `pinned.mjs` and
  `use-pin.mjs` ask it, and say the same reasons.
- **`carry.mjs` refuses** where it gives no build for every platform asked for, saying why and what to do: the
  desktop app's staging and the server's build stop there. Their own checks after it are gone.
  `KURAA_GIT_NATIVE_LOCAL=1` carries this computer's build as before, for CI's builds before a pin.
- **`pnpm release` refuses first** a commit whose sources.json and es-git.patch, as the commit has them, give no
  build for every platform, before anything is tagged or pushed; `--untested` does not pass over it. `--candidate`
  makes the candidate all the same and says to commit the pin on it, as a fix is (0237): the pin can be made there.

## What it costs

Nothing more to do than before: a release could not go out unpinned anyway. It stops sooner, and says what to do.
