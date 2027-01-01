---
status: done
area: apps
changes: [0309, 0347, 0369]
---
# 1017 · The iPhone's own menus: a long press's, and ⋯

**Status: decided by the owner (2026-12-23), who took [1015](1015-the-iphones-reports-of-23-december.md)'s recommendation.
Built; the menus tried in the Simulator, the whole app not yet on an iPhone.**

## Where it stood

*"Should we consider using native iOS menus instead of our custom dropdowns?"* Apple's guidelines: a menu for what can
be done with a thing, opened by a long press or a ⋯ button; a disclosure triangle for showing and hiding what is under a
heading. Kuraa had both, in the right places, but drew the menus itself. The desktop app hands its right-click menus to
the system (0369, step 4), and the phone had no such service.

## What is decided

1. **The app gives the page iOS's menus** (`platform.popupMenus`), so every menu the page opens at a point is the
   system's: a long press's, and those opened under a button. A menu iOS cannot draw stays the page's: one with a button on its
   rows, or an icon turning. UIKit opens a menu for a press on a control, not for being asked, so a control with nothing
   drawn is put at the point and its action done for it, which iOS has since 17.4. On an earlier one the page draws its
   own, as before.
2. **⋯ is the system's too, whole**: its groups, *Show* over its panels, and the foot (the word count, whether it is
   saved) as lines to read. The service says whether it draws such lines (1.4), and what takes something away is red. The
   desktop app's does not yet, so ⋯ is the page's there.
   One list of items is the menu's, whoever draws it; only the drawing is a platform's.
3. **A long press still drags.** iOS gives its menu the finger that is down, and the page's touch is cancelled, so a row
   could no longer be held, seen to open its menu, and then moved (0347). Where what is pressed can be dragged, the menu
   waits until it is no drag: let go, or held still 0.35 s more. Moved in that time, it is dragged. The tap felt at the long press says when.
   Elsewhere the menu opens at once.
4. **Disclosure triangles stay.** They are what the guidelines ask for there.

5. **On at first on an iPhone, off on a computer.** 0369 left System pop-up menus off by default, for the desktop. Its
   manifest says no default, and such a component is on at first where the system draws every menu whole (1.4); a
   desktop's gives 1.3, so nothing changes there. A device's switch is kept even where it says what the manifest would,
   so that off stays off.

Switched off as any component is: Settings › Components › System pop-up menus.

## Later

- Tried on the iPhone: a long press in the file tree let go, held and moved; ⋯ with the keyboard up; a menu near each
  edge. *Done: the owner's iPhone has had it since, and none of their reports since is about it ([1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)).*
- The desktop app's ⋯ as the system's, once its menus draw headings and notes (macOS has them since 14).
