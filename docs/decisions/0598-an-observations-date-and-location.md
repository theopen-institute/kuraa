---
status: done
area: research
---
# 0598 · An observation's date and location

Begins step 5 of [0570](0570-kuraa-khaani.md) (*Observation data's own shape*), as fields of Khaani's observation
shape ([0586](0586-shapes.md)) shown under its kind on the line under the title ([0594](0594-a-documents-kind-under-its-title.md)).

**Status: decided; built.**

> The owner (2026-12-10): *"for observations, I want two new khaani fields: date and location. Date is the date (and
> optionally time) of the observation. Location is the geographical place or context. Neither should be obligatory, but
> they should appear below the title (and below the type indicator)."*

## 1. Two fields of Khaani's observation shape

An observation's header may say `khaani-date:` and `khaani-location:`; neither is needed, and a document without them
lacks nothing (no dot on its kind, no next step). They are named `khaani-…`, the prefix the kind's own field takes in
[0597](0597-khaani-type.md) (`khaani-type:`), the owner having asked for *khaani fields*; a date any document could have
(Pandoc's `date:`, an import's) stays the document's own, unread by Khaani.

```yaml
khaani-date: 2026-12-09 14:30
khaani-location: The market at Asan, by the eastern gate
```

- **Date**: a day (`2026-12-09`), or a day and a time of day (`2026-12-09 14:30`; `T` in place of the space, and
  seconds, are read too). Anything else is said under the kind (*Date is not a date (2026-12-09), or a date and a time
  (2026-12-09 14:30)*), never refused.
- **Location**: words, one line: a place, or the context the observation was made in.

## 2. A date that may take a time, for any shape

A shape's `date` field may say `time: optional` (0586's field types; the shapes' JSON Schema has it): a time of day may
follow the day, written after a space. Under the title it is a box for the day and, once a day is set, a box for the
time beside it; clearing the day takes the time away too. The inspector's and a set's dates are unchanged (a day). A
field in the body that takes a time is typed as words, as a browser's box for both requires the time.

## 3. Below the kind

The kind under the title (0594) now has a row of its own, and the fields its shape puts there come below it, for every
shape: a field memo's *Observation* too. An observation's line reads *Observation*, then *Date* and *Location*.

*Amended by the owner, 2026-12-10:* the fields come after the kind on the same line, past a thin divider
(*Observation | Date 12/10/2026  Location —*); an empty field shows a dash, not *Empty* (a set's fields under the title
too); and a field's name is a label for its box, so a press on it goes to the box, wherever such fields are drawn (under
the title, in the inspector, in a set's fields).

## Not decided

- *(Settled by the owner, 0570's Quick start, 2026-12-10:)* a new observation begins with today's date, the writer's
  computer's day, a day only; the day observed, where it is another, is changed under the title. *Settled by [0570](0570-kuraa-khaani.md).*
- Whether the dashboard, a line's page and the graph show an observation's date or place, or order observations by date. *Settled by [0604](0604-observations-by-day-and-a-field-memo-copied.md).*
- The rest of step 5 (who was there, …), as the owner's teaching settles it.
