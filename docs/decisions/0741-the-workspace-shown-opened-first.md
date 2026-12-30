---
status: done
area: sync
changes: [0103]
---
# 0741 · The workspace shown opened first, and read from disk as it opens

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0917](0917-the-other-workspaces-ready-as-they-open.md), [0973](0973-the-rest-of-the-audit-closed.md), [1094](1094-the-last-screen-shown-as-the-app-starts.md), [1099](1099-a-start-held-up-by-its-own-queues.md) and [1100](1100-the-page-starts-as-it-was-left.md).
<!-- /made -->

> Changes [0103](0103-workspaces-out-of-cloud-folders.md), whose hub opened every workspace at once and handed on
> nothing of one until it had opened.

**Status: built.** Asked by the owner (2026-12-13), of Kuraa on the iPhone, after [0739](0739-libgit2-on-a-few-workers.md):
*"what about optimistically fast-loading the last state?"*

## Where it stood

Measured on the iPhone, from the moment the page began to load: the page drawn at 0.46 s, its file list asked at 0.49 s,
and nothing more until the host had opened the workspace shown, at 1.67 s: its five workspaces opened at once on one
JavaScript thread, each slower for the others, and each waited to start syncing (1.0–1.2 s of identity and policy) before
the hub handed it anything. The file list came at 2.25 s, the document's text (0136's preview, typable since 0653) at
2.82 s, the live editor at 3.31 s.

## What is decided

1. **The workspace shown opens first.** The page asks for its own workspace's file list as such (`/api/tree?shown=1`); the
   hub keeps which it was, beside its list (`.kuraa-shown-workspace`), and as it next starts opens that one first and the
   others once it has opened, or after three seconds at most, so a slow one (a cloud service's folder) holds none of them
   long. Each is said to be opening from the start, and what is asked of it waits, as before.
2. **What is read from disk is answered as a workspace starts to sync.** Its host tells the hub once it can answer
   (its request handler made); from then until it has opened, the hub hands it its workspace (`/api/workspace`), its file
   list (`/api/tree`) and a file's text (`/api/files`), GETs only. Everything else waits, as before: what changes it, the
   rooms and the change feed, and whatever reads the workspace's policy. The file list then leaves out the files of its
   spaces, as who may read those is the policy's to say: the page asks for the list again as the change feed lets it in,
   once the workspace has opened, and has them then, with their marks. Not a server's: its answers wait for the policy.

Not done: keeping the page's last state in the browser to draw before the host answers. It would win back only the
half second before the page is drawn and the host answers, and bring a list or a text out of date, and a document's
text kept in the browser's storage.

## What it gave

The same iPhone, the same workspaces, the page from its start: the file list at 0.59 s (from 2.25), the document's text
at 0.90 s (from 2.82), the live editor at 1.15 s (from 3.31). The other workspaces opened by 2.5 s, half a second later
than before.

## Later

- The half second before the page is drawn: the app's start and the host's (not yet measured), the page's own code.
  *Done in [0981](0981-a-start-timed-and-the-iphones-host-started-first.md),
  [0982](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md) and
  [0910](0910-the-first-screen-loads-less.md); what is left of it is in
  [1100](1100-the-page-starts-as-it-was-left.md).*
