---
status: done
area: interface
---
# 0345 · Sheets drawn down, a pinch of a view's own, and what hovering showed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0879](0879-settings-on-a-phone-a-list-then-a-section.md).
<!-- /made -->

More of [0221](0221-a-host-on-phones.md)'s step 6, after [0343](0343-small-screens-and-touch.md): for every small
screen and every touch screen, as the owner asked (2026-12-04: *"keep going with improvements"*).

**Status: built.**

## A sheet drawn down closes

Below 900px a side panel, the history or the inspector is a sheet over the page's lower part (0294), closed by its ×.
Now also as a phone's sheets are: by a finger drawn down from its head, where a handle is drawn (`sheetSwipe.ts`). The
sheet follows the finger; let go, it closes if drawn down more than a third of its height or flicked down, and
otherwise goes back. A finger that moves across first is left alone. Touch events, as the drawer's (0342).

## A dialog above the keyboard

A dialog is drawn over the page, not in it (the browser's top layer), so the page's fitting to what the on-screen
keyboard leaves seen (0314) did not reach it: one with a field (a name to give, the list a new tab is chosen from,
0343) was centred on the whole screen, its lower half behind the keyboard. Now it is centred in what the keyboard
leaves seen, and no taller than that.

## Menus within the screen, Settings the whole of it

Seen at a phone's width (WebKit at 393px): the document's menu ran past the screen's foot (no taller than the window,
wherever it began), and a menu opened on a long press had no height of its own to keep to, its items a finger's tall
(0309). Each is now no taller than the room it has where it opens (Reka UI's, `--reka-dropdown-menu-content-available-height`),
and scrolls within. Settings, on a phone (below 640px), is the whole screen, as a phone's settings are, within what the
notch and the home bar leave; its row of tabs fades at its right, where more are, scrolled to (the row of tabs gone
since [0879](0879-settings-on-a-phone-a-list-then-a-section.md): the list of sections is a screen of its own).

## A pinch of a view's own

0342 kept the page's own pinch zoom, because the PDF and image views had none of their own on a touch screen. Now they
have (`@use-gesture/vanilla`'s pinch, from touch events on every touch screen, not iOS's own gesture events):

- **An image** is zoomed about the point between the fingers as they move, as ⌘ with the wheel zooms it.
- **A PDF**'s pages are scaled about that point as the fingers move (their pictures as they are), then drawn again at
  that zoom once they are lifted, as − and + draw them.

And the page itself is no longer zoomed by a pinch (`touch-action: pan-x pan-y` on a touch screen): it is an app's, at
its size, as a double tap already left it (0342). Its text's size is the theme's and the document's (0274).

## What hovering showed

A touch screen points at nothing, so what is shown only on hovering is never seen there. Shown on a touch screen now:
a bookmark's ×, a saved search's actions, a document's ↗ in a folder's text (0148); and the seam's actions between two
of its documents about the document being edited, not between every two always, which
would crowd the text. (A tab's ×, a pane's ×, and a setting's device override were shown already.)

## Tested

`touch.spec.ts` (the `phone` project): Export's sheet drawn down a little going back, and past a third closing; the
list for a new tab above a keyboard covering 360px. A pinch zooming an image about twice as large, and a PDF drawn
again larger, no longer to the width; the page's own pinch off. The menus and Settings: seen in screenshots at a phone's
width.
