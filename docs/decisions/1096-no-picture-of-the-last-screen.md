---
status: done
area: apps
changes: [1094]
---
# 1096 · No picture of the last screen as the iPhone app starts

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1099](1099-a-start-held-up-by-its-own-queues.md) and [1100](1100-the-page-starts-as-it-was-left.md).
<!-- /made -->

> Changes [1094](1094-the-last-screen-shown-as-the-app-starts.md), whose first step showed one.

**Status: asked for by the owner (2026-12-29), 0.39.2 on their iPhone: *"The image loads. But it's unresponsive for
several seconds. That's worse than a loading screen."* Built.**

## What was wrong

The picture looked like the app and could not be used: a tap on it did nothing, and nothing said why. It also hid the
page while the page could be used already. It stayed until every open document's editor was ready, or for six seconds,
and the page has its files, and then the document's text, before that.

The log of the owner's iPhone, its two starts on 0.39.2 with a picture, each step in seconds after the app began:

| | first | second |
| --- | --- | --- |
| The picture shown | 0.25 | 0.26 |
| The host's code read, the page served | 0.65 | 0.64 |
| The page drawn, under the picture | 0.95 | 0.92 |
| The hub serving | 1.18 | 1.12 |
| The workspace shown open | 1.71 | 1.58 |
| The files shown, under the picture | 2.07 | 1.94 |
| The document's text shown, under the picture | 2.41 | 2.97 |
| The editor ready | 3.28 | 3.10 |
| The picture gone | 3.32 | 3.14 |

So for some three seconds nothing answered, the files there for more than one of them.

## What is decided

1. **What the app shows as it starts is what is there.** "Starting Kuraa…" until the page is drawn, then the page as it
   fills in, each part of it to be used as soon as it is shown. Nothing is shown that looks ready and is not. *Built.*
2. **The picture is no longer kept, and the one 0.39.2 kept is deleted** as the app starts: it may show a document. The
   page's mark for it (`shown`) and the app's lines about it in the log go too. *Built.*
3. **The rest of 1094 stays**: the page's own files served before the hub is ready, and the log's lines for the time
   before that. *Built.*

A start is made to feel short by being shorter.

## Later

- The half second from the page served to the hub serving, and the one after it until the workspace shown is open: the
  page is drawn by then, and waits for its files. *Done in [1099](1099-a-start-held-up-by-its-own-queues.md) and
  [1100](1100-the-page-starts-as-it-was-left.md).*
- The second or more from the files shown to the editor ready: what the components ask meanwhile (`details/documents`,
  `shapes/shapes`) takes the host over a second.
