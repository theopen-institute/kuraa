---
status: done
area: formats
---
# 0194 · Importing from Notion

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0200](0200-notion-markdown-and-csv.md), [0439](0439-text-colour-and-alignment-by-named-classes.md), [0957](0957-notion-dates-day-or-month-first.md), [1106](1106-small-open-items-the-easy-ones.md), [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) and [1167](1167-formats-and-files-closed-video-sheets-pages-and-versions.md).
<!-- /made -->

*Since [0200](0200-notion-markdown-and-csv.md):* a Markdown & CSV export is imported too, no longer
refused, each database column's kind guessed from its values.

**Status: built.** A Notion export (HTML) becomes a folder of the workspace through **Import…**, as a
Word document or a Scrivener project does ([0116](0116-importing.md)):

- its pages become documents;
- a page with pages in it becomes a folder with its own text ([0147](0147-documents-in-documents.md));
- its databases become document sets ([0142](0142-document-sets.md)), each property a column of its kind;
- the links between its pages become links by a permanent id ([0182](0182-links-between-documents.md)).

It is a component of its own, `@kuraa/import-notion` (on by default), built on Import. Import offers
two extension points for it ([0146](0146-components-own-extension-points.md)), so any component may
bring a kind of thing to import.

The owner: *"Create an import component for notion exports."*

## What is decided

### Import's two extension points

Import offers a point on each half, from its `/contract` (`@kuraa/import/contract`), which now also
holds the plan's types (`PlannedFolder`, `PlannedDocument`, `PlannedFile`):

- **`import.sources`**, on the page (`ImportSource`). Import's dialog shows each source what was
  dropped or chosen: a folder's files, a .zip's (unpacked), or one file. A source answers whether
  it is one of its own, and if so which files to send and a name to start from. It may instead
  answer with why it cannot be imported as it is (`{ problem }`), which the dialog shows.
  - A source also gives its words for the dialog: what one is called (*a Notion export*), a sentence
    on what one becomes, how to give one, and the extensions its file chooser takes.
  - The sources are asked after a Scrivener project is looked for. For a single file, they are asked
    before Word is, since a source may know an .html of its own.
- **`import.plans`**, on the host (`ImportPlanner`). Given the files sent, a planner plans the folder
  (`plan({ files, name, convert })` → `{ ok, folder, left }` or `{ ok: false, message }`).
  - It is given the host's `convert` (pandoc, 0116).
  - Import then names, writes and adds the folder at once, as for its own kinds (`writePlan`,
    `create`).
  - The page names the source by its component's id (`kind: 'source', source: 'import-notion'`).
    The host half's planner of that id plans it, or the import is refused, saying the component is
    not on.

The plan grew three things, for Notion and any later source:

- **A folder's own text** (`PlannedFolder.text`), written as its `index.md` (0147) and kept out of
  its order.
- **A folder's own Kuraa files** (`PlannedFolder.own`): names beginning `.kuraa-`, never its order or
  Compile's file. A set's `.kuraa-set.yml` is one.
- **A document's other header fields** (`PlannedDocument.header`), after its title and details:
  `document-id`, a set's properties.

Files a document shows are counted as images only if they are images. Others (a PDF attached to a
page) are counted with the other files.

### Notion's HTML, not its Markdown & CSV

Notion exports as Markdown & CSV (its default), HTML or PDF.

- **The HTML says what kind each database property is.** A row of a page's `table.properties` is
  `tr.property-row-<kind>`: checkbox, number, select, status, multi_select, date, created_time,
  relation, person, file, url and so on.
- **The Markdown & CSV export does not.** It writes every value as text (`Done: Yes`), so a set's
  columns could only be guessed from their values.

Obsidian's importer reads the HTML for the same reason, and its parser was read to learn the format.
A Markdown & CSV export is recognised (`.md` and `.csv` files named with an id) and refused. The
dialog says to export again as HTML, and where in Notion.

### The export as Notion writes it

- **Files.** Each page is a file named by its title and its id, 32 hex digits
  (`Plans 1a2b…7f.html`). What is in a page is in a folder beside it, named as the page is without
  `.html`: its subpages, its databases and the files it shows.
- **Databases.** A database is a page whose own folder holds its rows, the pages its
  `table.collection-content` lists. A database inline in a page has no page of its own, only its
  folder.
