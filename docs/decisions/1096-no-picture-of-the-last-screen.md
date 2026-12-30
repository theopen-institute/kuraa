---
status: done
area: apps
changes: [1094]
---
# 1096 · No picture of the last screen as the iPhone app starts

> Changes [1094](1094-the-last-screen-shown-as-the-app-starts.md), whose first step showed one.

**Status: asked for by the owner (2026-12-29), 0.39.2 on their iPhone: *"The image loads. But it's unresponsive for
several seconds. That's worse than a loading screen."* Built.**

## What was wrong

The picture looked like the app and could not be used: a tap on it did nothing, and nothing said why. It also hid the
page while the page could be used already. It stayed until every open document's editor was ready, or for six seconds,
and the page has its files, and then the document's text, before that.

## What is decided

1. **What the app shows as it starts is what is there.** "Starting Kuraa…" until the page is drawn, then the page as it
   fills in, each part of it to be used as soon as it is shown. Nothing is shown that looks ready and is not. *Built.*
2. **The picture is no longer kept, and the one 0.39.2 kept is deleted** as the app starts: it may show a document. The
   page's mark for it (`shown`) and the app's lines about it in the log go too. *Built.*
3. **The rest of 1094 stays**: the page's own files served before the hub is ready, and the log's lines for the time
   before that. *Built.*

A start is made to feel short by being shorter. Where its seconds go on an iPhone, 1094's lines in the log say.
