---
status: done
area: apps
changes: [0369]
---
# 0488 · The Document menu always in the menu bar

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0734](0734-the-go-menu-always-there.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-08); built.** It changes how the System menu bar component puts Kuraa's
menus in the desktop app's menu bar ([0369](0369-what-the-platform-offers.md), its step 4), and adds
`platform.menuBar` 1.1.

The owner: *"The document menu appears and disappears, which is disorienting. Keep it there always."*

## What was there

The component put in only the menus with something in them that could be done now. Document holds what is done to
the open document (Insert table, Next conflict, This document's settings), so it was there while a document was open
and gone when none was, or a past version of one was shown. The menus after it moved along as it came and went.

## What is decided

- **Document is always in the menu bar.** With nothing in it that can be done now, it holds one greyed line, *No
  document open*.
- **`platform.menuBar` 1.1: an item's `disabled`**, shown greyed and not to be chosen, as a pop-up menu's item already
  has it. The desktop app reports 1.1. An app that is still 1.0 shows the line as an item to choose, which does
  nothing when chosen.
- Go and Tools still come and go with what is in them; the owner asked about Document alone. *Go: settled by [0734](0734-the-go-menu-always-there.md).*
