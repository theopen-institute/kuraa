---
status: done
area: people
changes: [0688, 1074]
---
# 1075 · A claim joined beside the copy here, and who is in each

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1077](1077-a-backup-of-its-own-for-each-copy.md).
<!-- /made -->

**Status: done (2026-12-28).** The two things [1074](1074-a-workspaces-separate-copies-shown.md) left for later.

## 1. Both kept

Opening an invite link for a claim of ownership, with a copy of the workspace on the device, asked one thing: whether that
copy moves over, which leaves the workspace for good. Someone who wanted to see the other copy first, or to work in
both, had to leave one. The question now has a second answer, **Keep both**: the claim is joined into a folder of its
own, as a fork made beside is ([1070](1070-forks-made-beside-and-known-of.md)), and the copy here stays where it is.

- **Nothing is said in the workspace.** The person hasn't moved over, so they aren't counted among those who have.
- **It isn't offered where encrypted spaces wait for them.** Those come along only with the copy of someone who reads them
  ([0753](0753-recovery-made-simple.md)). Joined beside, they would stay behind, and the claim could no longer be moved over to.
- **Nor where there would be nothing to keep apart**: a claim made before forks had an ID of their own
  ([1069](1069-a-fork-is-a-workspace-of-its-own.md)), and a workspace joined again in the place of a removed copy.
- **Cut short, it goes on as it was asked.** A join stopped as Kuraa closes is gone on with at the next start
  ([1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md)), and still into a folder of its own.

*Built* (`HubJoins.join`'s `beside`; `AddWorkspaceDialog.vue`; `hub-fork.test.ts`, `workspace-copies.spec.ts`).

## 2. Who is in each

In *Separate copies of this workspace*, each copy on this device says who is in it, its owner first: *In it: Bo and
you*. It is read from that copy's own record on this device. Of a copy that isn't here, the workspace knows only that it
exists, who made it and when (1070), and no one is told more.

*Built* (`HubForks.of`; `WorkspaceCopies.vue`).
