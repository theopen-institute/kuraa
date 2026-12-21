---
status: done
area: research
---
# 0603 · Khaani shown at once

Interprets [0570](0570-kuraa-khaani.md) (a project's dashboard, its lines' and kinds' pages) for speed: nothing of what
they show changes.

**Status: decided; built.**

> The owner (2026-12-10): *"The Khaani are a bit slow to load now... Loading should be near-instantaneous. If some things
> need to load up in the background async, that's fine."*

## Measured

On the owner's Aging Project (one project, 179 documents of 1.1 MB, 611 commits), a host just started:

| | before | after |
| --- | --- | --- |
| A project's dashboard, first shown | 5.4 s | 0.09 s once read beforehand (below); 0.8 s within its first seconds |
| …shown again | 0.2 s | 0.04 s |

Of the first 5.4 s, 2.6 s went on reading what each of the 611 commits changed, only to say when each document last
changed (the order of a kind's latest three, and the Changed column of a kind's page); 0.4 s on reading and parsing its
documents, again each time it was shown (0.07 s once read, and as much again parsing each concept map's body for its
shape).

## 1. When each document last changed: not waited for

A project's reply waits a moment (150 ms) for its documents' last changes. Where the history is not read by then, it is
answered without (each kind's latest ordered by the documents' own dates meanwhile), the history read on, and the page
told once it is (as after any change), so it asks again and the cards take their order. Its words and their days (the
figures) were already asked apart and drawn when they came.

## 2. What each commit changed, read once for the host

A commit never changes: what each changed is now kept by the host, for the repository, the first time any feature
asks (`WorkspaceContext.history.changes`), one reading at a time. Sets' Created and Modified columns, Search's `by:` and
Khaani each read the whole history the first time, three times over on a host just started; now once, the others
waiting for it.

## 3. A document read again only once it changed

Khaani's host part keeps each document of its projects as last read: its header, its words and (when its kind's shape
reads its body) its text parsed, read again only where its text is no longer the same. The concept maps' list (0589,
Coding's links) reads from the same.

## 4. Read beforehand

A few seconds after a workspace opens with Khaani on, each project is read as its dashboard would be (its documents
and its history's changes), in the background, so that the dashboard first shown has only what changed since to read.

## 5. Drawn from what it was

The page keeps each project's last reply, and its figures', while the workspace is open: its dashboard, a line's page
and a kind's page are drawn from it at once, and again as the new reply comes. It asks the host once at a time: each
save says something changed, and those said while a reply is on its way are asked for once it is in.

## Not decided

- What each commit changed is not kept between runs of the host: the first reading, in the background, is redone each
  time the app starts (2.6 s above). Kept on the device, as Khaani's word counts are (`wordlog.ts`), it need not be.
  *Done in [0991](0991-what-each-commit-changed-kept-between-starts.md).*
