---
status: done
area: interface
changes: [0142, 0144]
---
# 0546 · A set whose columns do not fit is a list of its documents

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1023](1023-a-testers-reports-of-24-december.md).
<!-- /made -->

> Revises [0142](0142-document-sets.md)'s list (a row for each document, its columns in one grid, 0144) where the
> columns do not fit; keeps it where they do.

**Status: asked for by the owner (2026-12-08); built.** The owner: *"The document set interface looks pretty
unmanagable on narrow screens like mobile. Rather just creating a big wide thing that needs to scroll, can we come up
with a way to interpret arbitrary column sets in a way that the look nice in a responsive list?"* On the first checkbox
put before the title: *"You can give special treatment to a first checkbox. That's not the column meaning anything;
it's being inferred from its position."* On how values are changed there: *"Sheet sounds good."*

## What was there

The list was one grid at every width: each column as wide as its heading or its widest value, the title taking what
was left (at least 12em), then ↗. On a phone, or in a narrow pane, the columns were squeezed to their headings (a
field narrower than what it holds), and the grid still ran past the view's edge, to be scrolled across.

## What is decided

**Two forms, by whether the columns fit.** The table where every column fits the width the view has, as before; a
list of documents where they do not. Whether they fit is the view's width (its window's or its pane's, whatever the
window) against about how wide the table would be: each column as wide as its heading or its widest value (a date's
field as wide as a date, a long text's at most 20em), the title given 16em (more than its least, as a title cut
short at 12em reads worse than the list's, which wraps), worked out from the values' text, not drawn and measured, so
the list never goes back and forth between its forms. No setting: a set of a title and a checkbox is a table on a
small tablet, and on a phone where nothing else takes its width (‹ and ›, once there is somewhere to go back to, take
58px, and then it is a list, which for so few columns looks much as the table does); one of eight columns is a list
below a window of about 1250px with the sidebar shown, or in a narrow pane.

**The list: each document a short block, read from its kinds.** Nothing in it is set for it; each column is drawn as
its kind says:

- **The first checkbox** among the columns shown, wherever it is among them, before each title, ticked in place. It
  is not taken to mean anything (it need not finish a document): it is first because it is the first, as a table's
  first column is at its left.
- **The title**, wrapping to two lines, clicked to open the document as the table's is (0493); ✎ puts it in a field
  in place of its text until it is left.
- **Its values**, after the title, wrapping, in the set's order: a choice as itself in a pill, tags each in one, a
  checkbox's name where it is checked (✓ *Blocked*; unchecked says nothing), the others named before their value
  (*Due 12 Dec*, *Estimate 3*, *Owner Mira*), a date by its day and month (its year where it is not this one); the
  columns from the history last, muted, a moment by its time today, else its day. Empty values are left out; a
  default that is not empty is shown faint, as everywhere. Where every value is empty, the columns' names, faint.
- **Its text** below them, two lines, where the set shows it and there is some.

There are no headings: Sort is in the toolbar. Columns hidden (0437) are hidden here too. Finished documents are faint
and struck through, as in the table. Dragging, Alt+↑/↓, the right-click (or long press) menu and adding at the foot
are as they were.

**Its values pressed: a sheet of the document's fields.** Pressing a document's values (one button: one stop for Tab)
opens every column the list shows for it, each edited as the inspector's set section edits it (FieldInput, 0210), the
history's shown, not edited, with **Open** for the document. The value pressed is brought into sight and marked, and
given focus where there is a pointer (on a touch screen, not: focus would bring up the keyboard first). It is the
window's popover, so a sheet at the window's foot on a phone and a popover by the values elsewhere (0294's widths). A
field typed in and not yet left as a press outside closes it is left first, so what was typed is kept.

## How

`fit.ts`'s `tableWidth`, a plain function over the columns and the documents' values as they read; `SetView` compares
it with its own width (a `ResizeObserver` on the view) and draws the rows in either form, the same rows with the same
handlers (the same test ids for a row, a checkbox and a title's field; `set-card-title:`, `set-card-values:` and
`set-fields-*` the list's own). `SetFields.vue`, the sheet, drawn into the window's popover as Filter and Columns are,
its `holding` used to leave a field before a press outside closes it (the popover takes its element off the page
before telling the feature it closed).

## Not done

- A setting for a set's narrow form (which columns show there, or a choice of the table and its scroll): none was
  needed for any set tried. *Known limit.*
- The values in the list edited in place, each on its own (a choice's pill a menu): the sheet is one way for every
  kind, and on a phone a field in a line of values is too small to press. *Decided against: the sheet is one way for every kind, and a field in a line is too small on a phone.*
