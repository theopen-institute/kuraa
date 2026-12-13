---
status: done
area: interface
---
# 0353 · Tabs on reka-ui

> Follows [0351](0351-notes-in-passing-on-reka-uis-toast.md): the other half of the second review's reka-ui row (3
> December 2026). The review counted the arrow-key and ARIA code of a pane's tabs (TabStrip) and of Settings ›
> Components' tiers as written by hand where reka-ui, which the client carries, has Tabs.

**Status: built.** The owner: *"start working through the rest of this all, starting with tabs"*.

## What changes

- **Settings › Components' tiers** (Host, Workspace, You; 0201) are reka-ui's `TabsRoot`, `TabsList`, `TabsTrigger` and
  `TabsContent`: a tab list with its panel, tied by reka-ui's ids, in place of the hand-made roles, ids and key handler.
  Only the tier shown has its content, as before.
- **A pane's tabs** (TabStrip, 0178, 0192) are reka-ui's tabs too, without content (what a tab shows is the pane's
  business). reka-ui moves between them with ← and →, Home and End, from the last to the first, mirrored in a
  right-to-left language, each shown as it is reached; the strip's own handler keeps only Delete (close) and Shift+F10
  (the tab's menu).

## What a pane's tab does differently

**It is shown as it is pressed**, not when the press ends: reka-ui's tabs, like a browser's or the system's, take the
press. So a tab dragged from behind is shown as the drag starts, as a browser's is. Its × stops the press, so closing a
tab from behind does not show it first; a middle click and a right-click do not show it either. A tap on a touch
screen still shows it by its click.

## Weighed

- **Two places, about 25 lines**: what goes is small. What comes is reka-ui's handling of the cases the hand-made code
  did not have (right-to-left, the tab stop kept on the shown tab as tabs come and go, a panel tied to its tab), and
  one way of doing tabs for whatever comes next.
