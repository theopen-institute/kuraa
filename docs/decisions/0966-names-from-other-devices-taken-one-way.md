---
status: done
area: sync
changes: [0037, 0136, 0804, 0127, 0268]
---
# 0966 · Names from other devices taken one way everywhere

> Changes what a pack from another device may hold ([0136](0136-what-a-review-of-the-whole-application-found.md),
> [0804](0804-git-audited.md)), what a workspace path is ([0037](0037-host-safety.md)), how the desktop app tells its
> host's answers from its log ([0127](0127-a-tauri-shell.md)), and where a published page is made
> ([0268](0268-pages-published-from-a-server.md)).

**Status: asked for by the owner (2026-12-20)**, after a security audit of that day: three of its findings shared one
root, a name or text another device sends taken one way in one place and another way in the next. Built.

## What was wrong

1. **A file's name reached the desktop app as a command** (the audit's N-5, high). A member of a shared workspace could
   send a tree naming the same file twice, the name holding a new line and then `@kuraa {"call":…}`. The host refused
   the pack, and logged why, the name as it was: *a tree with … twice*. Its log and its answers to the app share one
   output, and the app took any line beginning `@kuraa ` for the host's own. So the second line of that log line was
   run as the host's call of the app: a key taken out of the keychain (the person's identity among them), any folder
   put in the bin, a notification shown. Nothing for the person to do.
2. **A name with a backslash was written over the workspace's own file** (PT-2, high). A tree of a space could name
   `\Chapter 1.md` or `protected\doc.md`, which git takes as it is on a Mac or Linux. The check of what a pack holds and
   the gate took the backslash as any character, so the write rules on `protected/` did not apply; the host's paths took
   it for a slash, so the space's file was written over the workspace's own `Chapter 1.md` or `protected/doc.md` on
   every device holding the space, and then committed there as that device's own change.
3. **On a Windows server, a published page was made outside its folder** (W-2, medium). A document named
   `..\..\x.md` (one name in a tree), published, was written where Windows' `join` took it, outside the folder the page
   is made in.

## Decided

1. **No name another device sends holds a backslash or a control character.** A tree with an entry so named (a
   backslash, a new line, a tab, any other character below a space, DEL) is refused as the pack comes, as a name with
   a slash or `.git` is; and the gate refuses a changed path with one, as it does a link. A name refused for any reason
   is said in quotes, its control characters made spaces, cut at 100 characters. The other device's own words when it
   refuses a fetch are said the same way (`saidByPeer`, 0112).
2. **A workspace path has no backslash.** The host's paths (`WorkspacePaths.resolve`) refuse one, and a control
   character, rather than take a backslash for a slash. Every path the host is given is already written with `/`: the
   page's, git's, the folder's watcher's (it turns the system's separator into `/`), a component's (`featurePath`, which
   keeps turning a component's backslashes into slashes, as a component on Windows may build its paths so), a dropped
   folder's (its names made safe). None was found that relies on the old turning.
3. **A file named so outside the app is left alone.** No new file with a backslash or a control character was ever
   committed by the app (they are among the characters Windows refuses, 0136's `unportablePath`; DEL is added there and
   in the names the app makes for folders). One made outside it, in a Mac's Finder or by git, is not listed among the
   workspace's files, nor committed, nor taken for deleted; the log says it is not synced, and why.
4. **The desktop app knows its host's lines by a tag made for each start.** The app makes 16 random bytes as it starts
   its host and gives them to it in its environment (`KURAA_SHELL_TAG`); the host takes them out of its environment at
   once, so no program it starts has them, and begins each line to the app `@kuraa <tag> `. The app takes only such a
   line for its host's; every other line, `@kuraa ` or not, is the host's log. An output of its own (a third pipe, as
   the signer's are) was weighed: it needs a pipe of another kind on Windows, as the signer's does, where the tag is the
   same on every computer.
5. **No line the host logs begins as one of the app's.** What its console says is written so (`consoleLine`): a line
   break of any kind made a new line and each line after the first indented, a control character but a tab written as
   an escape (`\x1b`), and a first line never beginning `@kuraa`. The log file holds the same. With the tag, this is
   the second wall: a line of the log split by a name can no longer begin as anything.
6. **A published page is made inside its folder, or not at all.** A document whose path has an empty name, `.`, `..`,
   a backslash or a control character is not rendered; the path it is written at is checked to be inside the page's
   folder, whatever the computer's separator; and what the page reads is refused the same way.

The iPhone's and Kuraa Notes' hosts were looked at and have no such gap: they say everything to their app on Bare's
own channel, a JSON object a line, their log a field of one (`{ log }`), and the app acts on the parsed object's keys;
the console does not reach that channel. What the desktop app writes to its host is JSON, a line each, which never
holds a line break. Neither is changed.

## What a workspace that already has such a file sees

A history may already hold a file with a backslash in its name, put there by git on a Mac or Linux (the app never made
one). Its devices of this version then refuse what the others send of it as long as the file is in the snapshot, saying
*refused what the other device sent: a tree with an entry named with a backslash or a control character (“…”)*; each
device's history check (0826) says the same of its own history, in Health. Nothing is written or taken away meanwhile.
Taking the file out of the workspace with git (`git rm`) on a device that has it mends it: the next snapshot no longer
holds it. Refused rather than carried, as a prototype may, since no file of the app's was ever so named.

## Steps

1. A tree naming a file with a backslash or a control character refused (objectCheck.ts `treeProblem`), and the gate's
   changed paths (gate.ts `unsafePaths`); names said safely (`saidByPeer`). *Built*; packs.test.ts, peers-review.test.ts.
2. `WorkspacePaths.resolve` refuses a backslash and a control character (`unnameable`, base/files.ts); such a file
   outside the app left out of the list and of commits (file-list.ts, outside-files.ts); DEL among the unportable.
   *Built*; workspace-paths.test.ts.
3. A published page made inside its folder (publications.ts `insideRender`). *Built*; publications.test.ts.
4. The desktop host's lines tagged (host.rs, src/host.ts) and its console written safely (deviceEntry.ts
   `consoleLine`). *Built*; deviceEntry.test.ts, host.rs's tests (compiled, not run here).

## Later

- Other places that turn a backslash into a slash in a path (commit-files.ts and repositoryLibgit.ts `workspacePath`,
  worktree-paths.ts) are reached only by paths the host has already resolved, so no longer by one with a backslash; they
  could refuse one too, for one rule in every place. *Known limit.*
