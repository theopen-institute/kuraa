---
status: done
area: interface
changes: [0302, 0535]
---
# 1028 · A choice looks like a choice, not a button

**Status: built (2026-12-25).** Asked for by the owner in App Testing, of Theme in Settings › You: *"Appearance - System is
a select field, whereas edit and add a theme are buttons. We need to be able to distinguish them visually to help users
know what to expect on click."*

## Decided

1. **A button without a mark does what it says; one that drops something down has a chevron at its end**, as a select has.
2. **In Settings, one value chosen of several is a select, with its name before it**, never a button that says the value.
   Theme's *Appearance* is now one, on a line of its own under **Edit…** and **Add a theme from a file…**.
3. **A set's toolbar** (Filter, Columns, Sort, Open in), whose buttons each drop a menu or a panel, has the chevron on each.

## Not changed

A button that is only an icon (⋯) opens a menu wherever it is, and needs no chevron.
