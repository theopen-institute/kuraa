---
status: done
area: components
---
# 0610 · Settings › Components in cards, every part grouped

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0614](0614-components-in-tabs-by-level.md) and [1007](1007-a-components-settings-on-its-page.md).
<!-- /made -->

> Asked by the owner (2026-12-10): *"Break the components page into distinct sections, each representing specific
> semantic concerns. It's now all just one big wall of text."* (Settings › Components, the list.)

**Status: built.** It adjusts how the list 0592 (step 3) made is drawn, and carries 0585's groups (step 4) from
For you to the other parts.

## What was wrong

The list was one card. For you, how the workspace is organised, This device, Document formats, the blocks no feature
brings and the other downloads were each a heading and a thin line inside it, so some sixty rows ran on as one block.
Only For you's features were grouped (Writing, Organising, Research…), under faint headings that read as table rows. The
workspace's twelve features and the device's eight were each one run, the device's mixing what runs code (R, Podman,
Pandoc, TinyTeX) with the system's menus, touch and notifications.

## Decided

1. **Each part is a card of its own**, as Settings' other pages have theirs: For you; *How “…” is organised*; This
   device; Document formats; Blocks; Other downloads; or, pressed, Needs attention alone. How many are on and how many
   need attention is said above the cards, not inside the first.
2. **Every part's features are grouped by what each does**, by the manifest's `category` as For you's are (0585 §6):
   the workspace's into Writing (Templates), Organising (Document details, Document sets, Shapes, Documents in
   documents, Links), Research (Annotations with Comments and Coding, Kuraa Khaani), Bringing in and sending out
   (Publish) and The app itself (the Editor); the device's into Code and rendering and **The system** (the menu bar,
   pop-up menus, haptics, notifications: the app's own, named for what they are on a device). A part with one group
   has no heading.
3. **A group's heading reads as a heading**: the text's colour and a size above the rows', space above it, the first
   row under it without a line of its own; the count beside it, muted.
4. **Folded only where it was**: For you's app's own (Sidebar, File tree, the theme editor) folded at first, as 0585
   step 4 has it; every other group open, so nothing the workspace or the device switches is out of sight. Folding is
   kept per part.

## Not decided

- Whether a group could say what it is for in a line under its heading, as each part does.
  *Decided against: explanations go behind (?) ([0657](0657-a-persons-feature-set-otherwise-on-its-page.md), [0930](0930-fewer-words-everywhere.md)).*
