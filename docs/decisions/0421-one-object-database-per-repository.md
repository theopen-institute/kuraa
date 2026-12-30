---
status: done
area: sync
---
# 0421 · One object database per repository opened

Interprets [0281](0281-libgit2-carried-by-the-app-and-the-server.md)'s carried es-git; follows
[0404](0404-status-lists-freed-at-once.md), whose "Left" named it.

**Status: built.**

## What was wrong

es-git's `Repository.odb()` keeps about 24 bytes a call that are never freed, of the same kind as 0404's status lists
(an object handed through napi-rs that is not collected). The host asked for the object database at each read, write
and existence check, so the desktop app's host grew by about 1 MB an hour: after 0.23.2's fix of 0404, 6 h 37 m of
it held some 380,000 blocks of 16 and 32 bytes. Outside the host, with the app's es-git: 600,000 calls of
`repo.odb().exists(…)` grew the process by 18 MB (with a crash at exit as they were let go); the same calls on one
`odb()` kept, not at all.

## What changed

- **The host asks once per repository opened** (`odbOf` in `repositoryLibgit.ts`): the object database is kept with
  the repository it came from, and asked for again only when the repository is opened again (a `core.…` setting
  changed, packs taken away, `letGo`, `close`), when it is dropped with it. libgit2 gives a repository one object
  database, so every `odb()` was the same one: nothing read or written differs.
- **No new build of es-git**: es-git.patch is unchanged, so no new release of the builds and no new pin.

## What it costs

Nothing kept that was not already: the object database lives as long as its repository did.

## Left

- Why `odb()` is never collected is es-git's, as 0404's was; another of its methods returning a wrapper per call
  (`index()`, `config()`, `revwalk()`) may hold memory alike. None is called as often; looked at if the host still
  grows. *Known limit.*
