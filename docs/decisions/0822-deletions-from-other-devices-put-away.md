---
status: done
area: sync
changes: [0814, 0821]
---
# 0822 · Deletions from other devices put away, never removed outright

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0823](0823-what-is-kept-found-again.md) and [0824](0824-put-back-for-everyone.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-15), after 0821 found how they were applied; built.** When another device's
work deleted files, this device removed them from its folder outright: by libgit2's checkout for the branch checked out,
by `rm` for a space's files. Nothing was put away, as a delete made in the app is (0814), and a large deletion was
applied as a small one is.

Nothing was lost to the history, which keeps each file, and a file changed here and not committed was kept (committed
first, and the merge keeps a file changed on one side and deleted on the other). But a person seeing files vanish from
their folder had nowhere to look for them.

## Decided

1. **Put away, never removed outright** (built). Before the files are updated to another device's work, what it deletes
   that this folder has is linked aside (`incoming-deletions.ts`): no copy, on the workspace's disk, beside its
   history. The checkout then removes them as before.
   - Once it is done, what was linked aside is put away as a delete made in the app is (0814, `putAway`): to the
     system's Trash, or kept by Kuraa for thirty days where the device gives none.
   - It goes in a folder named for the workspace (*Novel (deleted on another device)*), the files at their paths in it.
   - Where the checkout fails, nothing is put away, and the folder is as it was: files were linked aside, not moved.
   - A file moved there is moved here, not deleted (the change is read with renames).
   - A space's files that another device's work deletes are put away the same way.
   - Not: a space's files taken away as the folder follows a branch switched outside the app (`follow-git.ts`), nor
     those a sealed server lets go of (`dropSpaces`). The first are the person's own doing, the history keeps them, and
     they come back with the branch; the second are a server's.
2. **Many told, once** (built). When many are put away at once, the page shows a bar until it is seen: *Bo deleted
   40 files. They are in the Trash on this computer, if you need them back.*
   - Many is 0821's measure (`manyGone`): more than ten, or three or more that are half the workspace's files.
   - Who is named is whoever made the commits that deleted them.
   - The last ten told are kept until seen, in memory: a restart forgets them, and the files stay in the Trash.
3. **Never waiting for the person** (decided; settles 0821's *Not decided*). Work is brought in in order, and a commit
   cannot be taken in part: one held for an answer would hold up all that comes after it, from every device, and a
   device left alone would stop syncing without a word. The deletion was its maker's choice. Where it was a mistake
   made outside the app, 0821 asks it of them on their own device first. What is put away here is there if needed.

## Later

- A button beside the bar, *Put them back for everyone*: a commit that undoes another person's deletion, for whoever may
  change those files (the write rules decide), and a word in it that says it is an undo. *Who, settled by the owner
  (2026-12-15): anyone who could delete them may put them back.* *Done in [0824](0824-put-back-for-everyone.md).*
- The notes app's host, which brings work in its own way (`notes-host.ts`), removes notes another device deleted outright
  still. *Done in [0823](0823-what-is-kept-found-again.md).*
