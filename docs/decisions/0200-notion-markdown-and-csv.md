---
status: done
area: formats
changes: [0194]
---
# 0200 · Notion's Markdown & CSV export imported

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0957](0957-notion-dates-day-or-month-first.md).
<!-- /made -->

**Status: built.** A Notion export as Markdown & CSV, Notion's default, is now imported as its HTML
export is ([0194](0194-importing-from-notion.md)): its pages documents, a page with pages in it a
folder with its own text, its databases document sets, the links between its pages Kuraa's. 0194
refused it, saying to export as HTML, because it does not say what kind each database property is.
Here each column's kind is guessed from its values instead.

The owner, after 0194, 0197 and 0199: *"Implement notion's markdown & csv format import"*.

## What is decided

**The same component, either export.** `@kuraa/import-notion` recognises an export by its pages'
names (`Plans 1a2b…7f.md` or `.html`). It also takes one page's `.md` alone, and plans each export
its own way: the HTML as 0194 has it (`plan.ts`), the Markdown & CSV here (`plan-md.ts`). Both share
the set's file, the fields' names (`keyFor`) and how links to Notion itself are found. The dialog
names both: *a Notion export (HTML, or Markdown & CSV)*.

**What the export holds.**

- **Pages.** A page is `Plans 1a2b…7f.md`, beginning with its title as a heading (`# Plans`). What is in it
  is in a folder beside it named as it is, as in the HTML.
- **Databases.** A database is a CSV, `Tasks 1a2b…7f.csv`, with its rows' pages in `Tasks
  1a2b…7f/`.
  - It has no page of its own, even inline in a page.
  - Where there is a `Tasks 1a2b…7f_all.csv`, it holds every row, those a view's filter hid too, and
    it is read instead.
  - A row's page begins with its properties, a line each (`Status: Done`), after its title.

**A database becomes a set (0142) from its CSV.**

- **Rows.** A document for each row, in the CSV's order. Its title is the first column, its header
  holds its values, and its text comes from its page.
- **Matching a row to its page.** The first not yet taken whose title is the row's. Else whose name
  is: Notion shortens long names, so a name the title begins with will do.
- **The page's text.** The page's lines of properties are taken out of it, as the CSV holds them.
  Lines only of the CSV's columns, so a row whose text begins `Note: …` keeps it.
- **Rows with no page** (the export makes none for a row that has nothing in it) are documents of
  their title and values alone.
- **Pages with no row** are rows too, their own lines of properties read by the same columns.
- **The set's columns** are the CSV's, in its order, named as it names them, each a header field
  (`Due date` → `due-date`, as 0194 names them).

**Each column's kind is guessed from all its values**, the empty ones aside. The first that fits:

| Values | Column |
| --- | --- |
| any naming a page (`Chapter One (Chapter%20One%201a2b….md)`, or an address in Notion) | text, the pages' titles (a relation) |
| every one `Yes` or `No` | checkbox, unchecked by default, only a checked one written |
| every one a number (`1,200`, `3.5`) | number |
| every one a date (`January 5, 2024`, `Jan 8, 2024 3:14 PM`) | date, its day |
| short words (40 characters at most, not a sentence) in lists (`a, b`) that recur from row to row, or any short words in a column called Tags | tags |
| single short words, no commas, that recur, at most 30 different | select, its options those in use |
| anything else | text |

A guess can be wrong where a database says too little:

- one row cannot show a select's words recurring, so its column is text;
- a select's value with a comma in it makes its column text;
- a text column of short repeated words becomes a select.

A wrong kind is changed in the set's Columns (0142); each value is kept as written wherever its kind
cannot hold it. Exporting as HTML instead needs no guess: it says each column's kind (0194).

**A page's text** needs no conversion: it is Markdown that pandoc reads. Outside fenced code, code
spans and math:

- **A link to a page** (relative, `%20` for its spaces, or a `notion.so` address of a page the export
  has) becomes Kuraa's link by the page's permanent id ([0182](0182-links-between-documents.md)).
- **A link to a database** (its CSV) keeps its words, the database being a folder.
- **An image or a file the export has** goes among the document's own files (0109).
- **A callout** (`<aside>` … `</aside>`) becomes a quote beginning with its icon.

**Order and what is left** are as 0194 has them. What is in a page's folder comes in the order the
page first links to it, a database by its CSV or its folder. Files no page shows or links to are
said.

The CSV is read by papaparse, an established parser, for cells with commas, quotes and line breaks
in them.

### Not yet

- Toggles, which this export writes as lists, and callouts' colours. *Known limit.*
- A date that is a range (`January 5, 2024 → January 8, 2024`), kept as text. *Known limit.*
- Notion's views of a database, beyond the set's one list. *Known limit.*
