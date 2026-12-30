---
status: done
area: interface
---
# 0351 · Notes in passing, on reka-ui's toast

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1113](1113-notifications-kept-by-the-core-said-by-a-component.md) and [1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md).
<!-- /made -->

> Follows [0350](0350-the-reviews-library-rows-weighed.md): a row of the second review of the core (3 December 2026)
> that its order did not place. As [0160](0160-dialogs-menus-and-find-from-libraries.md) put dialogs and menus on
> reka-ui, the note in the editor's corner (NoticeToast, since the status bar's words moved there) goes onto reka-ui's
> toast, which the client already carries.

**Status: built.** The owner chose it from the review's remaining rows (*"Toasts on reka-ui"*).

## What changes

NoticeToast was a `div` with a role and a timer of its own. It is now reka-ui's `ToastProvider`, `ToastRoot`,
`ToastDescription`, `ToastClose`, `ToastAction` and `ToastViewport`, and with them it gains what the hand-made one did
not have:

- **Said to a screen reader as a notification**, politely for information and at once for a warning (reka-ui's own
  live region, with the provider's label: "Notification"), in place of the role on the box.
- **Its time paused** while the pointer is over it, focus is in it, or the window is away; it starts again on leaving.
  A note no longer fades while being read or while its button is being reached for.
- **Reached from the keyboard with F6** (reka-ui's F8 at first; F8 is Next conflict's, 0156, and the corner took it
  while a conflict's note was shown: changed on v0.23.1's candidate), which moves focus to the corner (the viewport, a region labelled
  "Notifications"); Escape there dismisses the note. Only there: reka-ui hears Escape anywhere in the window, and would
  dismiss a warning with the Escape that closes a menu or leaves composition mode, so NoticeToast lets it through only
  from the corner.
- **Swiped away to the right** on a touch screen (or dragged with a mouse), following the finger and going back if let
  go short.
- The note's buttons are toast actions, each named for a screen reader by its own label.

What stays: the same notes from `useNotices` and `useDocumentNotices`, unchanged; information fades after 6 seconds,
warnings and notes with something to do stay until dismissed; a fade or a swipe is told as a dismissal is, so a note
this one was said over can be shown again; the same note said twice is shown twice (0136), each note a toast of its
own, starting its time afresh; `data-testid="notice"` and the classes the styles and tests use.

Tried: the specs that show a note (app, feature-hooks, hub, versions) pass in Chromium and WebKit; by hand, the note in
its corner and at a phone's width, a short note as narrow as its words, information fading, F8 (now F6) and Escape.

The corner's place (and, at a phone's width, the strip above the bottom bar and the keyboard) moves from the box to
the viewport, a list; clicks pass through the list beside a note.

## Weighed

- **The text can't be selected** while the note can be swiped: reka-ui turns selection off on a swipeable toast, so a
  drag is a swipe. A note's words were rarely copied; the swipe is what a phone needs. If copying a warning's words is
  wanted, the provider's `disable-swipe` gives it back, for every device (no phone special cases).
- **No stacking**: one note is shown at a time, as before (`useNotices` holds one, the newest), so reka-ui's stacking and
  its toast manager (`createToastManager`) are not used.
