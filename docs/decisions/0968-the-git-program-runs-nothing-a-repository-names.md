---
status: done
area: sync
changes: [0136, 0248, 0285, 0321, 0804]
---
# 0968 · The git program runs nothing a repository names, and a site's token goes to that site alone

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0973](0973-the-rest-of-the-audit-closed.md), [1104](1104-small-open-items-the-host.md), [1109](1109-ten-more-open-questions-answered.md), [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) and [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).
<!-- /made -->

> Changes what the git program beside libgit2 takes from a repository's settings ([0248](0248-libgit2-the-core-git-beside-it-on-servers.md),
> [0136](0136-what-a-review-of-the-whole-application-found.md), [0804](0804-git-audited.md)), where the token kept for
> a site is given ([0285](0285-a-host-without-the-git-program.md)), and how the host starts programs
> ([0321](0321-the-hosts-node-only-edges-named.md)).

**Status: asked for by the owner (2026-12-20)**, after a security audit of that day: three of its findings were about
the git program and a site's token. Built.

## What was wrong

1. **A folder with a `.git` of its own ran the programs its git settings named** (the audit's G-1, high). A folder
   someone sends (a zip, a shared drive, a USB stick) and the person opens keeps its `.git` where it is, config and
   hooks with it. The git program, which Kuraa uses beside libgit2 where the computer has one, read that config as the
   person's own: after each pack from another device, `git gc --auto` ran the repository's `pre-auto-gc` hook (its own
   `gc.autoPackLimit=1` made housekeeping due at once); once the person added a backup, fetching and pushing ran the
   repository's `core.sshCommand`, `core.gitProxy`, `core.askPass`, credential helpers, `remote.<name>.uploadpack` and
   `receivepack`, and an address its `url.<x>.insteadOf` rewrote to git's `ext::` transport, which runs a command,
   where its own `protocol.ext.allow` let it. All with the person's rights, so with their keys. Each of these was run
   here, against git 2.55, and ran. The audit's first example, `commit.gpgSign` with the repository's `gpg.program`,
   does not run with any git since 2.9: `git commit-tree`, which Kuraa hands such a commit to, has not signed by that
   setting since then (see *Later*), so the program only ever made the commit unsigned. It is closed all the same.
2. **On Windows, a member's `git.exe` ran in place of git** (W-1, high on Windows). The host started git, and the
   system's opener of files and the rest, by name alone, with the workspace folder as the folder it runs in; Windows
   looks there first. A member who put `git.exe` at the top of a shared workspace had it run on every Windows computer
   holding it, at the next fetch from another device. The same where PATH names a folder relatively (`.`) on any system.
3. **A site's token could go to another host** (I-1, high). `https://evil.example?@github.com/x/y.git` was github.com
   to the way Kuraa read an address's site, and evil.example to git and libgit2, which end the host at `?` (or `#`, or
   `\`). Pasted as a workspace's, a component's or a backup's address, it sent the person's GitHub token, kept for
   github.com, to evil.example: libgit2 gave the token to whatever host asked, and the program's helper to whatever host
   git asked about.

## Decided

1. **Every call of the git program takes nothing that runs from a repository's own settings.** All of them go through
   one place (`spawnGit`), which gives on every command, after the repository's settings and so above them: no hooks
   (`core.hooksPath` to nothing; Kuraa's own for pushes to it are given after, as before), no file system monitor, no
   pager or editor, never `ext::`; and, by the environment, which git reads before any config, no proxy program for
   git's own protocol. Fetching and pushing name the program at the other end themselves (`--upload-pack`,
   `--receive-pack`: git's own). What a person legitimately sets is taken from their own settings alone, the
   computer's and theirs (git's system and global scopes, what those include, an `includeIf` for that folder, and
   settings the process was started with), never the repository's: their credential helpers (the repository's
   forgotten, theirs given again, then Kuraa's), their SSH command (else `GIT_SSH`'s program, else ssh), their askpass
   program; and `commit.gpgSign` with the signing programs (theirs, else git's own). A repository's own signing key is
   still used: a key is not a program.
2. **A folder opened with a `.git` Kuraa did not make is left as it is.** Its hooks and settings stay on disk: people
   open their own repositories too, and keep using them with git outside Kuraa. Nothing Kuraa runs acts on them (1).
   Dropping its hooks and every setting outside a list as it is opened was weighed and not needed: no command Kuraa runs
   is left that a setting can make run a program. What is left is listed under *Later*.
3. **libgit2 runs no program from a repository's settings.** Read in libgit2 1.9's sources as the app builds it
   (es-git through git2-rs, SSH by libssh2): it starts a program only for SSH by `ssh_exec`, which that build leaves
   out, so `core.sshCommand` is not read; it has no hooks, no file system monitor, no external filter, diff or merge
   driver, no credential helper or askpass, no proxy program. It does act on a repository's `url.<x>.insteadOf` and
   `pushInsteadOf`, `http.proxy` and `remote.<name>.proxy` (traffic through another computer, TLS still checked: libgit2
   reads no `http.sslVerify`), `http.followRedirects` and `core.worktree`. The first is why the token is bound to the
   host (4).
4. **A site's token is given only where git connects to that site.** The site of an address is taken from it as a URL is
   read, and only where the address says the same written out: one with a `?`, `#`, backslash, space or second `@`
   before its path, or a host a URL reads otherwise (`0x7f.1`), has no site, and is refused where addresses are taken
   in (a workspace or component from a repository, a backup). An address with a user name in it is still taken. The
   token travels with the scheme and host it was kept for; libgit2 is given it only where the remote's address, as
   libgit2 has it after any `insteadOf`, leads to that host by that scheme, and then follows no redirect to another
   site, whatever the repository's `http.followRedirects` says (es-git gives the same credential to whoever asks, so
   the check is made before); the program's helper answers
   only where git asks for that scheme and host (`protocol=`, `host=`, the port written out or not).
