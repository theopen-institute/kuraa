---
status: done
area: interface
changes: [0168, 0176]
---
# 0180 · The sidebar put away to its strip

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0190](0190-the-sidebar-without-its-strip.md). Changed by [0187](0187-the-workspaces-tile.md).
<!-- /made -->

**Status: superseded by [0190](0190-the-sidebar-without-its-strip.md)** (no strip: put away, the sidebar is gone, and the core's quiet button at the window's lower left brings it back; `FeatureLayout.narrow` stays in the contract). **Before that, built; the light above the strip revised by
[0187](0187-the-workspaces-tile.md) (the workspace's tile, a new document when clicked).** Put away, the sidebar is no longer gone: its strip of icons stays down the left
edge, the connection's light above it, faint until pointed at. It revises
[0168](0168-the-sidebar-put-away.md) (the column gone, a quiet button where it was, a button in the
header to put it away) and [0176](0176-the-sidebars-strip-of-views.md) (the strip going with it).

The owner: *"Instead of removing everything, keep the left gutter with icons. In the top, where the
workspace name is now, leave just the connection indicator. When it's not being hovered over, drop
the opacity of the side gutter significantly, to minimize distraction. Get rid of the dedicated
"open/close sidebar" button that shows up at the top."*

## What is decided

**Put away, the sidebar is its strip** (`@kuraa/sidebar`): the column 41px (the strip's 40 and its
edge), the strip's icons where they were, the one shown still marked. Above it, in the header's place
and as tall as the header was (so the icons do not move), the connection's light alone, centred, its
tooltip as before. The workspace's name, the panels' buttons and ＋ are not drawn. The view beside the
strip stays mounted, unseen, at no width, as before: its folders open, its scroll and what is typed
in Search are as they were when it comes back.

- **Faint until pointed at**: the whole narrow column at 30% opacity, clear (fading in, 0.2s; at
  once with reduced motion) while pointed at or with the focus in it.
- **An icon clicked shows the sidebar again, at its view**: any icon, the one shown too. With the
  sidebar shown, the icon of the view shown still puts it away (0176).
- With one view alone, which has no strip while shown (0176), the strip is drawn while it is away,
  as the way back.

**No buttons for it any more.** The header's button that put the sidebar away (seen when pointed at)
and the core's quiet button at the page's upper left that brought it back are gone with the sidebar.
It is put away and brought back by ⌘\\ (Ctrl+\\), by its icons, and brought back by a view's keys or
⇧⌘F, as before. It is kept for you in this browser (`kuraa:navigation-hidden`) as before.

**A layout says it has a narrow form; the core draws the column that wide.** The window's columns are
the core's (0168), so the layout tells the core how wide it is put away, and the core tells it when
it is: `FeatureLayout.narrow` (the width in px), `LayoutContext.navigationHidden()` (told by
`onChange`), and `LayoutContext.showNavigation()` for its icons. `FEATURE_API_VERSION` stays as it
is: the contract only grew. A layout without `narrow` is put away as 0168 has it: its column gone,
and the core's quiet button where it was, the only way back by the pointer; what the page moves over
for that button is moved only then.

## What is not decided here

Whether the light, faint with the rest, should stand out while the connection is lost (the banners
say so meanwhile). Whether pointing at the strip for a while should show the sidebar over the page.
