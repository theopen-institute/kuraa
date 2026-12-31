---
status: done
area: interface
---
# 0343 · Small screens and touch: menus, tabs, a page that never scrolls sideways

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0352](0352-the-tabs-plus-a-new-document.md), [0406](0406-no-tabs-for-one-on-a-phone.md), [0443](0443-one-pane-where-one-is-seen.md), [0791](0791-the-texts-right-click-menu.md), [0987](0987-codes-on-a-phone-as-comments-are.md) and [1121](1121-nothing-moves-as-it-opens.md).
<!-- /made -->

More of [0221](0221-a-host-on-phones.md)'s step 6, after [0342](0342-a-long-press-is-one-things.md), from the owner's
trial of it on their iPhone (2026-12-04). For every small screen and every touch screen, not for iOS alone: *"let's
focus on improvements that will cover all small screens and touch interfaces"*. What is iOS's own (its menus, its
selection's bar) is for a component of its own later.

**Status: built.** The tabs' ＋ changed by [0352](0352-the-tabs-plus-a-new-document.md): a new document; held, a file chosen. Tabs no longer shown for one by [0406](0406-no-tabs-for-one-on-a-phone.md), as on a computer.

## A menu closed by a finger put down elsewhere

Reka UI closes a menu on a press outside it, but for a touch only on the click a tap ends with (as Radix does, for
iOS's sake). A long press makes no click: a long press on another row left the first menu open, the second not opened.
Now (`ContextMenu.vue`) a finger put down outside a menu closes it at once, and that touch does nothing more: a tap
there is not also a click on what it lands on (as a phone's menus are dismissed), while a long press there opens that
thing's own menu (0309). A mouse is as before.

## Tabs where one pane is seen at a time

Below 900px one pane is seen at a time (0178, 0294). A pane's tabs were shown only while it had more than one
(0192), and Open beside made a pane that could not be seen: the owner opened one and was left with no way back to the
first, nor any way to open a second tab (⌘-click has no touch). Now, where one pane is seen at a time:

- **Every pane's tabs are shown**, one tab or more, a finger's height on a touch screen (44px).
- **＋ at their right** opens the core's list of files (Files…, 0087), and what is chosen opens in a new tab: as a
  browser's new tab begins at its address bar. (Go to file is a component that may be off, and its panel takes no
  argument to say "in a new tab".)
- **A file's menu has Open in a new tab** (at every width: ⌘-click's, for a touch screen) and, here, no Open beside;
  a tab's menu no Open beside either.
- **With two panes** (opened where there was room), a button at the tabs' right shows the other one.

## A page that never scrolls sideways

What iOS does with a text that wraps (Notes, Pages, Mail): the text is as wide as the screen and scrolls up and down
only; what is wider than it, a table, scrolls sideways in a box of its own; an image is made to fit. Kuraa's page
scrolled both ways, and bounced both ways, wherever anything reached past the edge. Measured on a phone's width
(WebKit at 393px): a table of six columns 62px past it, and the selection's actions (Comment, Code), drawn at the
selection's end, 100px past. A comment's mark and a code's tag, drawn in the margin right of the text, were past it
too: a phone has no margin there. Now:

- **A table scrolls sideways on its own** (at every width), as a block of code already did.
- **In a narrow pane (480px or less) the text never scrolls sideways** (`overflow-x: hidden`; a source file's lines,
  which do not wrap, still do). Marks beside the text there have the right margin made room for (40px), and a mark is
  kept inside the pane wherever it is drawn (`Editor.vue`); so is what is drawn by the selection or the cursor.
- **What is done with a selection is in the formatting bar** (0315) on a touch screen, by name, before the
  formatting: not over the text, where the system's own bar for a selection (Copy, Look Up) is drawn too.

## A folder's text with a narrow page's margins

The documents of a folder shown as one text (0148) kept a wide page's margins (32px each side) at a phone's width,
where a document alone has 18px. Now they have a narrow page's, and the view's head and folders' names line up with
them.

## Not done

- A long press on a link in the text selects a word, as anywhere in the text (0342); a tap in a link already shows
  where it goes, with Open and Edit (0316). *Known limit.*
- iOS's own menus (UIMenu) and selection bar for Kuraa's actions: for an iOS component, later.
  *Partly built in [1017](1017-the-iphones-own-menus.md); left: iOS's selection bar.*

## Tested

`touch.spec.ts` (the `phone` project): a tap elsewhere closing a menu and opening nothing; a long press elsewhere
opening that row's menu; tabs shown with one, ＋ opening a file in a new tab, a file's menu with a new tab and nothing
beside, a tab's likewise, the other pane reached. A document with a wide table and a comment scrolling only up and
down, its mark inside the page, the table scrolling on its own, Comment in the formatting bar; a folder's text with
18px margins.
