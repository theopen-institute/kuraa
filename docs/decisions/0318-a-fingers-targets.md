---
status: done
area: interface
---
# 0318 · A finger's targets

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1006](1006-the-iphones-reports-of-21-december.md) and [1023](1023-a-testers-reports-of-24-december.md).
<!-- /made -->

The next part of [0221](0221-a-host-on-phones.md)'s step 6, after [0315](0315-a-formatting-bar-on-touch-screens.md):
*what shows on hover is shown on a touch screen, with targets of 44px*. Apple and Google both ask for 44 points (48dp)
for anything a finger must hit. [0309](0309-a-long-press-for-a-right-click.md) made the context menu's items that
tall, and 0312 and 0315 their own. The rest of the app was sized for a pointer: rows of the file tree 26px, the
document's menu 29px, the sidebar's buttons 26 by 26, the New button's ▾ 19px wide, checkboxes 12px, selects 23px, a
panel's ✕ 16px.

**Status: built.** The owner (2026-12-03) asked for it after 0315.

## A baseline, for every part

On a touch screen (`pointer: coarse`), whatever draws it, a component's controls as much as the core's:

- **Buttons, selects, `summary` and `role=button`: at least 44px either way. Text fields: 44px tall.** Written with
  `:where()`, so the rule has no weight: what a part sizes for a touch screen itself overrides it, and a component
  need not fight it.
- **Checkboxes and radio buttons 22px**, the finger's target their label. In Settings › Components a box was alone in
  its cell: it is now in a label as large as the cell, which takes a click on a computer too.
- **A colour field 44px.** A select, whose least height WebKit ignores, 44px tall.
- **Not in the text** (`.ProseMirror`), where what a format draws keeps the line's height (a footnote's number, a code
  block's header), nor in the formatting bar, sized already.
- **A (?) beside a setting stays a small round**, its target reaching 14px around it.

## Where a part sizes itself

- **The file tree** (`@kuraa/files`): each row 44px, a folder's fold as wide as a finger.
- **The sidebar** (`@kuraa/sidebar`): its header's and foot's buttons 44 by 44, New 44 (its ▾ 32), the views' menu
  and the search field 44 tall.
- **The core:** the document's menu's lines at the context menu's size, its ⋯ button a little nearer the corner, and
  Settings' tabs never under 44 wide.
- **Settings' tabs at a phone's width** (below 640px) each keep their whole name in the row, which scrolls, rather
  than being squeezed over each other (they were, at any narrow width, before this).

On a computer nothing changes but the checkbox's label.

## Tested

In the `phone` project (`touch.spec.ts`): the drawer, the views' menu, search, the document's menu, Settings › You and
› Components, each checked for anything to hit under 44px either way (its label counted for a checkbox, a (?) with
its reach, a field inside a box of 44 allowed its border); Settings' tabs none over the next.
