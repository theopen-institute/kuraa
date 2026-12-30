---
status: done
area: interface
---
# 0168 · The sidebar put away

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0180](0180-the-sidebar-put-away-to-its-strip.md), [0294](0294-the-page-at-a-phones-width.md) and [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md).
<!-- /made -->

**Status: built; revised by [0180](0180-the-sidebar-put-away-to-its-strip.md)** (put away, the sidebar is its strip of icons, faint; the two buttons below are gone). The sidebar can be put away for a quieter page, and brought back, by keys or
by a button. It is less than composition mode ([0120](0120-composition-mode.md)): only navigation
goes, and the panels, history and the ⋯ button stay.

The owner: *"The sidebar should be hideable, also toggleable with a hotkey, so that it creates a more
minimalist typing experience. There should be a visual cue about how to open it back, but it should
be subtle and non-distracting."*

## What is decided

**The core hides it, as it draws the column.** Navigation is a layout's ([0087](0087-navigation-is-made-of-components.md)),
but the window's columns are the core's. So hiding is the core's too, whatever layout is in use. The
layout's column is gone, and the page takes its width at once (no sliding: the text would be wrapped
again at every step, [0117](0117-motion.md)). The layout stays mounted, unseen and out of the focus's
way. Its view chosen, folders open and scroll, and what is typed in its search are as they were when
it comes back.

**Keys: ⌘\\ (Ctrl+\\)**, to hide and to show. ⌘B is bold, and ⌥⌘B is a browser's bookmarks. ⌘\\ is
free in the browsers and is what other writing and note apps use. It is matched by the physical key
(`Backslash`), so it works on a layout that types something else there, as # on a German keyboard.
It is in Markdown and shortcuts (⌘/), under *Finding your way*. It does nothing with no layout in use
(the core's own menu, 0087) or with the page alone (0120).

**Bringing it back: a quiet button where it was.** At the upper left of the page, opposite the ⋯ at
the upper right, there is the sidebar's outline at 45% opacity. It is clear, with a background, when
pointed at or reached with Tab. Its tooltip names it and its keys. It fades in as the sidebar goes. A
page's text has 32px or more of room at its left, so the button never covers it. Folder views
(0096) and code with line numbers run nearer the edge, so they are moved over while the sidebar is
away. So is the way back from a document in a set ([0167](0167-the-way-back-from-a-document-in-a-set.md)),
which is at the same corner: it goes just right of the button.

**Putting it away with the pointer: the sidebar's own button.** It is the same outline, in the
header's row before its buttons. It is unseen until the sidebar is pointed at or the button has the
focus, and always seen where there is no pointer to point with. A layout is given
`hideNavigation()` and `navigationKeys()` for it (`FEATURE_API_VERSION` stays 1: the contract only
grew). Put away with the focus in it, the focus goes to the page.

**Search brings it back.** What the search finds is listed in the sidebar (0156), so ⇧⌘F while it
is away shows it again, with the cursor in the field.

**Kept for you, in this browser** (`kuraa:navigation-hidden`), for every workspace, as a way of
writing rather than a workspace's choice.

### Not yet

- An item in the desktop app's View menu (*Hide Sidebar ⌘\\*).
  *Done in [0424](0424-the-sidebar-a-component-its-point-the-shells.md).*
- Putting it away by dragging its edge, or a width of its own.
  *Done in [0186](0186-settings-in-the-strip-and-the-sidebars-width.md) and [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md).*
