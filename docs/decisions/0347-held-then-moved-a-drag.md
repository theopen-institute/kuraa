---
status: done
area: interface
changes: [0342]
---
# 0347 · Held and then moved, a drag

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1017](1017-the-iphones-own-menus.md).
<!-- /made -->

More of [0221](0221-a-host-on-phones.md)'s step 6, after [0345](0345-sheets-pinches-and-what-hover-showed.md): for
every touch screen, as the owner asked (2026-12-04: *"keep going with improvements"*).

**Status: built.**

## The question

On a touch screen nothing that has a menu could be dragged. A long press opens the menu a right-click does (0309), and
since [0342](0342-a-long-press-is-one-things.md) a press that opens a menu turns WebKit's own long press away, its lift
for a drag included, because the two fought over the same press. So the file tree's rows, a set's rows and a pane's
tabs could be moved only by Move to… (0312) or Alt+↑/↓, which a phone has no keys for. A corkboard's cards, which have
no menu, kept WebKit's drag. *Done: this record builds it, held then moved drags (`longPress.ts`, `touchDrag.ts`).*

## Held, then moved: the menu goes and the row is dragged

iOS does this with a row held and then moved: the menu opens as the finger is held, and moving it closes the menu and
lifts the row. Now so here (`longPress.ts`). After a press has opened a menu, a finger that moves more than 10px drags
the draggable it pressed (`[draggable="true"]`, the row or tab), and the menu closes as a mouse's drag closes it. Moved
less, the menu stays, as before.

The drag is the page's own (`touchDrag.ts`): the browser's drag events, made from the finger's moves and sent in the
order the browser sends them. `dragstart` goes to what is dragged. As the finger reaches something new, `dragenter` goes
there and then `dragleave` where it was. `dragover` goes where it is at each move, and every 100 ms while it is held
still. Let go, `drop` goes where it is if that took the `dragover`, then `dragend` to what is dragged. So everything
that takes a mouse's drag (Pragmatic drag and drop's draggables, drop targets and edge scrolling, 0161) takes this one
with no code of its own. A row dropped in the tree lands above, below or in a folder, as a mouse's drop does; a set's
row and a pane's tab likewise. A cancelled touch drops nothing.

A copy of what is dragged follows the finger, lifted, and the original stays faint where it was until the drop.
Meanwhile the page does not scroll under the finger (its `touchmove`s taken while a press is a menu's) and the drawer's
swipe does not see it. The finger's pointer moves are kept from the drag library too: a pointer's move during a drag is
how it learns that a drag ended, so `longPress` hears them on the window first and stops them there.

## Why not WebKit's own drag

WebKit lifts a draggable element on a long press of its own, at about the menu's moment, before the finger moves. Let
it, and the press is both a menu and a lift again, which is what 0342 took apart. Lifting only on a move needs the
drag to begin later than WebKit begins it, which only the page can do. Events made by the page also behave the same in
WebKit, Chromium and the test browser, so the drag is tested as it runs (`touch.spec.ts`).

## Not done

- A drag from the drawer to a pane: at a phone's width the drawer covers the panes, and the page dimmed beside it
  takes no drop. A file is opened in a pane by a tap, or a new tab (0343). *Known limit.*
- A corkboard's cards keep WebKit's drag: they have no menu, so nothing turned it away. *Known limit.*
