---
status: done
area: research
---
# 0604 · Observations by day, and a field memo begun as a copy

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1108](1108-ten-open-questions-answered.md) and [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md).
<!-- /made -->

Extends [0570](0570-kuraa-khaani.md)'s dashboard and its *Field* line, on [0598](0598-an-observations-date-and-location.md)'s
`khaani-date:` and [0602](0602-an-observations-date-from-another-field.md)'s observations dated from another field.

**Status: decided; built.**

> The owner (2026-12-10): *"A new widget for the kuraa khaani dashboard. I want a calendar view of new observation data.
> it should have month, week, and list views available. […] Put this widget underneath the quick entries."*
>
> *"Inside observations, there should be a widget that allows people to create a new theory memo. All this does is copy
> the document into a new Theory Memo type, linking back to the original via reference in the header. A Theory Memo
> starts as just a second draft of observation data."*
>
> *"This will create some big jumps in word count. Is there a way to prevent or manage that?"*

## 1. Observations by day

Under the quick starts (*New observation*, *New reading response*), the dashboard shows **Observations by day**: each of
the project's observations on the day it was observed, its `dated` (its `khaani-date`, 0602), at its time of day where
it says one (`2026-12-09 14:30`), the day's in that order and by title.

- **Month**: the month's weeks, whole (the days of the months either side at its ends, faint), beginning on the day the
  language's week begins (Monday in most of the world: `Intl.Locale`'s week info, as the figures' *this week*). A day
  shows its first three observations, then *N more…*; its number shows its week.
- **Week**: each day's observations in full, with where each was observed (`khaani-location`); one day under another
  where the dashboard is narrow.
- **List**: the month's days that have observations, in order, each observation's time and place beside its title.

‹ and › go a month back or on (a week, in Week), **Today** back to today. A title opens the observation (⌘-click: in a
new tab). Observations that say no day are counted under the calendar, never placed on a guessed one (their last
change is no observation's day), with a way to the Observations page, where 0602 dates them from another field.

The calendar is the dashboard's, drawn by Khaani itself (its look its own, 0426): month, week and list views of titles
are a few dozen lines of date arithmetic over `Intl`, and a calendar library (FullCalendar's is the established one)
would bring a large bundle, its own look and an event model for what is here a list of titles.

## 2. A field memo begun as a copy of its observation

The request named a **theory memo**. In 0570 the method calls a *field memo* "a second draft of observation data",
and a theory memo the writing that takes up a concept map's argument; asked, the owner chose **field memo**. The method,
its shapes and its next steps are unchanged.

Under an open observation's title (Khaani's part of the editor's line there, `editor.underTitle`), where the
observation is in a project: **Field memos**, those written from it named, each opened at a click; and **＋ Field
memo**, which makes a new field memo as a copy of it:

- its body is the observation's text after its header (as it is open, unsaved typing too), in the observation's own
  type (an R Markdown observation copied as R Markdown);
- its header is the field memo's own: its title (*Dawn at the market, retold*, as the dashboard's step names one),
  `khaani-type: field-memo`, and `from:` linking back to the observation by its id (given one where it has none, as any
  document written from another is). The observation's own fields (`khaani-date`, `khaani-location`, an import's) are
  not copied: a field memo is dated and placed by what it was written from;
- it is made in the project's field memos' folder (0599), committed as *Write field memo …, copied from …*, and opened
  to be rewritten.

`NEW_DOCUMENT` takes `copy: true` beside `from`; a route `written?path=` says what has been written from a document
and the project it is in, for the line under its title. Any other document's line draws nothing.

## 3. Copied words are not words written

A copy is a new file of, say, 3,000 words, and both counts of words written (Word counts', 0094, and Khaani's
dashboard figures, 0570) compare each commit's documents with what they were before: a new file with nothing, so all
3,000 count as written that day (*today*, *this week*, *days in a row*, the chart's bars).

Asked, the owner chose (*"Yes, build the copied-words mark"*): **a copy is marked in the commit that makes it, and
counted against what it was copied from**.

1. A feature making a file says what it copies (`NewFile.copiedFrom`, `kuraa.host` 6.3); the host refuses one that is
   not a file of the workspace, and writes a trailer in the commit, as it writes a move's (`Kuraa-Moved`, 0228) and
   co-authors. Only the host's own trailers are trailers (0136): a feature cannot write one into its message.

   ```
   Write field memo Market day, retold, copied from Study/Observations/market-day.md

   Kuraa-Copied: "Study/Observations/market-day.md" "Study/Field memos/market-day-retold.md"
   Co-authored-by: Ana Lima <ana@example.org>
   ```

2. The workspace's history reads it back for every feature that reads it: a file added in that commit carries
   `copiedFrom` (`FileChange`, `kuraa.host` 6.3, optional), read from the messages of the commits that added a file
   alone.
3. Both counts then count that file, in that commit, against its source as it was there: **added** (written) is the
   words it has that the source did not, nearly none; **net** is still its whole size, so the project's total rises,
   as it holds both documents.
4. From then on nothing is special: each later edit is counted against the version before it, as any is.

The mark is in the history, so every device counts it the same, as it does all else. A copy made by hand (a file
duplicated outside Kuraa, a whole text pasted) carries none and counts as written.

## Not decided

- Whether ＋ on a day of the calendar makes an observation dated that day.
  *Done in [1108](1108-ten-open-questions-answered.md).*
- Whether the calendar shows field memos too, on the day of the observation they were written from.
  *Done in [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md).*
