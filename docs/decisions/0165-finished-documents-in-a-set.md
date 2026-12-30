---
status: done
area: interface
---
# 0165 · Finished documents in a set

> Interprets [0142](0142-document-sets.md) (document sets), which took no column to mean anything:
> a checkbox may now be said, by the set, to finish its document. Nothing is taken to mean it
> unless the set says so.

**Status: built.** The owner: *"I liked the 'to do list' behavior, but I didn't want to hard-code that
as a 'type' of document set, and I also didn't want to have that instruction cluttering up the
interface. Is there a good way to designate that a checkbox is part of a todo? (Gray out, possibly
hide, checked items)"*

## What is decided

**A checkbox column may finish its document.** In **Columns**, a checkbox column has one more
choice, **Checked means finished**, kept with the column in the set's file:

```yaml
properties:
  - key: done
    type: checkbox
    default: false
    finishes: true
```

It is not a kind of set, and nothing calls it a to-do: a set of articles may have a *Published*
column that finishes, a reading list a *Read* one. Said of a column of another kind, it is passed
over; a column's kind changed from checkbox, it goes. More than one column may finish: a document
is finished where any of them is checked, in its header or by the column's default.

**Finished, faint.** A finished document's row is drawn faint, its title struck through; its box
stays as clear as any, to uncheck it. It stays where it is: neither moved to the foot nor sorted
apart, since rows are arranged by hand or sorted, and a forced order would fight both.

**Hidden from the list's foot.** Below the list, while any document the filters keep is finished:
*N finished · Hide* (or *· Show*). Hidden, they are not in the list (the summary counts what is
shown, as filters do); where every document kept is finished, the list says so rather than that no
document holds to the filters. Whether they are hidden is the list's, in the set's file
(`hideFinished: true` on the list, unsaid while they are shown), for everyone in the workspace, as
its filters and sort are. Shown is how a set starts, so turning **Checked means finished** on hides
nothing.

The line is drawn only where a set has a column that finishes and a document is finished: every
other set looks as before.

## Not yet

- Fading rows by any condition (a date passed, a choice *Archived*), with Filter's conditions: the
  general case of this, once one is wanted. *Known limit.*
