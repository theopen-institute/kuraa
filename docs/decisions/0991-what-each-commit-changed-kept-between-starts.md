---
status: done
area: research
---
# 0991 · What each commit changed kept between starts, by Khaani

> Goes on from [0603](0603-khaani-shown-at-once.md), whose *Not decided* left it open: what each commit changed was
> read again, in the background, each time the app started (2.6 s for the owner's 611 commits).

**Status: built.**

## What is decided

1. **Khaani keeps what each commit changed on the device** (`kept('changes')`), by the commit's id, as it keeps a
   project's words (`wordlog.ts`): a commit never changes, so a start reads only the commits made since the last. It is
   written a moment after a reading, and as the workspace closes.
2. **Khaani's, not the host's.** The host's reading for the repository (0603 §2) is still kept for a run alone: Sets'
   columns and Search's `by:` read the whole history only when asked, where Khaani reads it a few seconds after every
   start.
3. **What is kept of commits no longer in the history is let go of** when the whole history is read (a dashboard's
   last changes), so a history rewritten or a branch changed leaves nothing behind. `CHANGES`, in the code, is raised
   when a commit's changes would be read otherwise, and what was kept before is then read anew.

## Tested

`components/khaani/test/changes-kept.test.ts`: a second start reads only the commit made since; a commit gone from the
history is let go of; what another version kept is read anew. Not timed on the owner's workspace.
