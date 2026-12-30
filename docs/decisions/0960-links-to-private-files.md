---
status: done
area: people
changes: [0109, 0222, 0938]
---
# 0960 · Links to private files: kept, shown as not available, and the base's commits naming none

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1109](1109-ten-more-open-questions-answered.md).
<!-- /made -->

> Builds the item [0938](0938-private-files-sealed-in-an-unsealed-workspace.md) left for later: *commit messages on the
> workspace's own branch naming a path in a space*. Changes [0109](0109-a-documents-own-files.md), whose references
> follow a move, and [0222](0222-kuraa-makes-its-own-merges.md), whose moves are said in the commit, where what moved is in a
> space.

**Status: decided by the owner (2026-12-20); built.** The owner: *"links to private documents are okay because they're
being made by people who can read them. Have the display show they're not available to people who can't read them."*

## Why

A file shared with fewer people (a space, 0066) renamed or moved has its links in other documents written again (0109),
the workspace's own documents among them, and the commit doing so on the workspace's own branch said `Rename <from> to
<to>` with `Kuraa-Moved` trailers naming both paths (0222). Every member reads that branch's history, so a file's names
reached those it was kept from. A link names a file only because someone who reads it wrote one: the owner keeps those.

## What is decided

1. **Links to a private file stay, and follow it.** Written in a document everyone reads by someone who reads the file,
   they are theirs to write; a move writes them again, as for any file.
2. **The workspace's own commit names none of its paths.** Where what moved is in a space (a file there, or a folder
   only its files are in), the commit on the workspace's own branch says *Links follow a moved file* (or *folder*, or
   *files*, for several moved outside the app), with no `Kuraa-Moved` trailer for it. That branch never holds the file,
   so no merge of it needs the trailer (0222 follows a move only for a file one side changed and the other moved); the
   space's own commit, which its readers merge, says the move in full, trailers and all. A move of what the branch does
   hold is said as ever, beside it. As the app moves a file (`renameFile`) and as one moved outside it is taken
   (`OutsideMoves`), by one rule (`movesOnBase`, file-moves.ts; `commitPaths`'s `onBase`).
3. **Narrowing is left as it is.** *Move <path> to a narrower audience*, committed on the workspace's own branch as a
   file leaves it, names a path that branch had until then: its commit takes the file away, so its tree names it anyway,
   and the policy names the space by a hash of the path (0938, *What the base keeps*), which confirms it. The message
   says nothing the branch did not show already. What narrowing leaves behind is 0938's step 4 to say, in Permissions….
4. **A link to a file not yours to read says so.** Muted, with *Not available to you* as its tip; followed (⌘-click, the
   bubble's Open), it says *Not available to you.* rather than *not a file in this workspace*, and opens nothing. A link
   to a document by its id shows *Not available* in its title's place, and the bubble offers no Peek. Bookmarks to one
   say the same. How it is known, from what is there already:
   - **Held but not yours**: the owner holds every space (0110), and the file list marks what its audience leaves them
     out of (0687, `unlisted`): the page knows at once.
   - **Not here, under a folder fewer read**: the host matches the path against the folder permissions the policy names
     by their hash (`/api/access`'s `notYours`), asked once by the page for a link's file it does not have, and links are
     drawn again when it says yes (`notYours.ts`; `ctx.files.notYours`, kuraa.page.files 1.6).
   - **Someone else's private file** (New private file, 0687) leaves nothing of it here, not even its name: a link to it
     is not found, as one to a deleted file is. A link by id already says *It may be deleted, or you can't read it.*

## Not decided

- **Whether a link's words should say less.** A link to a private file keeps the words its writer gave it, in a document
  everyone reads, and for a link by path its path: the owner's choice (1). Whether the app should offer to word one
  vaguer as it is made, or warn, is not looked at. *Decided against by [1109](1109-ten-more-open-questions-answered.md): the words are the writer's.*
