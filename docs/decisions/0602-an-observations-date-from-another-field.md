---
status: done
area: research
---
# 0602 · An observation's date from another field

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md) and [1149](1149-ten-more-open-questions-bibliographies-and-back.md).
<!-- /made -->

Extends [0598](0598-an-observations-date-and-location.md) (an observation's `khaani-date:`) for observations made
before it, as [0570](0570-kuraa-khaani.md)'s *kinds copied from another field* did for kinds.

**Status: decided; built.**

> The owner (2026-12-10): *"Inside existing observations in khaani, don't just put today's date. Today's date is used by
> default when creating new observations only. I need another conversion tool. Notion marks creation date as
> "created-time: 2025-12-13". If observations don't have a date specified, allow them to import date-like things,
> including in bulk from the list."*

## 1. An empty date drawn empty

Nothing wrote today's date into an existing observation: an empty `<input type="date">` is drawn by WebKit (the desktop
app's engine, and Safari's) as today's date, faint, as though it were set. The field input every component edits a
date with (feature-ui's `FieldInput`, 0210) now hides the engine's own words while the date is empty and not being
typed in, and shows its placeholder there instead (a dash, *—*, under the title); Firefox, which draws its own empty
`dd/mm/yyyy`, keeps that. Typing in it is as before. Today's date is written only by Khaani's **New observation**
(0570's Quick start), on the observation it makes.

## 2. Taken from another field, one at a time

Under the title, a shape's `date` field that is empty offers the dates the document's other header fields say, for
every shape, not Khaani's alone: **From created-time: 2025-12-13**, a press writing it; **From another field…** and a
menu where several do (an import's `created-time` and `last-edited-time`). Its title, its id and `shape-version` are
never offered.

A value says a date (format-kit's `dateIn`) where it is one whole: ISO's day (`2025-12-13`), with a time of day
(`2025-12-13 14:30`, `T…`, seconds), or a moment with its zone (`2025-12-13T10:20:00.000Z`, read in this computer's
time); a range's first day (`2024-01-05 → 2024-01-08`, as Kuraa's Notion import writes one); `2025/12/13`; and a month
by name, before or after its day, a weekday before it and a time after (`December 13, 2025 3:45 PM`, `Saturday, 13 Dec
2025`), a Notion mention's `@` too. The time of day is kept where the field takes one (`time: optional`), else the day
alone. Words around a date (a title that names one), and a day of numbers alone (`13/12/2025`, which may be either
way round), are not read for one.

## 3. In bulk: a next step, and the Observations page

Khaani's observation no longer counts as dated by any day its header names: its `dated` (the *Dated* column of the
Observations page, and the order's second key) is its `khaani-date` alone, so one with none shows none. Another kind's
is as before, the latest day its header names.

For each observation with no `khaani-date`, the project says the dates its other fields give (`datesSaid`). Where any
does:

- **A next step** on the dashboard, of the whole project (as kinds copied are): *12 observations have no date, and
  "created-time" says theirs*, **Date them so**. Its field is the one most of them have; among as many, one saying when
  it was made (`created…`), then one called a date, then one saying when it was edited, then by name.
- **The Observations page**, above its table: *12 observations have no date. Take it from [created-time (12
  observations)] Date 12 observations*, every such field offered.

Either writes `khaani-date:` into each observation that has none and whose chosen field says a date, one commit, and
leaves the field it came from as it is. Nothing is remembered in the project's file: unlike a kind, a date needs no
values matched, and observations brought in later are offered the same step again.

## Not decided

- Whether the field the date came from should be taken away once copied (it is left; it is the import's).
  *Decided against in [1149](1149-ten-more-open-questions-bibliographies-and-back.md).*
- Whether other kinds want a date of their own (a reading response's when read).
  *Decided against in [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md).*
