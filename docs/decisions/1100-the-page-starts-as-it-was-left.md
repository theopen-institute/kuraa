---
status: done
area: apps
changes: [0653, 0741, 1096]
---
# 1100 · The page starts as it was left, and is typed in before its host answers

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1103](1103-the-page-kept-before-it-is-left.md) and [1105](1105-small-open-items-the-page.md).
<!-- /made -->

> Changes [0741](0741-the-workspace-shown-opened-first.md), which decided against keeping the page's last state, and what
> [0653](0653-typed-in-as-it-opens.md)'s early text is read from.

**Status: asked for by the owner (2026-12-29): *"Can't we load up the simple page with editing before the host starts,
based on a cache?"*, and, told that what is typed may then have to be merged: *"Accept the possibility of having to
manage a merge in order to make editing start as fast as possible."* Built, and measured on a Mac. Not yet on an iPhone.**

## Where it stood

The page is drawn well before its host can answer: on the owner's iPhone at 0.95 s, its files at 2, a document's text at
2.4 to 3. What it waits for is, nearly always, what it had when it was last left. 0741 set this aside, as it would win
half a second and could show a text out of date. On the iPhone it is two seconds; and since 0653 a text typed in while
its room opens is merged into the room, whatever the room holds.

This is not 1094's picture: what is shown is the page itself, and it can be used.

## What is decided

1. **As the page is left** (hidden, or closed), it keeps the answers its first screen is made of (the workspaces, the
   open one's name, files and components) and the text of each document shown. *Built* (`lastAnswers.ts`).
2. **The next page starts from them**, each once, and asks its host all the same. Where the host answers otherwise, or
   not at all, what asked asks again and is answered by the host. No tab is closed because a kept file list lacks its
   file. A kept list of workspaces is started from only where it has the one to be opened:
   one just added is waited for. *Built.*
3. **A document's kept text can be typed in at once**, as 0653's is, and what was typed is merged into the document when
   its room is there. Where both changed the same words, both are kept, side by side, marked *Typed as it opened* and
   *In the document*. *Built.*
   Who may change it is taken as it last was, for a document that could be changed as the page was left; any other waits
   for its host to say so, as before (0136). The host is asked at once, and holds to its rules whatever the page shows.
   *Built.*
4. **Only where the format merges for itself**, as Markdown's do. Of another, a clash would let go of what was typed, so
   its text is waited for as before. *Built.*
5. **Only for a host on this device**, on every such device. Elsewhere others may have changed the files, and who may
   read them, since. *Built.*
6. **Kept as everything the page keeps for a person** ([0173](0173-each-person-their-own-storage-in-a-browser.md)): theirs alone, gone as they sign
   out, never on a shared computer; at most two million characters, nothing being kept beyond that. *Built.*

## What it gave

On a Mac, with the iPhone's host in the same runtime, from the start to each (medians of four): files 755 ms from 936,
the document's text 794 from 983, its editor 994 from 1083. The page is drawn at 735; the text now follows it by 60 ms.

## Not decided

- What is typed before the host answers is only in the page until the room is there. The app stopped in that second or
  two loses it, as with 0653. It could be kept as it is typed, and merged by the next page.

- A document that someone else has made read-only for this person since the page was left: what is typed before the host
  says so is let go of, and nothing says it was. *Done in [1105](1105-small-open-items-the-page.md).*

## Later

- The page itself sooner: its files served by the app, before the host's code is read (0.65 s on the owner's iPhone).
