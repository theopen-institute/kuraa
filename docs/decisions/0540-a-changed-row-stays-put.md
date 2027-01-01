---
status: done
area: interface
changes: [0096]
---
# 0540 · A changed row stays where it is; quick changes in one commit

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0650](0650-changed-rows-settle-once-you-are-done.md) and [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).
<!-- /made -->

> Extends [0388](0388-new-documents-at-a-sets-foot.md) (a document added here kept at the foot until the list is
> sorted, filtered or arranged again) to rows changed here, and changes how a document's header fields set through the
> core ([0096](0096-corkboard-and-outline.md)) are committed: one commit for those asked for while one waited its turn.

**Status: built;** when a held row takes its place, changed by [0650](0650-changed-rows-settle-once-you-are-done.md). Reported by the owner (2026-12-08): *"The column values in document sets is sometimes not very
responsive. It takes a few seconds for a click to register in a 'Done' checkbox"*, in the desktop app, *"to do with
clicking out of the title field"*.

Measured on a copy of the set it was seen in (123 documents, about 1,000 commits; sorted by Modified, newest first;
finished ones hidden), in Chromium and WebKit: each box showed its click within 30 ms, a finished row hidden as fast,
the page never busy. What was slow came after. Each change was written and committed in its own turn, so three boxes
ticked in a row were committed 0.9, 2.1 and 2.3 seconds later; and as each commit landed, the list, asked for again,
sorted the row by its new Modified, to the top. A row moved a second or more after it was changed, under the pointer
going to the next one, so a click landed on the row that took its place, or on none.

## What changed

- **A row changed in a sorted list stays where it is.** It is sorted by its values as they were before its first change
  there (a box, a field, its title, a value cleared), so neither the change nor its commit (its Modified) moves it.
  Whether it is shown is its values' now: one ticked finished is hidden as ever, where finished ones are. It takes its
  place when the list is sorted or filtered again, and when it is left; unsorted, nothing moves anyway. Nothing marks it
  (the list's own, for as long as it is open, as 0388's).
- **Header changes asked for while one waits its turn are one commit** (`setHeaderCommitted`, behind `POST
  /api/documents/header`): each is written in its turn, as before, and joins the commit already waiting for its turn,
  if one is, until that commit starts; its message names the fields and the document, or how many documents
  (*Change done, in-process of 3 documents*), co-authored by each who asked. Each request still answers once its change
  is committed, with that commit. A change asked for alone is committed alone, as before.

## Not done

- A row changed from elsewhere (its document's line under the title, the inspector, another person) moves as its values
  say: only what is changed in the list is held there. *Known limit.*
- The set read again for each change, its Modified read from the whole history each time: slow on a long history, but
  not what moved the rows. *Done in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
