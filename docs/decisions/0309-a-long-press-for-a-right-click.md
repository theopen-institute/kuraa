---
status: done
area: interface
---
# 0309 · A long press for a right-click

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1017](1017-the-iphones-own-menus.md) and [1023](1023-a-testers-reports-of-24-december.md).
<!-- /made -->

The first part of the rest of [0221](0221-a-host-on-phones.md)'s step 6, after
[0294](0294-the-page-at-a-phones-width.md): on a touch screen, a long press does what a right-click does. Every action
Kuraa keeps in a menu opened by a right-click (a file's and a folder's in the tree, a tab's, a set's row, the ＋
button's) was out of reach on a phone: iOS sends no `contextmenu` event for a long press, and selects text or shows a
link's preview instead.

**Status: built.** The owner (2026-12-03) asked to start on the touch work.

## A long press is a `contextmenu` event

One listener on the page (`packages/client/src/longPress.ts`, installed by `mountApp`):

- **A touch held still for 450 ms** (a pen's too) gives what was pressed a `contextmenu` event at the finger, as a
  right-click does. The menus need nothing of their own: each opens as it does for a right-click.
- **Not when** the finger moved more than 10 pixels first (a scroll, a drag), a second finger came down, or the page
  scrolled.
- **Not in what is edited:** a document's text, a field. A long press there is how iOS selects a word and moves the
  cursor, and it stays the system's. The table menu in a document (0013's, a right-click in a table) is not reached by
  touch yet: it waits for the formatting bar.
- **Android sends a `contextmenu` of its own** for a long press: then this sends none.

**Taken, the rest of the press is the menu's.** Every menu's handler prevents the event's default. When one has, the
finger lifted goes no further: it neither clicks what was pressed (the file is not opened) nor chooses the menu's item
under it. Reka UI's items are chosen as a pointer is let go over them, and the menu opens at the finger. When no
handler took it, nothing more is done, and the system's own long press goes on.

**A drag after the menu.** On iOS a long press also starts a drag, where dragging is offered: a menu open when a drag
starts closes, as iOS's own lists give the menu way to the drag.

## Fit for a finger

- **No callout, no selection** on what opens a menu on a long press, on a screen without hover: the tree's rows, its
  empty space, tabs, the ＋ button (`-webkit-touch-callout: none`, `user-select: none`). A set's row has the callout
  off alone, as its fields must stay editable.
- **A menu's items 44 pixels tall** on a coarse pointer, as Apple and Google ask, in 15px type.

## Tested

A `phone` project in the browser tests: WebKit as an iPhone has it (Playwright's *iPhone 15*: its size, touch, no
hover, a coarse pointer), for the specs of the page on a touch screen (`touch.spec.ts`). CI: Browsers runs it as a job
of its own (*webkit (phone)*). The spec holds a press on a file (the pointer's events as WebKit sends them for a
touch; Playwright's touchscreen only taps), and sees the file's menu open, neither the file opened nor an item chosen,
and the items 44 pixels tall. A press that moved opens no menu. A tap still opens the file. A press in the document's
text sends no `contextmenu`.

**On the owner's iPhone** (2026-12-03, the app built from this): a long press opens the menus.

## Not here

The rest of step 6, a merge each: **Move to…** beside each drag; the on-screen keyboard and the safe areas
(`viewport-fit=cover`, `visualViewport`); a formatting bar above the keyboard (and with it the table menu); targets of
44 pixels throughout; a swipe to open the drawer.
