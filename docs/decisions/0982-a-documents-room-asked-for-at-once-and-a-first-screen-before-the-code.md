---
status: in progress
area: interface
changes: [0341, 0910]
---
# 0982 · A document's room asked for at once, and a first screen before the page's code has run

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).
<!-- /made -->

> Changes [0341](0341-a-release-commit-checked-for-its-version.md), step 7, whose wait for the host to say which
> features are on before a document opens held back the asking for its room and text too; and
> [0910](0910-the-first-screen-loads-less.md), whose page showed nothing until its code had run. Follows
> [0981](0981-a-start-timed-and-the-iphones-host-started-first.md), whose review found these.

**Status: asked for by the owner (2026-12-20), going on from 0981 with no device at hand; steps 1–3 built, checked by
the browser tests, none measured on an iPhone.**

## What is decided

1. **A document's room and its file's text are asked for as its editor is mounted.** The document still opens once,
   with its features, when the host has said which are on or after 3 s. But its room (the host asked, its connection
   made, its changes brought) and its file's text need none of that: they are asked for at once, and the opening takes
   them, on their way or come, in place of asking then. A room replaced meanwhile is let go of and asked for anew; one
   whose editor goes before it opens is closed. Only the first opening: a document opened again asks as before.
   *Built.*
2. **The page says *Starting Kuraa…* until its code has run and the app is drawn in its place**, in the colours of the
   apps' own first pages, light and dark: in the page's HTML, so it is there as soon as that is read. In an app (the
   desktop's and the iPhone's bridges mark the page `in-app`) it shows at once, so the app goes from its first page to
   this one with nothing changing where it went blank between; in a browser after half a second, so a quick opening
   shows nothing of it. The notice of a browser too old takes its place, and the iPhone app's look at whether its page
   is drawn on coming back does not count it. *Built.*
3. **A workspace's git settings are written only where they are not so already.** `receive.denyCurrentBranch` and
   `core.symlinks` were written at every opening of every workspace; a `core.` setting written has the repository
   opened again and memory collected two seconds later, as the first screen is being answered. *Built.*

## Later

- The words before the app is drawn are in the system's light or dark, not the person's theme or own choice of light or
  dark: those are read by the page's code. *Done in [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md).*
- Those words are English, not in the person's language. *Done in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
- A document's tab still waits for the file list before its editor is mounted (its type is the list's to say): the
  type kept with the tab would let the asking start with the page. *Done in [1100](1100-the-page-starts-as-it-was-left.md): the page starts from the file list as it was kept.*
