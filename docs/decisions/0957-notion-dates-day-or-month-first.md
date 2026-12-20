---
status: done
area: formats
changes: [0194, 0200]
---
# 0957 · Notion's dates, day or month first

> Builds the item [0194](0194-importing-from-notion.md) left for later: *dates written day first (`05/01/2024`) are
> read month first*.

**Status: decided by the owner (2026-12-20): read by hand, the order guessed from the values, asked where it cannot be
told, the system's locale suggested; built.**

## Decision

Notion writes a date property in the format chosen for it: Full date (`January 5, 2024`), M/D/Y, D/M/Y, Y/M/D or
Relative, a time after it or not. Neither export says which. The system read `05/01/2024` as May 1 and could not read
`13/01/2024` at all, so a day-first property came in a month wrong, or as words (in a CSV, one such value made the whole
column text).

1. **Dates written with slashes are read by hand**, never by the system: D/M/Y and M/D/Y by the property's order, Y/M/D
   as it is; a day that does not exist (31 February) stays words.
2. **Each property's order** (a database's column: its rows' values) is the one its own values say: day first where a
   first number is over 12, month first where a second is.
3. **Where a property's values cannot tell**, the order the rest of the export's properties say, where they all say one.
4. **Where that cannot tell either, the person is asked** in Import's dialog, after Import is pressed: *Dates like
   05/01/2024: day or month first?*, with the two readings as the choices (*Day first (5 January 2024)*, *Month first
   (May 1, 2024)*), the system's locale's order chosen at first. Import again makes the folder in that order, the files
   not sent again. Nothing is asked where the order changes nothing (`05/05/2024`).
5. **Import's contract** gains a way for any source to ask so: a planner may answer `{ ok: false, ask: [questions] }`,
   each a choice (`ImportQuestion`); the dialog asks them, the files kept on the host, and plans again with the answers
   (`PlanInput.answers`) and the system's locale (`PlanInput.locale`).

The HTML export's date values are now read as their words, and made days by the plan, once each property's order is
known.

## Considered

- **The locale alone, never asking**: a workspace exported on one computer and imported on another would be read in the
  wrong order without a word.
- **Asking before Import is pressed** (the page reading every date as it recognises the export): the reading would be
  done twice, on the page and on the host, for a question few exports need.
