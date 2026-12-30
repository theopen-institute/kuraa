---
status: in progress
area: research
---
# 0570 · Kuraa Khaani: a research method's six kinds of writing, and its dashboard

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0597](0597-khaani-type.md), [0599](0599-khaani-keeps-each-kind-in-its-folder.md), [0606](0606-khaani-dashboard-pared-back.md), [0920](0920-a-testers-sixth-round.md) and [1033](1033-a-khaanis-favorites.md).
<!-- /made -->

Adds a component, `@kuraa-writer/khaani` (**Kuraa Khaani**, off unless a workspace turns it on, as Coding is: a method
a project chooses). Builds on [0142](0142-document-sets.md) (a folder seen as one, kept in a file in it),
[0096](0096-corkboard-and-outline.md) (a folder's view in the main area), [0182](0182-links-between-documents.md)
(links by a document's id) and [0082](0082-annotations.md) (the codebook).

**Status: steps 1 and 2 built, with a page for each line and each kind and the project in figures on its dashboard; steps 3–5 to come, in the owner's order.**

> Asked for by the owner (2026-12-09): *"I'd like to make a new component now, called Kuraa Khaani. This component will
> facilitate a social science research methodology that we teach at my organization."* It comprises six kinds of
> writing, and *"The focus in the KuraaKhaani system is workflow. The app should always be highlighting next steps
> available. For starters, I would like to create a set of interlinked document formats for these six types [and] a
> 'dashboard' type view, analogous to the Document Set view but specialized to this purpose. This will be an iterative
> process, so for now I just want to get started. Down the line, this may also require a specialized sidebar format,
> but for now let's focus on the dashboard view."* And: *"Keep this information somewhere for future reference"*: this
> record is that place, the method as the owner gave it first.

## The method, as the owner gave it

Six kinds of writing, in three lines of work: from the field, from reading, and towards theory.

| Kind | Key | What it is (the owner's words, shortened) | Written from |
|---|---|---|---|
| Observation data | `observation` | Generated from original observational engagements; free-form prose or R Markdown documents. | — |
| Field memo | `field-memo` | A "second draft" of observation data, rewritten to curate a story; otherwise similar in structure. | observations |
| Reading response | `reading-response` | Notes taken while reading, often Zotero notes linked into the slipbox. Matched to a PDF or other document, keeping links to Zotero where there are any. | a reading (its `source`) |
| Literature memo | `literature-memo` | Free-form writing in engagement with a reading response, discussing the piece; connected to reading summaries or bibliographic entries. | reading responses |
| Concept map | `concept-map` | The most distinct: the explanation of a **code**, always in three sections: **Observations** (the code's locations, in categories, with commentary), **Arguments** (a list of claims) and **Next steps** (plans for further research). | a code |
| Theory memo | `theory-memo` | Free-form writing that emerges from an argument in a concept map. | a concept map, and one of its arguments |

The point of the component is the **workflow**: at every moment it shows what can be done next.

## Step 1 (built): the kinds, their links, a project, and its dashboard

**A kind is a header field, not a file format.** A document of any type with header fields (Markdown, R Markdown,
0123) is of a kind when its header says so: `khaani: field-memo` (`khaani-type: field-memo` since [0597](0597-khaani-type.md)). Observation data in R Markdown is then an observation
as a Markdown one is, nothing else to convert, and a document becomes one of the kinds, or stops being one, by one field.
New formats were weighed (an `.observation.md` type each) and not taken: six types would each need the editor's,
Preview's, Compile's and search's support, for what one field says.

**What a document was written from, by id.** `from:` lists the documents it was written from, as links by id
(`doc:k7f3q2`, 0182), so nothing breaks when one is renamed or moved: a field memo's observations, a literature
memo's reading responses, a theory memo's concept map. The same field for all three makes the method's lines one graph.
A theory memo also says which argument it takes up (`argument:`, the claim's words as the map had them). A reading
response says what it reads in `source:` (a workspace file's path, a URL, a Zotero link or a citation key, as written);
a concept map, which code it explains (`code:`, the code's name). A document named in `from` that has no id yet is given
one as the link is made (`setHeader`), as Links gives a copy its own.

```yaml
title: The market at dawn, retold
khaani: field-memo
from: [doc:k7f3q2, doc:p0x9ab]
```

**A concept map's three sections are its headings.** A new concept map begins with `## Observations`, `## Arguments`
and `## Next steps`. What the dashboard reads of one: under Observations, each `###` heading a category and the list
items under it its locations; under Arguments, each list item a claim; under Next steps, each list item a plan, a task
list's `[x]` one done. A section missing or empty is a next step itself. (*Extended* by
[0607](0607-items-and-categories-in-place.md): Arguments and Next steps take categories too, and each section's items
and categories are added, moved and taken away in place.)

**A project is a folder with a file in it,** `.kuraa-khaani.yml`, as a set is (0142): made from the folder's menu
(**Make a Khaani project**), undone there (**No longer a Khaani project**, documents untouched). Its documents are those
anywhere in the folder, in folders inside it too, whose header names a kind. The file says where new documents of each
kind are put, folders inside the project's (`folders:`; unsaid, *Observations*, *Field memos*, *Reading responses*,
*Literature memos*, *Concept maps*, *Theory memos*); what else it says is kept as written. (*Revised* by
[0599](0599-khaani-keeps-each-kind-in-its-folder.md): where each kind's documents are kept, every document of a kind
moved into its kind's folder.)

**The dashboard is the project's folder view** (`khaani:dashboard`), the only one for a project's folder, as a set's
list is for a set (0164): no corkboard, outline or text beside it (*revised* the same day; the owner: *"when selecting
a Khaani, don't show the corkboard/text/outline modes"*):

- **Next steps**, at the top, each with what does it: an observation no field memo is written from (*Write a field
  memo*), a reading response no literature memo is (*Write a literature memo*) or that says nothing of its `source`
  (*Say what it reads*), a concept map's argument no theory memo takes up (*Write a theory memo*), a concept map's
  section missing or empty (*Fill in Arguments*), and each plan under a map's Next steps not yet done. A step that
  writes something makes the document, its `from` (and `argument`) filled in, its title from what it is written from,
  and opens it.
- **Three lines of work**, side by side: *Field* (observations → field memos), *Reading* (reading responses →
  literature memos) and *Concepts* (concept maps → theory memos). Each document is a card: its title, what it was written
  from and what has been written from it, and, for a concept map, its sections counted. ＋ at each kind makes one by a
  title typed there.
- **Not of a kind yet:** the project's documents with header fields and no kind, each given one from a menu.

## Step 2 (built): a project's codes, in the one codebook

> The owner (2026-12-09): *"start linking concept maps to the codebook. One complexity: it needs to be limited to codes
> that are in *this* Khaani. Does that require reconfiguring all this? Does this mean we need to have multiple
> codebooks?"* Offered a branch of the one codebook for each project, the codes each project used, or a codebook each,
> the owner chose **a branch each**; and for the code box in a project's documents, **only the project's codes**. Asked
> too whether codebooks need to keep more: a code's file keeps any field of its own already, merged code by code, so
> a project could be said on each code; a branch was kept, being the codebook's own tree, seen in Codes, retrieved
> whole as Retrieve's *and those under it* does. A code in two projects at once would want the field instead.

**One codebook; a project's codes are a branch of it.** A project's file names its code (`code:`, the code's id); the
project's codes are those under it, all through, not it. **Make a Khaani project** makes that code where Coding is in
use, named as the folder, at the codebook's top; a project made before, or with Coding off, offers it on its dashboard
(*Make "‹folder›"*, or *Or use a code…*: one at the codebook's top). Nothing of step 1 changes but a concept map's
`code:`, now the code's id; a name, as step 1 wrote it, is still read, matched among the project's codes.

**Coding's contract** (`@kuraa-writer/coding/contract`, shared with components on the page), two points:

- `coding.codebook` 1.0, a service: the codes in use (deleted and merged ones left out), a code an id names now (merges
  followed), told of changes, how many passages each code has (Coding's counts), a code added (under another, if said),
  and Retrieve opened at a code.
- `coding.scopes` 1.0, a contribution point: for a document, the code its codes are kept under (`within(path)`). The code
  box, on a passage, a point, a document as a whole or a PDF, then offers only the codes under that one, each named with
  its parents below it, and a code typed there that is not one of them is made under it. Khaani contributes the project's
  code for a document anywhere in the project's folder. A document no component says anything of is coded as before,
  with every code.

**The dashboard's Concepts line begins with the project's codes**: each in its colour, under its parent, with how many
passages it codes (pressed: Retrieve, with those under it) and its concept map; ＋ makes a code under the project's. Two
more next steps: a code with passages and no concept map (*Write a concept map*: the map made, titled as the code, its
`code:` the code's id), and a concept map naming none of the project's codes (*Choose its code*, a menu of them, as on
its card).

## Kinds copied from another field

> The owner (2026-12-09): *"The document type may already be encoded in a header field, as is the case with my notion
> import. There needs to be a way to copy khaani's type record from another field."*

**Copied, not read through.** A document's kind stays its own `khaani:` field: under *Not of a kind yet*, **Copy their
kinds from a field…** takes it from another field of theirs, written into each, all in one commit (credited, undone as
one). Read through instead (the other field taken for the kind each time) was not done: the owner asked to copy, and a
document then says its kind wherever it goes, whatever its other fields become.

- **The field** is chosen from those the project's documents of no kind have (a Notion property's field, `type`, say: a
  select's value as text, a multi-select's as a list), those whose values look like kinds first; Kuraa's own fields
  (title, id, `from`, …) and fields with nearly as many values as documents (a date, a name) are not offered.
- **Each of its values** is listed with how many documents have it, and given a kind: guessed from its words
  (*Observation*, *Observation data*, *Field notes*, *Field memo*, *Lit memo*, *Concept map*, …), changed by hand, or
  *No kind*. A list's first value that names a kind is the document's.
- **Only documents of no kind** are written: a kind already said is never changed by it.
- **The project remembers it** (`kindsFrom:` in its file: the field, and the kind each value names). Documents brought in
  later whose field says a kind as it named it are a next step (*N documents say their kind in "type"*, **Copy their
  kinds**), done at a click; the panel opens again with what it said.

## A page for each line and each kind; the dashboard only a dashboard

> The owner (2026-12-09): *"in addition to this dashboard, I want a dedicated page for each of the three lines (Field,
> Reading, Concept), and then a dedicated page again for each of the six types."* And, as it was built: *"don't show
> thousands of next steps. Not all arguments become theory memos, and not all observations become field memos. The next
> steps box isn't meant to be comprehensive, just a nudge. We'll develop it more later. Just show five things for now."*
> And: *"for each of the document types, just show the latest three of each, then say '57 more...' underneath and give
> a link to the new page type you're building. This is just a dashboard."*

**Pages of Khaani's own** (`shell.tabs` pages, 0179, as the Library's item is): `khaani:line`, given
`{ folder, line, title }`, and `khaani:kind`, given `{ folder, kind, title }`, shown in place of what the pane shows, or
in a tab of their own on ⌘-click, each a step of Back (0395) like any other place. Not more folder views of the project's
folder: those are switched between as the folder's ways of being seen (0164 made the dashboard its only one), and a
line or a kind is a part of the project, not another way of seeing it whole. Each page says where it is (the project,
and a kind's line, a press away), what the method says it is (the table above, shortened), and filters by title.

- **A line's page** (the dashboard's line heading): its next steps; then each document of its first kind beside those of
  its second written from it (an observation and its field memos, a reading response and its literature memos), a quiet
  **＋ field memo** where none is, never a warning: not every observation becomes one. On *Concepts*, the project's
  codes first, then each concept map beside its arguments, each with the theory memos taking it up, or **＋ theory
  memo**. Those of its second kind written from none of its first are listed apart.
- **A kind's page** (a kind's heading, or its *N more…*): what the method says the kind is; its next steps; every
  document of the kind, a row each, latest first or by title, with what it was written from, what it says of its kind
  (what a reading response reads, a theory memo's argument, a concept map's code and sections), what has been written
  from it, and when it last changed. ＋ makes one.

**The dashboard is a dashboard:**

- **Five next steps, a nudge**, taken in turn from each kind's (so forty observations with no field memo yet do not
  hide a concept map's empty section), on each page too; no count of them, no *Show more*, and no count of steps
  waiting on each card. The steps themselves are as before, to be developed later.
- **Each kind's latest three documents** as cards, then *N more…*, its page. *Latest* is when a document last changed:
  its last commit (as a set's *Modified* column reads it, through Document sets' contract), or now where it is changed
  and not committed yet; documents changed together (an import, committed at once) by the latest day their headers name
  (a Notion page's `created`, an observation's `date`), then by title.

## The project in figures

> The owner (2026-12-09): *"add to the dashboard some widgets: number of codes, total words, words today, words this
> week, a line graph showing words over time, etc"*

At the dashboard's top, a row of tiles: the project's **words** (in its documents of prose, as their types count them,
0123), the words **written today** and **this week** (from the first day of the week where the person's language puts it:
Sunday or Monday), **days in a row** written (today counting once words are written in it; the run to yesterday stands
until then), and, with Coding on, its **codes** (those under its code) and the passages coded with them. Below the next
steps, **words over time**, one line, the words the project held at the end of each day, over the last 30 days, the
last year or since its first words, each day's words and words written shown beside the point under the pointer (or
chosen with ← →); and beside it **words by kind**, a bar each in its line's colour. A kind's page lists each document's
words.

*Written* is as Word counts has it (0094): each word counted as many more times as it appears now than before, so a
rewrite counts though the length stays; the day's net change makes the line. Counted by Khaani's host part from the
history as Word counts counts a workspace's (`./wordlog.ts`, `GET words?folder=`): each commit not a merge, for each
document of prose it changed inside the project's folder, its words before and after there (one moved in gains its
words, one moved out loses them, so the days add up to what the folder holds), on the commit's own day; what is typed
and not committed yet counted for today. A commit never changes, so what each wrote in a folder is kept on the device
(the feature's store, a file per project) and counted once; what each commit changed is read once and shared with the
latest-three order. Not Word counts' own numbers: those are the workspace's, by person, and a sealed component reaches
another only through a contract (0426); a project's are everyone's, by folder. The figures are asked for again as the
project changes, no more than once in five seconds while someone types.

The chart is drawn by hand (an SVG, no library in the page's shared modules): one series, so no legend, its title naming
it; a recessive grid of three steps at round numbers; the accent's colour.

## Quick start

> The owner (2026-12-10): *"At the very top, I'd like to create two "quick start" widgets. The first is a quick way to
> create new observations. It should be a simple text field. Filling it and pressing enter creates a new observation,
> with that as its title. Fill in the khaani-date with the current date per the users system."*

> The owner (2026-12-10), of the figures under the quick starts: *"Move this row above the quick entry."*

At the dashboard's top, under its figures (the tiles first, since the owner moved them up), a row of quick starts, each a thing begun in one line, side by side where
there is room. The first, **New observation**: a field; its words and Enter make an observation of that title in the
project's observations, and open it to be written, as ＋ at the kind does. The field is emptied once it is made, and keeps
its words where it is not.

Every new observation is dated, whichever way it is made (quick start, ＋, a step): its header's **`khaani-date`**, the
day it is on the writer's computer, sent by the page (`date` in `POST new`, a day as `2026-12-10`), not the host's, which
may be a server in another time zone. Written by the host as the header's other fields are; read back as any day in a
header is, for the latest-first order and a kind page's Date. Only a new one: an observation already written is not
dated after the fact, nor other kinds (a memo is dated by its history).

> The owner (2026-12-10): *"The second widget is for starting a new reading response. It should sit immediately below
> the observation widget. This creates a new reading response. While the user types, it should filter a list pulled
> from the users library. If there's no match, that's fine, just create a new document. If there is a new match, link
> it to that library entry and, if relevant, create a new linked note."*

The second, **New reading response**, under the first (the quick starts now one under another). What is typed (two
letters or more) finds items of the person's reference libraries, every one switched on, through the Library's
`library.references` service (Khaani uses it where the Library is in use; a plain field where it is not): eight at
most, listed under the field, each its title, authors, year and library. **Enter alone makes a reading response of the
typed title**, reading nothing yet (its next step says so). An item is linked only where it is chosen (↓ ↑ and Enter, or
clicked), not the best match taken by itself: a search by a few words finds items the writer did not mean, and a link
made by mistake is worse than none. Chosen, the reading response is made from it: its title the item's, its `source:`
the item's address (`http://zotero.org/users/…/items/…`, which never changes), shown on its card and its kind's page as
the item's authors, year and title. Then, *if relevant*: where the library lets Kuraa add notes (the person's key may
write), a new note on the item, made from the reading response and linked to it (the Library's **New note from this
document**, `newNote`: the two kept in step both ways, 0177 step 3); where it may not, the reading response stands, and
a notice says why no note was added. (*Extended* by [0600](0600-a-khaani-projects-zotero-group.md):
a project may name one library, a Zotero group, whose items alone are then found and linked here.)

## Steps to come

2. *(Built above.)* Still to come of it: a map's Observations offered from the passages coded with its code, in its
   categories.
3. **Reading responses from Zotero and PDFs.** *(Begun: a reading response from an item of the person's library, its
   note linked; Quick start, above.)* A reading response made from a Zotero item or its notes (References'
   Zotero library, 0251), the item kept linked; one from a PDF in the workspace, the PDF kept linked as it moves; a
   literature memo's bibliographic entries (citation keys) shown with it.
4. **A sidebar of the method's own** (the owner: *"may also require a specialized sidebar format"*): the six kinds and
   their next steps beside the page, for a document open as for the project.
5. **Observation data's own shape**: what an observational engagement records (when, where, who), as the owner's
   teaching settles it. Begun in [0598](0598-an-observations-date-and-location.md): `khaani-date:` (a day, a time of day
   if wanted) and `khaani-location:`, neither needed, shown under the kind.

**The six kinds' mandatory structure** (a field memo's Observation, a concept map's three sections and its
Observations of links with comments) is to be said as shapes, [0586](0586-shapes.md): Khaani's six kinds are
its first, and Khaani reads concept maps through its checker from its step 1. Observation data's shape (5) will be
one too.
  *Partly built in [0598](0598-an-observations-date-and-location.md); left: who was there, and the rest as the owner
  settles it.*

## Why

The owner's method is a workflow, so the component's first view is one of what to do next, and its documents carry
what each was written from: without those links, "what comes next" cannot be known. Building on what Kuraa has (a
header field, a link by id, a folder made one by a file, a folder's view) keeps every document an ordinary document,
readable, exportable and editable everywhere else in the app.
