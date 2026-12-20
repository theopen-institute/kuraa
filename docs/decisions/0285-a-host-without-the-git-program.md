---
status: done
area: sync
---
# 0285 · A host without the git program

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0968](0968-the-git-program-runs-nothing-a-repository-names.md).
<!-- /made -->

[0248](0248-libgit2-the-core-git-beside-it-on-servers.md)'s end state, after [0283](0283-libgit2-and-packs-the-default.md):
libgit2 is the host's git, and the git program, where there is one, does beside it what it does better. This record
is what a host with **libgit2 alone** does about each thing the program did: a phone (0260), a computer with no git
program, or one whose owner turned it off (0283's *Use the git program too*).

**Status: built.** The owner (2026-12-03), on the gaps: online copies over https by *a token Kuraa keeps*;
serving `/git` *only where git is* for now, with Kuraa serving clones itself written up as a decision for later
([0286](0286-kuraa-serving-clones.md)). *"We want to be moving to libgit2 as much as possible wherever performant."*

## The program beside libgit2 only where it starts

With `KURAA_GIT` not set or `libgit2`, the program is beside libgit2 only where `git --version` answers (asked once
for each program, `gitProgramHere`); where it does not, libgit2 alone, and the host says why as it starts (`gitInUse`:
*libgit2, alone (no git program here)*). Before, a computer with no program had one beside libgit2 that failed each
thing asked of it. The warning a host or server gives as it starts about its git (0151, `gitWarning`) is given only
where the program is the host's git: libgit2 needs none. A server's status (`kuraa-server status`) says the git in use,
not the program's version alone.

## Each gap

| What the program did | With libgit2 alone |
|---|---|
| Serving `/git` (`git clone`, `git push` against a host) | **Not served**: 501, saying the host has no git program and to clone from a computer that has one. Kuraa serving clones itself: [0286](0286-kuraa-serving-clones.md), for later. |
| `git fetch <device>` from the command line | Gone with it, as serving `upload-pack` is. |
| GPG-signed commits (`commit.gpgsign`) | **Not signed, said once** for each repository (the host's log): nothing here can sign as git does. Kuraa's own signing is untouched. |
| Online copies over https: the person's credential helper | **A token Kuraa keeps** (below). SSH: the agent, else `~/.ssh`'s key, as before (0257). |
| Pruning what nothing reaches (`gc`) | Kuraa's own housekeeping, its safe half (0256): never takes anything away. No prune of Kuraa's own for now: measured (below), too little builds up to be worth the risk. |
| People's own scripts calling `git` | Need a git program on the computer. |
| The component test kit (`@kuraa/component-test`) made its workspace with `git` | By the host's own git (`repositoryAt`): a component's tests need no program. |

## Online copies over https: a token Kuraa keeps

A token for each site (`github.com`, a GitLab, any git host over https: its host, and its port where the address names
one), kept as one of the person's credentials beside their key (`online/<site>.json`, `online-logins.ts`), as a
reference library's key is (0177, 0181): never in a workspace, a commit, a log or a page, and never shown again.

- **Given** under each online copy over https, in its subpanel (Settings › Components): the token, and a user name
  where the site asks for one (else `oauth2`, which GitLab asks for and others take). Routes: `/api/logins` (by the
  copy's address), only where the host keeps its person's credentials.
- **Used** for every fetch and push of an online copy at that site (`syncGitOf`, the `login` of a fetch or push): libgit2
  signs in with it; the git program, where it is beside libgit2, asks the person's own credential helpers first and
  Kuraa's after them (a helper reading it from the environment, never from the command line). A helper that stores
  what worked (the Keychain's) may keep a copy of the token.
- **Where a site asks for a sign-in** and none is kept, or refuses the one kept, the copy's error says so and where to
  give one.
- **On all the person's computers** where they choose (0206): a site's token always may travel, as it is no
  component's; taken off the others when removed here.

## Pruning: measured

The owner's workspaces (2026-12-03), months of daily use on several devices, by `git fsck --unreachable --no-reflogs`:

| Workspace | Commits | Stored | Unreachable objects | Their size, uncompressed |
|---|---|---|---|---|
| field-notes | 325 | 966 KB | 224 | 383 KB |
| kuraakhani | 92 | 1.3 MB | 0 | 0 |
| shared-workspace | 366 | 3.1 MB | 201 | 86 KB |

Hundreds of kilobytes at most: a prune would save little, and taking objects away is where a mistake loses work
(0248). Measured again if a workspace with large files (images, PDFs replaced often) shows otherwise.

## The desktop app's own git program

Decided after: the app brings none ([0288](0288-the-desktop-app-brings-no-git-program.md)).
