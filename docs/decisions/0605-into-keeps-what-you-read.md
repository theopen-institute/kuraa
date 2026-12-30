---
status: done
area: research
changes: [0429]
---
# 0605 · Into keeps what you read

Narrows [0429](0429-yours-beside-the-workspaces.md) §4 (tabs stay with their workspace) for *Into ▾*, where 0429 §1
already says that choosing a workspace "opens it and stays where you are".

**Status: decided; built.**

> The owner (2026-12-10): *"When changing the 'Into...project', the whole document page reloads and we lose the
> remarkable window. That shouldn't be necessary, should it?"* Offered: only *Into ▾* carries the open notebook or
> library item; every other way of switching stays as it is. *"yes, build it"*.

## Why

At one of yours (the Library, Devices), *Into ▾* chooses where what you do there goes: *Copy into Thesis*, *Link into
Thesis*. It switches the open workspace because that is what those actions need, but you have not moved: you are still
reading the notebook. Under 0429 §4 the switch took the panes with it, so the notebook you were reading went away with
the workspace you left, and the next one's panes came in its place. To copy from a notebook into another workspace you
had to open it again there.

0429 §4's reason still holds for a change of workspace: an open source is part of that workspace's work, so it stays
there. It does not hold for *Into ▾*, which is a change of destination.

## What is decided

- **Chosen from *Into ▾*, the source you were reading comes along.** A tab counts as yours when its page comes from a
  component that gives a view of yours (`NavigationView.scope: 'person'`: a notebook from Devices, an item or its file
  from the Library). The one taken is the active pane's, where it shows one, else the first such pane's in reading order.
  One tab, not every tab of yours that is open: what you are reading.
- **Where it goes** in the next workspace's panes, as they are read (`layout.carried`): to its tab where one of them
  shows it already; else into the active pane where that shows nothing (panes never opened); else beside what it shows,
  in a tab of its own, in the pane beside where there is one, else in a new pane at its right. The pane you were working
  in stays the active one. Where you were in it (how far down) comes with it.
- **The workspace left keeps it too**, with its panes as they were (0429 §4): coming back shows it there.
- **Every other way of switching is a change of workspace**, as before: the header's menu, a workspace's keys (0394),
  Settings' Workspace choice (0552), a notification or a link (0391). Nothing is carried.

No component's contract changes: the core reads the views' `scope` it already has, and a page's feature from its key.

## Not decided

- Carrying every tab of yours that is open, not only the one in front of you. Wait until someone misses one.
  *Known limit.*
