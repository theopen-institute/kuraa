---
status: done
area: apps
changes: [0488]
---
# 0734 · The Go menu always in the menu bar

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0909](0909-the-workspaces-in-the-go-menu.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-13); built.** It extends [0488](0488-document-menu-always-there.md), which
kept Document in the desktop app's menu bar, to Go.

The owner: *"Make it so the go menu is always displayed. It's confusing when it's there sometimes and not others."*

## What was there

Go holds Back and Forward, and the System menu bar component put it in only while one of them could be done: gone in a
fresh tab, or once there was nowhere left to go back to, and the menus after it moved along as it came and went.

## What is decided

- **Go is always in the menu bar, with Back and Forward always in it**, in that order, each greyed while there is
  nowhere to go that way, as a computer's apps keep theirs. Greyed, an item shows no key: the key is the command's,
  given only while it can be done.
- Tools still comes and goes with what is in it; the owner asked about Go alone.
