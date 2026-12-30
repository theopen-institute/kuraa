---
status: done
area: apps
changes: [0168, 0190]
---
# 0294 · The page at a phone's width

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0994](0994-the-drawers-button-at-the-pages-top.md) and [1037](1037-the-sidebar-beneath-the-page-on-a-phone.md).
<!-- /made -->

A first pass at step 6 of [0221](0221-a-host-on-phones.md) (*a page for touch and small screens*), its layout
part. Revises [0168](0168-the-sidebar-put-away.md) and [0190](0190-the-sidebar-without-its-strip.md) (the
sidebar put away) at a phone's width, and the narrow window's rule that hid the panes beside the page.

**Status: built, a first pass.** The owner: *"Give a first pass to the app for responsive, mobile-friendly
design. The sidebar, at minimum, will need to toggle."*

## What was wrong

Below 900px the sidebar kept a column of 236px, leaving a phone about 150px for the page, and every pane to the
right of the page (History, side panels, the inspector) was hidden: opened from the ⋯ menu, it was not
shown at all. Controls that show on hover (a tab's ×, a pane's ×) could not be reached without a pointer, and
iOS zoomed the page into any text field under 16px.

## What is decided

**At a phone's width (700px and less), the sidebar is a drawer over the page**, from the left, at most 320px
(86% of the window). The page keeps the window's whole width.

- **Closed at first**, each time the page opens or the window becomes that narrow; whether it is open is not
  kept. The choice to put the sidebar away on a computer (0168, `kuraa:navigation-hidden`) is left as it was:
  the drawer neither reads nor writes it.
- **Opened** by the same button that brings the sidebar back on a computer, at the lower left (0190), but 44px,
  round and clear rather than faint, as it is the only way in on a touch screen. ⌘\\, a view's keys and ⇧⌘F
  open it too, as they show the sidebar on a computer.
- **Closed** once something is opened from it: a file (even the one already shown), a folder's view, a new
  document (＋). A folder opened or closed in the tree is not that, so it stays open. Also closed by pressing
  the page beside it (dimmed while it is open), by Escape where nothing else takes it (a menu opened from
  it closes alone), by its own button at its foot, and by ⌘\\.
- **Closing it does not focus the page**, as putting the sidebar away does on a computer: on a phone that would
  bring up the keyboard.
- **No edge to drag** (0186): its width is the drawer's.

**History, side panels and the inspector are sheets below 900px, not hidden.** Each is drawn over the lower
55% of the page's column (the sidebar's foot stays in view beside it on a tablet; on a phone, the whole width),
the page's top and its ⋯ above it, so the menu that opened it closes it. Several open: the last on top. The
drawer's button stays above them.

**On a touch screen**, what shows on hover is shown (`hover: none`: a tab's ×, a pane's ×), and text fields
are at 16px (`pointer: coarse`), so iOS does not zoom into them.

**Notices** span the window's width above the drawer's button at a phone's width.

## What is not decided here

The rest of 0221's step 6: a long press for a right-click, targets of 44px throughout, **Move to…** beside each
drag, a formatting bar above the keyboard, the on-screen keyboard (`visualViewport`) and safe areas minded
(the page does not yet ask for `viewport-fit=cover`, so a browser keeps it clear of the notch), and a browser
project in WebKit at a phone's size. Whether the drawer should be opened by a swipe from the left edge. Whether
sheets should be dragged taller or shorter.
*Done in [0309](0309-a-long-press-for-a-right-click.md), [0312](0312-move-to.md),
[0314](0314-the-keyboard-and-the-notch.md), [0315](0315-a-formatting-bar-on-touch-screens.md),
[0318](0318-a-fingers-targets.md) and [0345](0345-sheets-pinches-and-what-hover-showed.md).*
