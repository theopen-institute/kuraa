---
status: done
area: sync
---
# 0618 · One process to a workspace's folder; no link committed

> Answers [0613](0613-what-the-core-review-of-10-december-found.md)'s L8 and M3. Adds to
> [0037](0037-host-safety.md) (links) and [0479](0479-several-people-signed-in-at-once.md) (one hub to a folder).

**Status: accepted; built.**

## One process to a workspace's folder (L8)

Nothing kept two hosts in two processes off one folder: the desktop app and a `pnpm dev`, the command line's host, or
a notes app given Kuraa's folder each led the same rooms, wrote the same marks of what was written and not committed,
and took each other's saves as changes made outside the app. Within one process a hub already refused a folder
another person's hub had open (0479).

- **A host holds its workspace's folder while it runs**, by a lock in git's folder, `.git/kuraa/host.lock`, as your
  settings' store and a server's folder are held (`processLock.ts`, 0121: its process and when the computer started,
  so one left by a process gone, or before a restart, is taken over). Kuraa's host and the notes app's both take it
  as they start, before they write anything, and let it go as they close, or as a start fails.
- **Another process's host is refused**, saying so: *This workspace's folder is open in another Kuraa on this
  computer (process N): one at a time works in a folder.* A hub lists it as a workspace that could not open, with
  that reason.
- **Within one process it is shared** (`holdShared`): taken by the first host, let go of by the last. Two hubs of one
  process keep to 0479's rule themselves; a host closed and opened again (a person switched, a workspace reopened) is
  never refused by itself.
- **`pnpm try`'s `pnpm dev`, serving your `pnpm dev`'s workspaces, shares them** (`KURAA_SHARE_FOLDERS=1`), as it
  did, and says so as it did: it is how a branch is tried on what you work with.

## No link committed (M3)

Every other device refuses a commit that adds or changes a link (the gate, and the pre-receive hook of pushes: 0037),
and the outside sweep (0373) and the spaces never take one. But the commit builder's staging did, where a link was
named or in a folder named: a link renamed, a folder holding one moved, a held delete undone (0397 puts links back as
links), a first commit of a folder. Each such commit was then refused at every merge, on every other device.

- **Staging never takes a link** (`stageInto`, under every commit made from the working tree: the index's, a tree of
  files, a first commit): one new is left out; one the history has stays as it has it there, whatever it points to
  now; one gone is taken out, as any file gone is. So a link renamed in the app is taken out of the history at its old
  name and left in the folder, uncommitted, at its new one.
- What 0037 says of links stands otherwise: listed, never opened or followed, renamed or deleted as themselves.
