---
status: done
area: interface
---
# 0314 · The keyboard and the notch

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0717](0717-the-phones-bar-keyboard-and-page.md).
<!-- /made -->

The next part of [0221](0221-a-host-on-phones.md)'s step 6, after [0312](0312-move-to.md): the page on a phone's screen
around what covers it. The on-screen keyboard, the notch or Dynamic Island, the rounded corners, and the home
indicator. [0294](0294-the-page-at-a-phones-width.md) left both open: the page did not ask to be drawn to the screen's
edges (`viewport-fit=cover`), and nothing minded the keyboard (`visualViewport`).

**Status: built.** The owner (2026-12-03) asked for it after 0312.

## The keyboard

On a phone the keyboard covers the page's lower part without making the page smaller. iOS's browser and its web views
shrink only what is seen (the visual viewport), and scroll the page under it so the field typed in shows: the page's
top bar scrolls away, and whatever sits at the page's foot (a sheet, the drawer's button, a notice) is behind the
keyboard.

While the keyboard is up, the page is fitted to what is seen (`packages/client/src/keyboard.ts`, installed by
`mountApp`):

- **The page's root pinned to the visual viewport:** its top where the seen part starts, its foot on the keyboard's top
  (`html.keyboard`, `--keyboard` the height covered, `--viewport-top` where what is seen starts). What is at the page's
  foot is then above the keyboard, and the top bar stays.
- **Less than 80 pixels covered** is the browser's own bars moving, not a keyboard, and changes nothing.
- **The caret kept in view:** as the keyboard comes up, the caret (or a field typed in), if now under the keyboard, is
  scrolled to in the nearest part of the page that scrolls.
- **A notice** (fixed to the window) is raised by the keyboard's height.
- **Where the platform makes the page smaller itself**, nothing is covered and this does nothing: Android's Chrome, and
  the iOS app, whose view SwiftUI makes smaller above the keyboard (its keyboard area is not ignored).

## The notch

- **The page drawn to the screen's edges** (`viewport-fit=cover` in the page's viewport), **and kept clear of them by
  itself:** the app's top and sides padded by the safe area's insets (`env(safe-area-inset-*)`). The foot is each
  part's own, as 0294 had it: a sheet, the drawer and its button pad themselves by the home indicator, and the text
  runs under it and scrolls clear. With the keyboard up the home indicator is behind it, and they do not.
- **The iOS app draws the page under the status bar and the home indicator** (`ignoresSafeArea(.container, edges:
  .all)`), so the page's own colour is behind them, in either scheme. The web view's scroll view adds no insets of its
  own (`contentInsetAdjustmentBehavior = .never`), which would let the whole page scroll under the status bar.
- **On a computer** the insets are 0, and nothing changes.

## Tested

In the `phone` project (`touch.spec.ts`): the visual viewport made to say a keyboard covers 320 pixels, with the caret
at the end of a long document under where the keyboard will be. The page's root is then as tall as what is seen, the
top bar still there, the drawer's button above the keyboard, and the caret scrolled into view. The keyboard gone, the
page is whole again. Playwright raises no real keyboard and has no notch: both are tried on the phone.
