---
status: done
area: interface
changes: [0122, 0152]
---
# 0160 · Dialogs, menus and find, from the platform and libraries

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1078](1078-app-testing-round-16.md).
<!-- /made -->

> Revises [0122](0122-every-browser-engine.md) (a dialog clears the selection behind it and gives
> focus back with its caret: kept), [0152](0152-settings-say-less.md) (the (?) beside a setting) and
> [0136](0136-what-a-review-of-the-whole-application-found.md) (find with case set aside).

**Status: built.** The owner wants code we wrote by hand replaced by established libraries where they
do the job better. Three pieces were ours: a focus trap and dialog stack (`focus.ts`), menus with
their own arrow keys and placing (`ContextMenu.vue`, `DocumentMenu.vue`, `HelpTip.vue`), and find and
replace (`find.ts`). None made the page behind a dialog inert, so a screen reader could leave an
open dialog and read or act on the page behind it.

## Modal dialogs are native `<dialog>`s

Every modal dialog, the Vue ones (`useDialog`) and the plain-DOM questions (`ask.ts`, also used by
node views and commands), is a `<dialog>` opened with `showModal()`. The browser puts it in the top
layer, makes everything else inert (pointer, keyboard and screen reader alike), and sends Escape to
the one on top. No dependency.

- **One shape.** The `<dialog class="modal-backdrop">` is as wide and high as the window and holds
  the dialog's box (`.modal`, as before) in its middle; `::backdrop` dims the page. A press on the
  `<dialog>` itself is a press outside its box (`@mousedown.self`, as on the old backdrop). The
  `<dialog>` carries the label (`aria-labelledby`), and `role="alertdialog"` for a yes/no question.
  The feature's dialog panel (0092) is the same.
- **What stays ours** (`openModal` in `focus.ts`). Tab goes round inside it: the browser would go on
  to its own address bar, and the tests ask that it stays. Focus goes in to `autofocus` (what
  `v-focus` sets in a dialog not yet shown), else the first field, and back afterwards with its
  caret (`focusBack`: Firefox put the caret at the top of the document). The selection behind is
  cleared (WebKit typed into it). Escape is taken on the dialog's keydown, not left to the browser:
  Vue closes the dialog. A close the browser makes all the same (Chromium closes without asking on a
  second Escape with nothing done between) shows it again and is taken as Escape.
- **What went.** The stack of trapped elements and its window-wide key listener. `dialogOpen()`
  (keys for the page wait) counts the open dialogs and the document's menu (`holdKeys`).

Something drawn over the page outside a dialog (the notice in the corner) is now under an open
dialog, and inert, where before it was above the backdrop.

## Menus and the (?) are Reka UI

`reka-ui` (formerly Radix Vue, 2.11.0) gives the menus: focus moved among the items by the arrow
keys, Home and End, and now by typing an item's first letters; a press outside, Escape and focus
leaving close it; placed with Floating UI, kept within the window, flipped above when there is no
room below.

- **The menu at a point** (`ContextMenu.vue`, right-clicks, ＋, the fallback menu) is Reka's
  `DropdownMenu`, opened at the point as a virtual element (`reference`), not modal (as before, a
  press outside goes on to what it was on). Reka's own `ContextMenu` is not used: it opens only from
  the right-click on its trigger, and ours also opens from the keyboard (Shift+F10, F2 rows) and
  under buttons. Its first item takes focus; choosing, Escape or Tab gives focus back to what had it
  before what was chosen runs; scrolling closes it, as before.
- **The document's ⋯ menu** (`DocumentMenu.vue`) is the same, under the ⋯ button (`align="end"`); the
  button opens it and closes it. Its full-window `.popover-backdrop` went, and with it, a press
  outside now reaches what it was on. Tab closes it and gives focus back, where it went round its
  items.
- **The (?) beside a setting** (`HelpTip.vue`) is Reka's `Tooltip`: shown on pointing or focus,
  placed beside the (?). What stays ours: a click keeps it shown (a tooltip has no such state), and
  scrolling, Escape (taken before the dialog hears it) or a press elsewhere close it. Its text is
  the button's description while shown, where it was always.

Reka's contents are drawn where they stand, not moved to the end of the page: in a dialog, they
are in the top layer with it and not inert. Reka was chosen over Floating UI alone because the
keyboard, dismissing and layering are most of what the menus did; Reka uses Floating UI to place
them. It renders items as our `<button>`s (`as="button"`), so the look and CSS are kept.

## Find and replace is prosemirror-search

`find.ts` keeps prosemirror-search's plugin (the query, the matches marked, now
`ProseMirror-search-match` and `ProseMirror-active-search-match`) and uses its `findNext`,
`findPrev` and `SearchQuery`, with `filter` skipping code blocks.

- **Case set aside a character at a time.** The library's string search lowercases each block and
  counts places in the lowered text, so every match after İ (whose lower case is two characters)
  was one late: the bug 0136 fixed. The query is given to it as a regular expression of its own
  characters, and the `i` and `u` flags fold case by Unicode's simple case folding, in place: İ still
  matches İ alone, and `σ` now also finds `ς`.
- **Replacing stays ours** (two short functions): the library reads `$1` and `$&` in the replacement
  as groups, and loses a `$` at its start. What is typed is inserted as typed.
- **The match is selected as you type.** The bar's count (*1 of 4*) and the darker match were the
  match after the cursor, kept by our plugin; the library's darker match is the selected one. So
  typing (or Match case) selects the match at or after where the cursor was as the bar opened, and
  closing the bar puts the cursor back there, as nothing moved it before. Once a match is gone to
  (Enter, ↑, ↓) or replaced, closing leaves the selection where it is, as before. Put back by its
  place as it was, not followed through edits made meanwhile: someone else's edit above it moves it
  by as much.
- The library marks the matches again on every change and selection change, as ours did on every
  change: no faster, but each block's text is cached between scans.

`foldCase` moved to `docActions.ts`, which still uses it to find a Search result in the document.

## Tests

`find.test.ts` tests the adapter: İ before a match, code blocks, the query as written, going round,
replacing with `$1`. `polish.spec.ts` asks that Settings is a modal `<dialog>` (`:modal`) and tests
the (?): shown by pointing, kept by a click, Escape closing it and not Settings. `find.spec.ts`
looks for the library's classes.

Not changed: the comment and code cards in the text (`@kuraa/annotations`) are not modal and keep
their own placing.
