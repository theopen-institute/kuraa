---
status: done
area: interface
changes: [0072]
---
# 0639 · Read only: a quiet mark at the document's top right, not a bar over it

> Interprets [0066](0066-permissions-without-a-centre.md) and [0508](0508-people-who-only-read.md) (a document you may
> not change says so, and whom to ask) for where and how it is said.

**Status: asked for by the owner (2026-12-11); built.** Of the green bar above each document for someone who only
reads the workspace: *"We don't need this whole green bar. Just show a subtle indicator that this is read only in the
upper right corner of the document screen."*

## What it is now

A document you may not change shows **Read only**, small and muted with a lock, at the document's top right
(`AccessBar.vue`'s `.read-only-mark`): beside the ⋯ or the window's monogram where one is there, clear of a pane's grip
and × where there are several. Why, and whom to ask, is its tooltip, and what a screen reader reads of it: *You can read
this workspace, and comment, but not change it. Ask Ada if you should.* (0508), or a rule's names (*Only Ada can change
this document*, 0066). It can be reached by Tab, so the tooltip is there without a mouse.

What else the bar said stays a bar: who reads the document, where fewer than everyone do (`readers-line`), and, once,
that your changes were not kept (0072). Both ask something of the reader that a mark in a corner would hide.

## Not decided

- Whether the mark should fade in a page alone (focus), as the ⋯ and the crumbs do. It stays shown: it is the only
  sign there that typing will do nothing. *Decided against: it stays shown, the only sign there that typing will do nothing.*
