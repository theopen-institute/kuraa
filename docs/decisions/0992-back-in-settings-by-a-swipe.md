---
status: done
area: apps
changes: [0342, 0879]
---
# 0992 · Back in Settings by a swipe

Changes [0879](0879-settings-on-a-phone-a-list-then-a-section.md)'s way back from a section to the list (its ‹ alone), and
[0342](0342-a-long-press-is-one-things.md)'s swipe from the left edge, which opened the drawer even behind Settings.

From the owner (2026-12-21): *"On mobile, swipe should go back on menus"*, asked of Settings' pages. A phone's own
settings go back by a finger drawn in from the left edge; Kuraa's went back only by the ‹ at a page's head, out of the
thumb's reach, while the same swipe opened the drawer behind the window, unseen.

## Decided

1. **In a dialog with a page to go back from** (a section of Settings, a person in Settings › Workspace, a theme in You,
   a component's page; any page with a ‹ link), a finger drawn in from the dialog's left edge goes back, as that ‹ does:
   the last one shown, the one a mouse's back button already presses ([0060](0060-one-settings-window.md)). The page
   follows the finger; let go more than 80px in, or flicked, it goes back, and otherwise slides back where it was. A
   finger that moves up or down first is a scroll, and left alone. Where no ‹ is shown (the list of sections) nothing
   happens. Built (`dialogSwipe.ts`, in `ModalDialog.vue`).
2. **The drawer's swipe not taken in a dialog**: a touch beginning in one is the dialog's. Built.

Mended (2026-12-21): a second finger put down partway gives the swipe up, the page sliding back where it was, not
left where it was drawn.

Wherever a touch screen is, not only at a phone's width: a tablet's Settings goes back the same way.

## Later

- Untried on an iPhone, beside iOS's own swipe back from the edge, which the app's web view does not take. *Done: the owner's iPhone has had it since, and none of their reports since is about it ([1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)).*
