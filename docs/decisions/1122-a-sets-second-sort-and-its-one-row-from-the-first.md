---
status: done
area: interface
changes: [0128, 0142, 0149, 0175]
---
# 1122 · A set's second sort, and its one row from the first

**Status: built (2026-12-31).** Two of the owner's reports in App Testing.

## Decided

1. **A set is sorted by one field, then by another** (*"I want to be able to sort by In Progress then Modified"*). Sort's
   menu ([0175](0175-sort-in-a-sets-toolbar.md)) ends with **Then by…**, a menu of its own: nothing (the folder's order,
   as before) or another field, and which way. The button says both: *Sort · In progress ▼, Modified ▼*. Two, not any
   number: it is what was asked for, and the menus stay short. What comes after stays as the first is turned the other
   way or changed in the menu; a heading pressed sorts by that column alone; a column taken away leaves the other. In the
   set's file it is in the sort (`sort: { key, order, then: { key, order } }`), so an app from before reads the first and
   sorts by it; it drops the second if it changes the list.
2. **A set is one row in the sidebar from the first** (*"docsets show as lists for a moment in the sidebar"*). Which
   folders are sets is the component's to ask of its host, known a moment after the tree is drawn; until then a set was a
   folder like any other, and open, with every document in it a row. The tree now keeps a whole folder
   ([0149](0149-a-set-is-one-row.md)) among those you have closed ([0128](0128-folders-stay-as-they-were-left.md)), so it is
   drawn closed until it is known for what it is. Nothing new is kept or asked. A set made an ordinary folder again is
   closed, to be opened. One seen for the first time, on any of your devices, still opens for that moment, once.
