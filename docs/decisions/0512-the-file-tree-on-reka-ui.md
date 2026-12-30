---
status: done
area: interface
changes: [0497]
---
# 0512 · The file tree on reka-ui's Tree

**Status: asked for by the owner (2026-12-08); built.** Replaces [0497](0497-libraries-review-2026-12-08.md)'s
refusal ("Weighed and not taken": the file tree on reka-ui's Tree). Keeps what [0087](0087-navigation-is-made-of-components.md),
[0093](0093-order-and-compile-over-folders.md), [0150](0150-files-chosen-together.md),
[0161](0161-drag-and-drop-by-a-library.md), [0309](0309-a-long-press-for-a-right-click.md) and
[0310](0310-a-file-named-in-its-row.md) say the tree does.

The owner, of 0497's refusal: *"I'm still in prototyping and would rather get it right than be beholden to past
decisions."*

## What reka-ui's tree does

- **The rows are one list.** `TreeRoot` is given the tree's rows (`rowsOf`: each folder's in its order, a folder by
  `path/`, as rows are chosen) and the folders open, and draws the rows of the open ones flat, each at its level
  (`TreeRow.vue`, one row, in place of `TreeFolder.vue`, which drew each folder's rows inside its own). Each row is a
  `TreeItem`: its role, `aria-level`, `aria-setsize` and `aria-posinset` (new), `aria-expanded` for a folder that
  opens (none for a whole one, 0149, which has no rows to open).
- **Its keys**: ↑ ↓ Home End move the focus (PageUp and PageDown too, new: to the first and the last row); → opens a
  folder or goes into an open one, ← closes it or goes up to the folder around.
- **Type-ahead (new)**: a letter or a digit typed on a row goes to the next row whose name begins with it, a few typed
  within a second to the row beginning with them all. A row's name is what it shows (a document's title, a folder
  with text by its text's title), not its tip or its marks.

## What stays the tree's own

reka-ui is asked, and answered; nothing it would do of its own is let through where the tree did something else.

- **Clicks and choosing.** A row's click is the tree's (it opens; ⇧⌘ or Shift chooses, 0150, 0192); reka-ui's
  `select` and `toggle`, which a click asks for, are cancelled, as are its `select` on Enter and Space. reka-ui
  chooses no row itself; it is told which are chosen (`model-value`, by key), so that each says so (`aria-selected`,
  the tree `aria-multiselectable`). Its own choosing has no ⌘ and no Shift-click, and ranges only by the keyboard.
- **The folds** are folds.ts's (0128, 0379: they follow you across devices): reka-ui is given the folders open
  (`expanded`, from `collapsed`); its toggles, from → and ←, are cancelled and done in the folds; with ⌘, Ctrl or
  Alt, none, as before.
- **Its own keys**: Enter and Space (open a file, open or close a folder, show a whole one), F2, Delete, Shift+F10 and
  the menu key, ⌥↑ ⌥↓ (move a row in its folder, 0093), Shift+↑ ↓ (a range, 0150), on the row before reka-ui hears
  them (`treeKey`, `onRowKey`, which take them from it).
- **Which row Tab lands on**: the one last focused, else the open file's, else the first (a row's `tabindex` is the
  tree's, over reka-ui's). reka-ui would land on the first row, and put the list itself in the Tab order too.
- **Whole folders, the open row** (`aria-current`), read and write marks, not-synced marks, conflicts, features'
  marks (asked once for all the rows drawn, 0136), naming in the row (its field's keys its own: reka-ui hears none of
  them), revealing the open file's folder, and the rows other components take drops on (`files.rows`, 0146).

**Its type-ahead hears only what is typed.** reka-ui's tree gives every key on it to its type-ahead: a Shift (an
uppercase letter's own), an arrow, F2, a ⌘-key made a search that found no row, and the letter typed next found
nothing for a second; ⌘C went to a row beginning with C. The list it is drawn in (`TreeList`, its root, `as-child`)
passes on to it only a character typed alone (no ⌘, Ctrl or Alt; not Space, which opens), and other keys on as
before, to the app's shortcuts.

## Dragging

Still the page's drags (0426 H4) with Pragmatic's tree-item hitbox, which the tree used already; the flat list suits
it as the nested one did (a row's box is its line), and nothing more of it shortens the tree's landing rules, which
are as they were. What the one list changes:

- **A row that would not take a drop** (what is dragged itself, or a row in it) passes it to the folders around it,
  the innermost that would take it, at its end: what each open folder's own target, the rows drawn inside it, did.
- **The line after an open folder** (a row dragged left out of it) is drawn below the last row shown in it, at the
  folder's indent (`lineOf`), where the folder's whole was.
- **The folder a drop would go into** shows on its rows too (`files-drop-inside`), and a folder dragged fades with
  its rows.

## The dependency (0350)

A component gets what the page shares (Vue, the kits, feature-ui, ProseMirror, Yjs, CodeMirror's core) from the
table, `packages/host/shared-modules.json`: the page's import map names each, and a component's build (the
template's, `templates/component/build.mjs`) leaves each out by its exact name. reka-ui could be listed so, but a
shared module is built whole (a component from elsewhere may import any of it): reka-ui is 855 KB minified (230 KB
gzipped), which every page would load, where the app carries now the 141 KB (45 KB) of it the client uses; and it
would be a promise to components from elsewhere, its versions kept for them. Not taken.

So reka-ui is a dependency of `@kuraa-writer/files` of its own, at the client's version (2.11.0), as `lucide`,
`yaml` and `zod` are other components'. In the app, the file tree is built with the client: one copy of reka-ui, the
tree adding about 8 KB minified (2.4 KB gzipped). Built as a component from elsewhere (the sealed check), it carries
what it uses of reka-ui, its page half 36 KB minified (12.5 KB gzipped) before, 60 KB (20.7 KB) now. That copy is
whole for what it uses (`TreeRoot` and `TreeItem` in it together); it needs no `ConfigProvider` (left to right, as
reka-ui takes it without one).

## Rows drawn only where seen, later

Not now: no workspace is large enough to need it. When one is, `TreeVirtualizer` takes the place of the `v-for` in
`TreeList`, in the scroller (`files-tree-scroll`), with the row's height (its touch height, 44px, where the pointer
is coarse). reka-ui then sends the tree's keys to the virtualizer's own type-ahead (given each row's `textValue`);
`TreeList` keeps filtering them. A row out of sight is not drawn, so `focusRow` and revealing the open file scroll
the virtualizer to its index first; a drag reaches only rows drawn, the list scrolling near its edges as now; the
glide (0117) measures only rows in sight already; `lineOf`, `landing` and Shift ranges read the rows, not the page.
*Known limit.*
