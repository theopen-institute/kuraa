---
status: done
area: interface
changes: [0343, 0406]
---
# 0443 · One pane where one is seen at a time

Changes [0343](0343-small-screens-and-touch.md) and [0406](0406-no-tabs-for-one-on-a-phone.md)'s "where one pane is
seen at a time and there is another, its tabs are shown too, the button at their right the way to it", after the owner
met it on their iPhone (2026-12-06): a single tab drawn with its ×, and *"tab close button odd behavior when only one
tab open"*. That × closed the whole pane, so the other pane's document took the screen and the tabs went. The pane's own
× beside its ⋯ did the same.

**Status: built.**

A pane that can't be seen is no help on a phone. Two panes come to one there from a wider screen (the window narrowed,
the iPad turned) or a layout kept from one. So:

- **Where one pane is seen at a time (900px or less) there is one.** The other pane's tabs join the seen one's, after
  its own, each as it was, its way back too; what was shown stays shown. A tab for what is open in both is kept once.
  A pane made while it is narrow (⌘', a tab dropped at a side) joins it likewise (`join` in `layout.ts`, a watch in
  `App.vue`).
- **With room for two again, the joined tabs are in a pane beside again**, on the side they were, showing what that
  pane showed: those still open, while the pane they joined keeps one of its own (`unjoin`). What was shown stays shown,
  in whichever pane it is now. This is remembered while the app runs, not kept: reopened narrow, a layout kept is joined
  and stays so.
- **A lone tab therefore has no strip on a phone**, as on a computer (0406), and the button to the other pane is gone
  (`pane-other`, *Show the other pane*).

Apart from this, a tab's × on a touch screen is drawn at its own size (20px), not as the 44px square every button gets
there (0318), which filled the tab's height and widened it. Its target is a finger's from around it, as the (?)'s is.
A button's grey under the pointer is now for a pointer that hovers (`@media (hover: hover)`); on a touch screen it
shows while pressed, since iOS keeps `:hover` on whatever was last tapped. That stuck grey is what drew the block behind
the ×.

`layout.test.ts` checks the join and its undoing. `touch.spec.ts`'s test of the tabs on a phone opens a second pane
where there is room, narrows and finds one with the other's tab among its own, then widens and finds two again.
