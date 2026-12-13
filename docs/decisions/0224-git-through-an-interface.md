---
status: done
area: sync
---
# 0224 · Git through an interface of Kuraa's own

Step 2 of [0221](0221-a-host-on-phones.md), worth doing whether or not a phone ever runs Kuraa.

## What it is

The host asks a workspace's git through one interface, `Repository` (`packages/host/src/repository.ts`),
in Kuraa's terms: its objects (files, folders, commits), its refs, its history, its working tree and
index, its settings and remotes, and what it fetches, pushes and serves to other devices. Nothing in
the host, the server or the personal backup builds a git command line any more. A test fails if one
does (`repository.test.ts`).

Its one backend so far is the git program (`repositoryProgram.ts`). It asks each question with the
same commands and flags as before, so step 2 changes where git is asked, and very little of what is
asked. Step 3 puts a second backend, in-process, behind the same interface.

- **One git kept running for objects.** Files, folders and commits named by id are read through one
  `git cat-file --batch` that the repository keeps running and asks in turn, not one git started for
  each. It holds nothing open while nothing is asked, so it never keeps a process from ending, and it
  stops with the host.
- **Larger questions in one go.** Questions that took several gits now take one. A commit made from
  the working tree is one call (`treeWithFiles`, then `writeCommit`), not a temporary index driven by
  hand in five places. A commit signed by Kuraa is one call with a `sign` function.

**Measured** on the merges in Kuraa's own repository (306, as 0222 measured them). Version 8's merges
took 37 s through the interface at first, about what they took before it. Then questions about an id
(which commit, which tree) went to the git kept running, not to a `rev-parse` each: 812 `rev-parse`s
became 306. The merges then took 38.1 s against version 7's 33.2 s in the same run, within 15%, the
same tree every time. Much of what is left is documents merged as documents (0222).

## The run contract: 1.5

A sync component (the personal backup) was given the repository's raw git (`SyncGit.run`). It now
gets the same in Kuraa's terms: settings, remotes, refs, how far ahead the branches are, fetch and
push. That is an addition, so the contract goes to 1.5 (0196) and nothing already published breaks.
`run` stays for syncs written before 1.5, marked deprecated. It works only where the device has the
git program, and on a phone it throws. `@kuraa/sync-git` uses only the new methods.

## What changes, small as it is

- **Fails loudly by default.** Listing a tree and comparing two trees throw where git fails, unless the
  caller says failure is fine (`mayFail`), as the calls with `allowFail` did before. Where git failed,
  the write rules (`peers/gate.ts`) used to stop. They still do, not quietly reading "nothing changed".
- **Names read as names everywhere.** Two of the gate's questions (the last change to a file on each
  side of a merge, and a file's version to keep) used to read a name with `*`, `?` or `[` in it as a
  pattern. They now read it as itself, as every other question already did (0136).
- **The personal backup's fetch** is asked as a device's fetch is: no submodules followed, protocol 2.
- **Messages read by Kuraa.** Co-authors are read from a commit message's last paragraph, and the
  history list splits a subject from the rest itself. Before, git's own `%(trailers)`, `%s` and `%b`
  did this. For the messages Kuraa writes, the two agree.
- **No branch checked out.** The repository says so as null. The host keeps saying `HEAD` where it
  always has (`Host.branchName`).

## What stays the git program's

Some answers depend on git itself:

- finding renames by likeness (a file's history followed back through them, and what a commit renamed);
- serving fetches to other devices (`upload-pack`);
- serving the HTTP that git clients use (`http-backend`);
- fetch and push over SSH and HTTPS.

They are on the interface like everything else, so the host does not care who answers. An in-process
git answers what it can (step 3); where it cannot, it says so (`NotHere`), and a server makes up for it
(0221's step 9).
