---
status: done
area: research
changes: [0570]
---
# 0606 · Khaani's dashboard pared back, a page of its own for each line

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1033](1033-a-khaanis-favorites.md), [1108](1108-ten-open-questions-answered.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md) and [1149](1149-ten-more-open-questions-bibliographies-and-back.md).
<!-- /made -->

Narrows [0570](0570-kuraa-khaani.md)'s dashboard; moves [0604](0604-observations-by-day-and-a-field-memo-copied.md)'s
calendar and the dashboard's next steps, figures' chart and documents of no kind onto the lines' pages or a fold.

**Status: decided; built.**

> The owner (2026-12-10): *"The Khaani dashboard is way too cluttered now. Let's pare it back. Let's keep just the top
> boxes, the quick entries, and the three sections (Field, Reading, Concepts). The top boxes should be given a more
> minimal visual representation, less boxy, less corporate. The bottom line is also unnecessary (written, since sunday,
> etc). Just a top line and a number.*
>
> *Each column should also show a minimal representation: Field: the most recent, with field memos generated from them
> embedded in their entry. Show a running list headed by dates, printed as natural language (yesterday, March 3rd, as we
> do with new doc titles). Reading: most recent reading summaries, with literature memos embedded inside their entry.
> Concepts: most recent concept maps, with theory memos embedded inside their entry.*
>
> *Each column then has its own page, with a bespoke interface for managing that kind of data."*

## 1. The dashboard: figures, quick entries, three lines

Top to bottom, under the project's name (and *Graph*, 0572, a button in the heading rather than a section):

- **Figures**: a word or two over each number, unboxed, the number in the title's face (*Words*, *Words today*, *Words
  this week*, *Days in a row*, *Codes* where Coding is on). The line under each (*in 12 documents*, *since Sunday*, …)
  is gone.
- **Quick entries**: *New observation* and *New reading response*, as they were.
- **Field, Reading, Concepts**, side by side where there is room, each heading its line's page:
  - *Field*: the latest eight observations, a running list under the days they were observed, the day said as a new
    document's name says its moment (0273, without the time): *Today*, *Yesterday*, *Tuesday* (this week), *Last
    Friday*, *March 3rd*, *December 13th, 2025*. Each observation shows its time of day where it says one, and the field
    memos written from it embedded under it, on a thin line of their colour. An observation with no date runs under the
    day it last changed (on the Field page marked *no date*), so an import that says none still shows.
  - *Reading*: the latest five reading responses, each with its literature memos embedded.
  - *Concepts*: the latest five concept maps, each with its theory memos embedded.
  - Under each, *N more…*, to the line's page.

Gone from the dashboard: the calendar (to the Field page), the five next steps (each line's page has its own, as
before), *Words over time* and *Words by kind* (removed: no page is theirs, and the figures say the words), the project's
codes (to the Concepts page, where they were too), the kinds' card lists and their ＋ (the lines' pages).

What needs tidying is folded at the foot, **To tidy** with a count, there only where there is something: the project's
own steps (kinds moved to `khaani-type`, copied from an import's field, observations dated from one) and the documents
of no kind yet, each given one there, as before. These are an import's once-only work, not a project's daily one, so
they no longer take the dashboard's room, but are not hidden either.

## 2. A page for each line, each its own

The line's pages (`khaani:line`) were one layout for three lines: each kind's documents paired with those of the next.
Each is now made for what it manages, under the same heading (where it is, the line's name, a filter, what the method
says it is), with the line's next steps (a few, as before) and its two kinds' own pages and ＋ (`khaani:kind`, the
tables, unchanged):

- **Field**: *New observation*; *Observations by day* (0604's calendar, moved here, Month, Week, List); then **By
  day**, every observation as the dashboard's list runs, each with its field memos, its place, and ＋ field memo where
  none is written from it; the field memos written from no observation, apart. Observations dated from another field
  (0602) is among its next steps.
- **Reading**: *New reading response*; every reading response, latest first, with what it reads (its library item by
  authors, year and title; *No source yet* where it reads nothing), its literature memos, ＋ one where none is; the
  literature memos discussing no reading response, apart.
- **Concepts**: the project's codes beside its concept maps, each map latest first with its code (chosen in place where
  it names none of the project's), what its sections hold, and each argument with the theory memos taking it up, ＋ one
  where none does; its other theory memos under them; those taking up no concept map, apart.

The filter matches a document's title, what it reads, its argument or its place, and keeps a document of the line's
first kind where one written from it matches.

## Not decided

- Whether the calendar's *List* view, now beside the Field page's *By day*, is still wanted.
  *Settled by the owner (2026-12-30): dropped, in [1108](1108-ten-open-questions-answered.md).*
- Whether *Words over time* comes back somewhere (a figure that opens it, say). *Done in [1149](1149-ten-more-open-questions-bibliographies-and-back.md): the words' number opens it.*
- How many of each line the dashboard shows (eight, five, five) and whether a person sets it.
  *Decided against in [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md).*
