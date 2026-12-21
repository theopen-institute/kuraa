---
status: done
area: apps
---
# 0349 · What a sweep at a phone's width found

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0988](0988-the-drawers-button-at-the-pages-top.md).
<!-- /made -->

More of [0221](0221-a-host-on-phones.md)'s step 6, after [0348](0348-two-cards-a-row-on-a-narrow-pane.md): for every
small screen and every touch screen, as the owner asked (2026-12-04: *"keep going with improvements"*). Each item of a
document's ⋯ menu, and the drawer's own menus and search, were opened in the test browser at an iPhone's size, and
looked at. Four things were wrong.

**Status: built.**

## Composition mode could not be left

Composition mode puts the page alone on the screen (0120), and is left by Escape or by leaving full screen. An
iPhone's keyboard has no Escape, and Safari on an iPhone has no full screen, so the page stayed alone until the app was
reloaded. The ⋯ that could also turn it off is shown only when hovered.

Now, on a touch screen, the page alone has **Done** at its upper right, where the ⋯ was, and Done shows everything
again. Elsewhere Escape and the hovered ⋯ are as before.

## The sidebar's button lay over a sheet

At a phone's width the sidebar's round button sits at the lower left (0294), and a sheet (the history, the inspector,
a side panel) covers the page's lower half (0294, 0345). The button lay over the sheet's fields: the inspector's Label,
for one. Now it is not shown while a sheet is open. The drawer is still drawn out from the left edge (0342), and the
button is back as the sheet goes.

## Keys a touch screen has none for

The document's menu named each item's keys (⌥⌘O, ⌥⌘P), which a touch screen mostly has no keyboard for and which
crowded the names. On a touch screen (`hover: none`) they are not shown.

## The Markdown and shortcuts help ran past the screen

At a phone's width its rows' markdown and keys did not wrap, and a row (Link's `[text](url)` and ⌘K) ran past the
sheet's right edge. Below 760px they wrap as the rows' names do.
