---
status: done
area: interface
changes: [0514]
---
# 0564 · The window's row only with tabs

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0565](0565-the-workspace-at-the-top.md).
<!-- /made -->

Revises [0514](0514-the-windows-row.md); adds to [0396](0396-a-formatting-bar-over-the-text.md) and
[0525](0525-a-quiet-formatting-bar.md).

> Asked by the owner (2026-12-09), of the space above the formatting bar: *"There's an enormous amount of open space in
> the header bar above the document."* Offered the formatting bar in the row, they chose instead: *"I'd rather just get
> rid of that document-side header when no tabs are present. The < > nav can go down into the document, like it was
> before, and other users on the page can go into the bottom right. When multiple tabs are open, then both the nav and
> the ... menu can go up there, but otherwise don't show it."* Then, of whose window it is: *"Put it in the bottom of the
> sidebar (only when it's needed)."*

**Status: built.** Revised by [0565](0565-the-workspace-at-the-top.md): no row over the sidebar on a Mac either, the sidebar's button at its foot, whose window it is at the page's top right.

## Where it stood

Since 0514 a row 44px tall ran along the window's top. With one pane and one tab, its part over the page held Back and
Forward at its left and, at its right, who else had the document open and whose window it was. The pane's own top band,
below it, held the formatting bar and the ⋯. So the document started about 90px down, under two bands, the upper one
mostly empty.

## What is decided

### The row's part over the page only while there are tabs

The row's part over the page is drawn only while the only pane has several tabs. It then holds Back and Forward, the
tabs and, at its right, the document's **⋯** (0514's "left for later"). The pane's top band below it holds the
formatting bar alone.

With one tab there is no part over the page: the pane runs to the window's top. Its top band holds Back and Forward at
its left, the formatting bar in its middle and ⋯ at its right, on one line 44px tall (`--row-h`), the line of the
window's buttons. Back and Forward are always drawn there, greyed where there is nowhere to go (0514's reason: nothing
beside them jumps). With several panes, each keeps its own tabs, Back and Forward as before; the row has no part over
them either.

Opening a second tab brings the row in and moves the page down 44px; closing it takes the row away again. That is the
price of not drawing an empty row, and it happens only as the tabs come and go.

### On a Mac: the row short

Where the window's buttons are over the page (the desktop app on a Mac, not full screen), the row is drawn **short**
while there are no tabs (`WindowRow.vue`'s `short`): its part over the sidebar alone, laid over the sidebar's top. The
sidebar's content moves down by the row's height under it; it holds the window's buttons, **Update ready** while an
update waits, and the button that puts the sidebar away. Beside it, the page runs to the window's top.

With the sidebar put away, the short row is over the page's top left corner: the window's buttons, the sign, the
button that brings the sidebar back. The pane under it moves what is at its top clear of it (`--row-over`, measured):
Back and Forward after it, the formatting bar's start, a set's crumbs; a folder's view, a page or a file is drawn below
it.

The window is still dragged by what at its top is not a control: the short row, and, in a pane along the window's
top, its formatting bar's gaps and its tab strip's (`data-tauri-drag-region="deep"`). Where the page shows something
with no bar at its top (a PDF, Source), it is dragged by the sidebar's top, or, with the sidebar put away, by the short
row.

### Elsewhere: the sidebar's own button, at its header's right

In a browser, on Windows and Linux, and on a Mac in full screen, there are no window's buttons, so with one tab there is
no row at all. The sidebar runs to the window's top and draws its own button that puts it away, at the right of its
header after ＋. That is where the row's button was on a Mac, and the owner wanted it at the top (0514). Put away, the
button that brings it back is the core's, over the page's top left corner, before Back and Forward, as on a Mac. With
tabs, the row is beside the sidebar as in 0514, with that button only while the sidebar is put away. The sidebar's
header is 8px from the top, so that its row is on the band's line.

### Who else is here: at the window's lower right

Who else has the open document open, by their monograms in their colours, overlapping a little, are at the lower right
of the page (`.window-corner`), whichever way the row is drawn. Where the row has no part over the sidebar (in a
browser, on Windows and Linux), **Update ready** is there too, before them.

### Whose window it is: at the sidebar's foot

Where several people are signed in on this computer, each in a window of their own (0479), the sidebar's foot shows
whose window this is: their monogram in their colour and their name, pressed, Settings › You. Nothing is drawn there
when only one person is signed in. The sidebar's foot no longer holds the button that puts it away. The core tells
navigation through its frame: `NavigationRegion.person()` and `showPerson()`, `shell.surfaces` 2.2, both optional. A
navigation surface that does not draw them shows nobody's window, as at a phone's width, where the band of their colour
(0479) stays.

## Not changed

- At a phone's width (0294) the row is as before: on a Mac's narrow window, whole, for its buttons; elsewhere, none,
  navigation a drawer with its own button.
- The page alone (0120) has no row.
- The formatting bar is the editor's, in the pane's band (0396); only its band's height and line are set to the row's.

## Tested

`navigation.spec.ts`: in a browser with one tab, no row; the sidebar's own button at its header's right, on Back's line;
put away, the core's button at the page's top left, Back and Forward after it on its line. `panes.spec.ts`: Back and
Forward in the pane with one tab, Forward greyed, ⋯ in the pane; with a second tab, the row with the tabs, Back, Forward
and ⋯, which opens the document's menu, none in the pane. `peeks.spec.ts`: Back the pane's. `sets.spec.ts`: a set's
crumbs clear of the button that shows the sidebar, and of Back and Forward. The Mac's short row was looked at in the
browser with the frame forced; the desktop app itself was not run.
