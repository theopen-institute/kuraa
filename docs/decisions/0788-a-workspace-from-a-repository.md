---
status: done
area: sync
changes: [0445, 0487]
---
# 0788 · A workspace from a repository

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-14), from a tester's report; built.** *"Should be an option to pull from
GitHub repo"*, a tester wrote under Add a workspace, whose ways were a new folder, an invite link and an existing
folder. Two wishes read in it: a workspace of one's own back from its backup on GitHub, on a computer where the list of
your workspaces does not offer it (not synced yet, or never there); and any repository of notes or writing, worked on
in Kuraa.

## Decided

1. **A fourth way, Repository** (built): an address pasted (https, SSH, git's own; `file://` too), copied. Where the
   owner may open folders (the desktop app, a host's owner), as **Existing folder** is: a server, and a browser on one,
   offer neither. The ways' names shortened so four fit (*New folder*, *Invite link*, *Existing folder*,
   *Repository*); the line under them says each, and the people's words that named one follow.
2. **One of your backups brings its workspace back** (built). An address that is a personal backup of one of your
   workspaces (told apart however it is written: https or SSH, a sign-in or `.git` in it, any case) copies that
   workspace here as Your workspaces does (0445): from your computers that hold it, else the backup; the same
   workspace, not a copy of its files. Here already, it says so.
3. **Any other is copied as a new workspace** (built): into a new folder in the hub's folder, named after the
   repository, its history kept beside it as any new one's (0700); every branch fetched, `main` checked out, else
   `master`, else the first by name; with the token kept for its site, else git's own sign-in for SSH. Added as a folder
   that keeps versions is, and syncing from the start with your other computers, as a workspace made here does. What
   cannot be copied (no answer, refused, nothing in it) is said, and nothing of it is left.
4. **The repository stays its `origin`, and Kuraa does not sync with it by itself** (built). Pushing to someone's
   repository unasked could surprise; to keep one in step, make it the workspace's personal backup.

## Not decided

- Offering, once it is copied, to keep the repository as the workspace's personal backup (with a token that may push). *Done in [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
