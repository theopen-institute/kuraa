---
status: done
area: interface
---
# 0342 · A long press is one thing's, and the drawer swiped

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0347](0347-held-then-moved-a-drag.md), [0992](0992-back-in-settings-by-a-swipe.md), [0994](0994-the-drawers-button-at-the-pages-top.md) and [1024](1024-the-drawer-swiped-out-from-anywhere-on-the-page.md).
<!-- /made -->

The rest of [0221](0221-a-host-on-phones.md)'s step 6 (the page for touch), after [0309](0309-a-long-press-for-a-right-click.md)
to [0318](0318-a-fingers-targets.md): what made a phone fiddly to use.

**Status: built.** The owner (2026-12-04), using Kuraa on their iPhone: *"The ergonomics are not great right now, and
there's a lot of futzy interference with things like long presses triggering both kuraa functions and webkit
functions in competition with each other."* Changed by [0347](0347-held-then-moved-a-drag.md): a press whose menu
opened, then moved, drags what it pressed, by a drag of the page's own.

## A long press is one thing's

0309 made a long press a right-click: held 450 ms, what was pressed is sent a `contextmenu`, and a menu opens. WebKit
has long presses of its own, begun at about the same time: a word selected (with its handles and the Copy, Look Up
bar), a link's callout or Safari's preview of where it goes, an image's Save, a row lifted for a drag (the tree's
rows, tabs, a corkboard's cards are draggable, by pragmatic-drag-and-drop over the browser's own drag and drop). 0309
kept them off five kinds of thing with `-webkit-touch-callout` and `user-select`; anything else pressed got both. Now:

- **A press that opens a menu is the menu's alone** (`longPress.ts`). WebKit's own long press beginning on it
  (`selectstart`, `dragstart`) is turned away, whichever comes first: WebKit's beginning before 450 ms asks for the
  menu then. Where nothing takes the `contextmenu` (a corkboard's card has no menu), WebKit's goes on: the card is
  lifted and dragged as before. Heard on the window, as the page's first listener (installed before the app is drawn)
  and stopped there: the drag library listens on the window too, and began a drag of its own on a lift (the drawer put
  away, for a drop on the page), menu or no menu.
- **The app's controls are not text** on a touch screen (`hover: none`): navigation, the tabs, the panes' heads,
  buttons, labels, menus, rows, toolbars select none of their words and show no callout. What is read (a document, a
  panel's text) keeps WebKit's long press, and what is typed in keeps it wherever it is (WebKit hands
  `-webkit-user-select` down to what is inside, so fields have it set again).
  Later (the owner, 2026-12-11, of a set's "59 of 221 documents" selected with its rows: *"You shouldn't be able to
  select this sort of settings text"*): the views made of controls select none of their words either: a set, a
  corkboard and an outline, a graph, Khaani's pages, the shapes, a saved search, the head of a folder as one text, and
  the Settings window (a key there, in `code`, and pairing words still selected, to be copied). Each says so in its own
  styles; the Settings window in the client's.
- **No preview of a link** in the iOS app (`allowsLinkPreview = false`): a long press on a link is the page's (its
  menu, or a word selected in the text), not Safari's preview of the page it goes to.
- **No double-tap zoom** (`touch-action: manipulation`): a double tap is the page's (a word selected in the text). A
  pinch still zooms: the PDF and image views have no pinch of their own on a touch screen yet, and a pinch is how a
  page too small to read is read.

## The drawer swiped

At a phone's width navigation is a drawer (0294), opened by the round button at the lower left. Now also, as apps do,
by a finger drawn in from the window's left edge (within 24 px), and closed by one drawn back to the left over it or
over the page dimmed behind it (`drawerSwipe.ts`). The drawer follows the finger; let go, it opens if drawn more than
half out or flicked out (faster than 0.4 px a ms, measured over a frame at least), and otherwise goes back. A finger
that moves up or down first is a scroll, and left to the page. Touch events, not pointer events: once a swipe is told
apart from a scroll, the page is kept from scrolling under it, which a pointer's events cannot do (they are cancelled
as the page begins to scroll).

Mended (2026-12-21, from a review of where swipes work on a phone): a swipe given up leaves the drawer as it was
before it. A second finger put down partway used to leave it stopped where it was drawn, and drawn there still once
closed, until the next swipe; and a touch the system took (its own gesture from the edge, a call) was settled as a
finger let go there, so the drawer could open on its own. Nor is the drawer drawn out from a component's window at the
page's foot (a sheet, [0679](0679-a-phones-frictions.md)), which is over it, as since 0992 from a dialog.
Once a finger's move is the drawer's swipe, its moves and its lift go no further than the drawer: an EPUB's book
([0460](0460-epubs-a-format-shown-as-it-is.md)) follows a finger's moves of its own, and would turn back a page under
the drawer being drawn. Over a book the drawer is drawn out from the window's first 12 px only: the chapter's frame
begins there, and a touch in a frame is the frame's document's, which the page does not hear.

## The formatting bar in a folder's text

0315's bar was not shown in a document embedded in another view ([0148](0148-a-folder-as-one-text.md): a folder's
documents as one text): its foot is somewhere in what the view scrolls, not above the keyboard. Now the bar of the
document edited there is drawn at the foot of the pane it is in (moved there with `<Teleport>`, `Editor.vue`), which
on a phone is the window's foot above the keyboard; its buttons act on that document.

## Not done

- A pinch in the PDF and image views of their own (then the app's page could be kept at its size). *Done in [0345](0345-sheets-pinches-and-what-hover-showed.md).*
- Long-held rows dragged on a touch screen where they have a menu: the menu wins; Move to… (0312) moves files. *Done in [0347](0347-held-then-moved-a-drag.md).*

## Tested

`touch.spec.ts` (the `phone` project): a long press's menu turns away WebKit's selection and lift, after it and before
it, and no drag of the app's is begun; elsewhere WebKit's is left alone; the app's controls select nothing. The drawer
swiped out from the edge and back, a scroll from the edge and a short draw opening nothing. The bar in a folder's text
at the pane's foot, acting on the document edited. Callouts and link previews are iOS's own: tried on the iPhone.
