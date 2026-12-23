---
status: done
area: interface
---
# 0541 · A set opens its documents in a new tab or a new pane

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1016](1016-the-ways-of-opening-one-list.md).
<!-- /made -->

> Extends [0490](0490-peeks-over-the-page.md)'s *Open in* (a set's choice of where a document clicked opens: Page, Side
> peek, Centre peek) with the two other places [0192](0192-one-page-tabs-and-beside.md) opens things: a tab of its own and the
> pane beside.

**Status: built.** Asked for by the owner (2026-12-08): *"In addition to page, side peek, and center peek, new tab and
new pane should be options for opening document set items."*

## What changed

- **Open in** offers **New tab** and **New pane** after Page, Side peek and Centre peek. A document clicked in such a set
  opens as ⌘-click opens it (a tab of its own) or as ⌥-click does (in the pane beside, made if there is none), from a
  peek too: the peek closed first, as 0490 has it. Where one pane is seen at a time (0443), the pane beside is reached
  as ⌥-click reaches it.
- Written in the set's file as `open: tab` and `open: beside`, the names `OpenIn` (page-kit) has for them; a file
  that says something else is read as Page, as before. A core from before this reads them as Page too.
- ⌘-click and ⌥-click keep their meaning in every set: a tab and a pane beside, whatever the set says.
