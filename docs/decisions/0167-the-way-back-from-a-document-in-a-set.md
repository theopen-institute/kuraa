---
status: done
area: interface
---
# 0167 · The way back from a document in a set

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0853](0853-a-testers-fourth-round-the-page-top-and-files-brought-in.md).
<!-- /made -->

> Adds to [0142](0142-document-sets.md) (document sets) and [0164](0164-a-set-only-in-its-list.md)
> (a set shown only as its list).

**Status: built.** The owner: *"When viewing a document inside a document set, there should be a
breadcrumb in the top left to go back. When viewing a document set itself however, don't show
breadcrumbs for the workspace root."*

## What changed

**A document in a set shows the way back.** At the document's top left, opposite its ⋯, the folders
it is in, from the workspace down: `Novel › Chapters` for `Novel/Chapters/one.md`. Each is shown when
clicked, in its folder's view, so the set comes back as its list. It is drawn over the document as
the ⋯ is, faded with it while the page is alone, and not while a past version is shown.

**Only in a set.** A document in any other folder has none: the file tree is the way to it, as
before. The core does not know of sets: it draws the crumbs where some folder view offered for the
document's folder says it is first for it (`FolderView.first`, 0142), which `@kuraa/sets` says of
its list for a set. A view of another component's that says so for its folders gets the same.

**No workspace in a set's crumbs.** The set's header lists the folders above it without the whole
workspace before them: a set at the top level shows its name alone, `Novel/Chapters` shows
`Novel › Chapters`. The document's crumbs leave it out too. The workspace is navigation's (its name
at the sidebar's head); the corkboard, outline and text keep it in theirs, being where a folder is
browsed up to the top.
