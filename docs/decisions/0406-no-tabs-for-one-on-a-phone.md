---
status: done
area: interface
changes: [0343]
---
# 0406 · No tabs for one on a phone, as on a computer

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0443](0443-one-pane-where-one-is-seen.md).
<!-- /made -->

Changes [0343](0343-small-screens-and-touch.md)'s "every pane's tabs are shown, one tab or more", after the owner
tried the iOS app on Tauri on their iPhone (0399, step 5, 2026-12-05): *"I don't like the fact that tabs are always
visible on iOS. Is there a way to improve this UX and make it more like desktop, where tabs are visible only if there
are multiple?"*

**Status: built.**

0343 showed a pane's tabs with only one where one pane is seen at a time (below 900px), for three ways they gave: ＋,
to open a second tab (⌘-click has no touch); the button to the other pane, where there were two; and a way back, as
Open beside had left the owner in a pane with no way to the first. Since then a file's menu has *Open in a new tab* at
every width (0343 itself), and Open beside is not offered where one pane is seen. So now:

- **A pane's tabs are shown while it has more than one**, at every width, as on a computer (0192): a document open on
  its own fills the screen under the status bar, with nothing over it but its ⋯ and Back and Forward.
- **Where one pane is seen at a time and there is another**, its tabs are shown too, one or more: the button at their
  right is the way to the other pane (0343).
- **A second tab** is opened from a file's menu (a long press on it in the sidebar: *Open in a new tab*); the tabs are
  shown then, with ＋ at their right (0352: a new document, or held, a file chosen). A new document with one tab open
  is the sidebar's ＋ (0378), in place, as on a computer: Back returns to what was open.

What is given up: ＋ with a single tab, a new document beside the one open in a tab of its own. The sidebar's ＋, then
a file's *Open in a new tab* for the first, does it in two steps.

`touch.spec.ts`'s test of the tabs on a phone checks the strip hidden with one tab, shown once a file's menu opens a
second, and ＋ as 0352 has it.