- **Large exports.** A whole workspace's export may sit in a folder `Export-<uuid>/`, which is passed
  over. A large one comes as a .zip of .zips (`Export-<uuid>-Part-1.zip`), each unpacked in the page.
- **Left behind.** The workspace's list of pages (`index.html`) and a Mac's leavings are not sent.

### What each thing becomes

- **A page:** a document. Its title is its HTML's `<title>`, which Notion does not shorten as it
  does file names. Its text is its `div.page-body`, converted by the host's pandoc. Its description,
  where it has one, comes first.
- **A page with pages in it:** a folder with its text as `index.md`, whose title and id it keeps
  even where it says nothing more. Its pages, folders and databases come in the order the page first
  links to them, then by title.
- **A database:** a folder made a document set. Its rows are in the order its table lists them.
  - **Rows.** Each row is a document whose header holds its properties.
  - **Columns.** The set's columns are its properties, in the order first met, each a header field
    named from the property (`Due date` → `due-date`). A field that would mean something else to
    Kuraa is given a prefix (`title` → `notion-title`; also `body`, `document-id`, `synopsis`,
    `label`, `keywords`, `bibliography`, `references`, `lang`).
  - **Kinds.** Each column's kind follows Notion's:

    | Notion | Column |
    |---|---|
    | checkbox | checkbox, unchecked by default, only a checked one written |
    | number, ID | number, unless a value is not a number |
    | select, status | select, its options the values in use |
    | multi-select | tags |
    | date, created time, last edited time | date (YYYY-MM-DD), unless a value is a range or not a date |
    | the rest (text, URL, person, relation, formula…) | text |

    Notion's *Status* is a select named `status`, which is also the details' status (0094).
  - **Values.** A relation is the titles it links to. A file property's files come with the row,
    linked at its text's end.
  - **Rows with pages in them** become folders, which a set's list does not show (0142: a set's
    documents are those directly in it). The result says how many.
- **A link to a page:** `[words](doc:<id>)`. Each page is given its permanent id as it is made, in
  its header. This includes a link to a page in Notion itself (`notion.so`, `notion.site`,
  `notion.com`) where the export has that page.
  - A link to a database keeps only its words, the database being a folder.
  - Links elsewhere stay as they are.
- **Images and files a page shows:** kept in its document's own files folder (0109), as Import keeps
  a Word document's.

**What a body becomes.** Pandoc reads most of Notion's HTML as it is. Before it does, Notion's own
blocks are made plain HTML:

- callouts become quotes beginning with their icon;
- to-dos become ☒ and ☐, which pandoc writes as a task list;
- bookmarks become links by their title;
- a list Notion writes an item at a time becomes one list;
- only background highlights are kept, as highlights;
- code keeps its language;
- columns, indents and synced blocks are unwrapped;
- Notion's ids and classes are taken away, which pandoc would otherwise keep as attributes;
- databases' tables and the table of contents are left out.

Two things pandoc cannot read are held as tokens and put back as Markdown after: math (KaTeX's TeX,
as `$…$` and `$$…$$`), and images, which pandoc cannot open where it runs. Pages are converted a batch
at a time (up to 250 pages or 4 MB of HTML), each page alone where its batch fails. A page that
cannot be converted at all keeps its words without their formatting, and the result says so.

**Said and left:** files no page shows or links to.

### Not yet

- PDF exports. (Markdown & CSV ones: since [0200](0200-notion-markdown-and-csv.md).) *Known limit.*
- Toggles keep their contents but not their folding: a toggle's title is a paragraph. *Known limit.*
- Text colours, page icons and covers, comments, and Notion's database views (only a list is made).
  Partly built in [1106](1106-small-open-items-the-easy-ones.md): a page's icon; left: the rest.
  *Partly built in [0439](0439-text-colour-and-alignment-by-named-classes.md); left: all but text colours.*
  *Partly built in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md); left: comments, and database views.* *Database views: decided against in [1167](1167-formats-and-files-closed-video-sheets-pages-and-versions.md); left: comments, which an export can
  include, to be read once there is such an export to read.*
- A relation as links rather than titles, and people as more than names. *Done in [1167](1167-formats-and-files-closed-video-sheets-pages-and-versions.md); people stay names.*
- Dates written day first (`05/01/2024`) are read month first, as JavaScript reads them. *Done in [0957](0957-notion-dates-day-or-month-first.md).*
