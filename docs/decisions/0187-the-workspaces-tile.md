---
status: done
area: interface
changes: [0180]
---
# 0187 · The workspace's tile, the sidebar put away

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0190](0190-the-sidebar-without-its-strip.md).
<!-- /made -->

**Status: superseded by [0190](0190-the-sidebar-without-its-strip.md)** (no strip, and so no narrow form for the tile to sit on). **Before that, built.** Put away, the sidebar's corner above its strip holds the workspace's tile in place
of the connection's light alone. It revises [0180](0180-the-sidebar-put-away-to-its-strip.md).

The owner, of the light there: not convinced by a green dot in the corner. Of the alternatives
offered: *"Do [a workspace monogram], but clicking on it should have the function of [＋] (opening a
new document). Show a plus when hovering over it to indicate this effect."*

## What is decided

**The tile** (`@kuraa/sidebar`): a 28px square, rounded as the header's ＋ is, centred above the
strip in the header's place (the icons do not move), quiet (`--selected`) with the workspace's
initial in the text's colour. Faint with the rest of the narrow column (0180).

- **Its initial**: the first letter or digit of the workspace's name as one sees it (a grapheme:
  an accented letter, a cluster of a script written in them), past a leading mark (`_drafts` is D),
  in capitals where its script has them; with no letter or digit, the name's first character
  (`workspaceInitial`).
- **Pointed at or in focus, ＋**: the initial gives way to ＋, on the accent, drawn as the header's
  ＋ is, so it says what a click does.
- **Clicked, a new document** (0097), as ＋ makes one: the sidebar stays put away. Right-clicked,
  ＋'s menu (0156). Its tooltip and name: *New document in ⟨workspace⟩*, with its keys.
- **The connection's light on its corner, only while not connected**: while connected, nothing is
  seen (the light is still there for screen readers, and its tooltip on the corner); connecting or
  lost, its dot, ringed in the sidebar's colour. This settles what 0180 left open, the other way:
  the corner says nothing while all is well.

Shown, the sidebar's header is as it was (0156): the light, the workspace's name, ＋.

## What is not decided here

Whether the tile should offer the workspace's menu (switching workspaces) as well, with the sidebar
put away; it does not now: the strip's icons bring the sidebar, and its name, back.
