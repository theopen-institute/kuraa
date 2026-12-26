---
status: done
area: apps
changes: [0342]
---
# 1024 · The drawer swiped out from anywhere on the page

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1037](1037-the-sidebar-beneath-the-page-on-a-phone.md).
<!-- /made -->

**Status: decided by the owner (2026-12-25), built.** On a phone the drawer was drawn out only by a finger landing within
24 px of the left edge (0342), hard to hit by a thumb. A tester asked twice for the sidebar as other apps have it, opening
behind the page; what those apps also have is that the page can be swiped from anywhere, which is the part taken now.

## Decided

1. **A finger drawn to the right anywhere on the page draws the drawer out**, as from the edge: it follows the finger, and
   opens if drawn more than half out or flicked.
2. **Away from the edge, only a plain swipe**: twice as far across as up or down, and begun within 0.3 s of landing. A
   finger held first is a selection's, a menu's or a drag's (0347).
3. **Not where a finger moved sideways is something else's**: a field or a slider; text being typed in, where it moves
   the cursor (told by the keyboard being up, as a document's text has the focus from when it is opened); a page with something selected; what scrolls sideways (a wide table, long lines of code, the tabs), wherever it
   is scrolled to; and what says by its `touch-action` that it takes sideways moves itself (a graph, a drawing). A
   component that does so says it that way, and need know nothing of the drawer.
4. **The left edge as before**: from there it opens over all but the last of these. Closing it is as it was.

Not over a book, whose chapter's frame keeps its touches (0342), nor in a dialog or a component's sheet (0992, 0679).

## Not decided

- The sidebar opening behind the page, the page slid aside: left until the lag a tester has on an older iPhone is
  understood, as it moves the whole page. *Done in [1037](1037-the-sidebar-beneath-the-page-on-a-phone.md).*
