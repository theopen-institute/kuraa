---
status: done
area: interface
changes: [1025]
---
# 1080 · The list of your workspaces held to its card

**Status: done (2026-12-28).** Tried in a browser at a phone's width; untried on an iPhone.

The owner's report from an iPhone (App Testing, "Workspace list overflowing", 2026-12-28): in Settings › You, the rows
of Your workspaces were wider than their card, the page slid sideways, and the left of each row was off the screen.

The line under a workspace's name saying where else it is (1025) is one line, cut short with "…" where there is no
room. But the list is a grid whose one column was as wide as its longest line, so the line was never short of room and
the row went out past the card: "Also on Laptop, consolidated-feb2024 and kuraa.theopen.institute" is wider than a
phone.

## What it decides

1. **The list's column is as wide as its card, no wider** (`minmax(0, 1fr)`): a long line of where else a workspace is
   ends in "…" within its row, its whole text in its tooltip as before, and the arrows and the tick stay on the
   screen. *Built.*

## Not decided

- Two devices of one name ("from Laptop or Laptop", in the same report's picture): how the list tells them apart.
  *Settled by [1085](1085-once-each-and-said-plainly.md): each computer is said once, by its key, and so is each name.*
