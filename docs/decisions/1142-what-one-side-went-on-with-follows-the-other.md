---
status: done
area: sync
changes: [0222, 0892, 1125]
---
# 1142 · A comment made as its document is renamed goes with it, and a paragraph typed on in is one

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1161](1161-what-two-devices-both-put-in-comes-once.md) and [1165](1165-a-first-comment-follows-its-document.md).
<!-- /made -->

> Two things the people sim ([1119](1119-people-simulated.md)) found in its first evening with
> [1141](1141-a-document-both-renamed-alike-merged-as-one.md), both in how two sides of a history are merged.

**Status: built.** With merge version 14, which no release has yet; Pandoc's merge's own version is 4.

## What happened

- Ben renamed a document in the second in which Farid answered a comment on it. The rename moved the folder of the
  document's comments; Farid's answer was a new file in it, under the old name. A merge follows a file one side moved
  and the other *changed* ([0222](0222-kuraa-makes-its-own-merges.md)); one *added* stayed at the old name, beside no
  document, where no one sees it. Farid's page was still open and saved the answer again under the new name, so that time
  it was only there twice.
- Two people wrote in one document together, and then apart. Both their devices had the same new paragraph from the time
  together; one of them then typed on at its end, and the other added more below. The merge took them for two paragraphs
  put in at one place, and kept both ([0892](0892-merge-version-12-fewer-conflicts-kept.md)): all they shared was there
  twice.

## What it decides

1. **A file one side added in a folder the other moved goes where the folder went**, by the moves the commits say: a
   comments' folder, or any other. Not where the folder still has something in it (it has not gone), nor where the new
   place has had a file of that name since before. A change someone may not make comes in at neither place
   ([0066](0066-permissions-without-a-centre.md)). *Built.*
2. **A paragraph both sides put in, that one of them typed on in, is one: the longer.** It begins with all the other says,
   three words or more. Less than that is chance, and both are kept. This also takes the words a commit caught half typed
   ([1125](1125-what-the-people-sim-found-mended.md)) for the whole ones, where that is where they end. *Built.*

## Not decided

- A paragraph both put in, and *both* typed on in: they begin alike and end differently, and are still kept as two. Two
  versions to choose from would say it; a beginning in common is also how two people's own sentences can be.
