---
status: done
area: apps
changes: [1100]
---
# 1103 · The page kept as it changes, not only as it is left

> Changes [1100](1100-the-page-starts-as-it-was-left.md), whose page kept what the next one starts from only as it was left.

**Status: asked for by the owner (2026-12-29), from their iPhone's log. Built. Not yet on an iPhone.**

## Where it stood

The first starts of 0.39.3 on the owner's iPhone were quicker than 0.39.2's by what
[1099](1099-a-start-held-up-by-its-own-queues.md) gave (the editor ready at 2.4 s from 3.2), and by nothing of 1100's:
the files still came after the hub was serving, and the text after the workspace had opened. The page's storage on the
phone had nothing kept in it at all.

It was kept only as the page was told it was hidden or closed. Both times the app had been closed a second or two after
it went to the background, before its host had finished saving. Whether the page was told too late, or not at all, is not
known; either way, what is kept only at the last moment is not there after an app is swiped away, which is how many
people close one. The browser test loads the page again, which always tells it.

## What is decided

1. **The page is kept as what it would start from changes**: as its host answers something otherwise than was kept, as a
   document shown opens, and each time the host has written one shown to its file (within two seconds of typing, as the
   host saves). No timer of its own. Nothing is written where nothing is different. *Built* (`keptPage.ts`).
2. **As it is left too**, for what was typed since. *Built.*
3. **Whole, or not at all**: while a document shown is still opening, or a past version is shown in its place, what was
   kept before stands. Else a page left in its first second would keep no text, and the next would start with none.
   *Built.*
4. **An answer the page began from stands until its host has answered**, so that keeping the page meanwhile does not
   let go of it. *Built.*
5. **The log says where a page began from what was kept** (*begun as it was left*), among the start's steps, so an
   iPhone's log tells whether it did. *Built.*

6. **Set up after the files are listed**, which it reads at once. Set up before, it stopped the page of `pnpm dev`,
   left blank, and a built page logged an error at each start. A browser test holds the page to starting with none.
   *Built.*

## What it costs

On a Mac, keeping the page takes 0.8 ms with a document of 30 KB shown, and 6 ms with one of 300 KB, at most once each
time the host saves.

## Later

- Tried on an iPhone, by the log's line. *Done: the owner's iPhone has had it since, and none of their reports since is about it ([1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)).*