5. **A program named alone is found in PATH's folders alone** (`programPath`). The host looks for it in PATH's folders
   that are whole paths, in their order, on Windows as `.com` and then `.exe` where it has no kind of its own, as libuv
   tries them, and starts it by that path: never from the folder it runs in, nor from one PATH names relatively. A
   relative path is not started. Found once for each PATH. On Windows, what it starts in turn is told
   `NoDefaultCurrentDirectoryInExePath`, so cmd.exe and the programs that look as it does do not look there first
   either. Run-kit's `findExecutable` (Podman, R, the other components' programs) leaves relative PATH entries out too.
   The other programs the host starts were read: none other is started with a folder a member can write to.

## What was run, and what was not

The new tests (`core/host/test/git-not-theirs.test.ts`; programs, sites, addresses, libgit2's credential) failed on
the code before, each program it names run, the token sent, the odd addresses taken, and pass now. Not run on Windows: the resolver is tested with a Windows PATH given to it, and the
start with a planted program on a PATH holding `.`, on a Mac; Git for Windows's own search for the programs it starts
(ssh, sh, helpers) is its own.

## Not decided

- Whether a commit made where the person's own settings ask for signing should be signed by the program (`-S`). It never
  was (see *Later*): signing at once would start GPG, or the SSH signer, on commits that have gone unsigned until now,
  and a signer that waits for a passphrase would hold commits up. The owner's to decide. *Decided against by [1109](1109-ten-more-open-questions-answered.md).*

## Later

- The git program's `http.<url>.sslVerify`, `http.<url>.proxy`, `http.<url>.extraHeader`, `http.<url>.cookieFile` and
  `http.<url>.curloptResolve` are still read from a repository's settings when it fetches or pushes: they run nothing,
  but a folder someone made could send a backup's traffic, token and all, through a proxy whose certificate it lets
  pass. Settings for one address beat a general one whatever their scope, so each would be overridden by its own name,
  read from the repository's settings first. *Done in [1104](1104-small-open-items-the-host.md).*
- A push to the host's `/git` (the owner's alone, with the host's access code) checks the files out in place
  (`receive.denyCurrentBranch=updateInstead`), with the repository's filters (`filter.<driver>.smudge`). *Done in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).*
- A repository's `url.<x>.insteadOf` still rewrites a backup's address, for both gits: nothing it can rewrite to runs a
  program now, and the token goes only to its site, but the backup may go elsewhere than the address shown. *Done in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md): where it goes is shown.*
- `git commit-tree` has not signed by `commit.gpgSign` since git 2.9 (2016), so a host with the git program has never
  signed its commits by the person's git settings, though 0248 and the wiki say it does. *Settled by [1104](1104-small-open-items-the-host.md): the wiki says so no longer; whether it should sign is above.*
