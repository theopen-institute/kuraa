# Kuraa

A git-backed editor for collections of Pandoc markdown and R Markdown files, and the source files
around them (R, Python, YAML, BibTeX, LaTeX and more), with live co-editing. PDFs in the workspace are
shown as they are.

The files in git are the source of truth. A host process holds the working tree, relays live edits
between clients (Yjs over Hocuspocus), writes them back to the files, commits them with everyone
who edited as a co-author, and merges changes made outside the app into the live session. Every
page of a workspace is told when its files change, whatever it shows, through a change feed beside
the rooms ([0204](docs/decisions/0204-a-change-feed-for-every-page.md)). A workspace stays an
ordinary git repository that works with git, RStudio or any text editor.

This is the phase 0–1 prototype from the design doc. Deviations from that spec are recorded in
[docs/decisions/](docs/decisions/).

## Requirements

- Node 24 or later, and pnpm (`corepack enable pnpm`)
- git, for the tests (they check what the host wrote with git itself); for the host, optional: it uses it, where it is
  installed, for what the program does better (serving `/git`, tidying, remotes with your own sign-in, GPG signing:
  [0248](docs/decisions/0248-libgit2-the-core-git-beside-it-on-servers.md))
- pandoc, optional: the format oracle tests skip with a warning without it

```sh
pnpm install
```

`pnpm install` also fetches the pandoc (its WebAssembly build) and Typst's fonts that Markdown is
rendered with, once per computer, into your cache folder (`node scripts/fetch-render-tools.mjs`
again if it was offline); Typst's own WebAssembly build is a dependency
([decisions 0107](docs/decisions/0107-rendering-without-podman.md),
[0113](docs/decisions/0113-typst-sealed-in-webassembly.md)).

It puts libgit2 in place too, the host's git: the build of es-git with Kuraa's additions that
`packages/git-native/build/sources.json` pins, as a release carries it, checked against its checksum
(`node packages/git-native/build/use-pin.mjs` again if it was offline;
[0346](docs/decisions/0346-libgit2-the-hosts-only-git.md)). Where `es-git.patch` has changed since the pin,
build it instead: `node packages/git-native/build/build-es-git.mjs` (Rust and a C compiler, about a minute).

## Run a host

Build the web client once, then start the host:

```sh
pnpm web:build
pnpm host --static apps/web/dist                       # your workspaces, as the desktop app
pnpm host --dir ~/research/notes --static apps/web/dist   # one folder, and nothing else
```

With neither `--dir` nor `--workspaces`, `pnpm host` serves **your workspaces**, just as the desktop
app does: new ones go in the folder Settings names (`~/Kuraa Workspaces` at first: never Documents, which iCloud often keeps, 0103), its list and its
settings are kept with the app's data (`settings.json` and `host-workspaces.json`, or beside the file
`--settings` names), so choosing another folder for new workspaces keeps the list. `--workspaces
<folder>` names that folder instead (its list kept in it), and wins over Settings. `--dir` serves
exactly one folder, a git working tree (`--init` makes it one), and nothing can be added from the
app. Either way it is the same kind of host, a hub
([decision 0030](docs/decisions/0030-one-kind-of-server.md)).

The host prints its URL, the access token, a link that opens the client with the token filled
in, and for `--dir` a `git clone` command. Run as a service (`kuraa-host install --service`), it
leaves the token out, as its output is a log file.

**Whoever has the access code of a host listening only on this computer is its owner**, as the
person using the desktop app is ([decision 0047](docs/decisions/0047-browser-equals-desktop.md)):
in a browser too they have **Settings…**, **Open a folder…** (any folder on the computer, chosen
in the page), their identity and the personal backup. That is the default (`--host 127.0.0.1`). With
`--host` naming a network address, those are off, and the app says why; invites and devices stay,
for the workspace's admins ([0066](docs/decisions/0066-permissions-without-a-centre.md)). A server
for many people will need a design of its own.

Every setting below is in **Settings** (This computer’s host), in a browser and in the desktop app alike, so nobody
needs a flag; a flag given at start wins over its setting for as long as the host runs, and
Settings says so. The last column says where. What stays on the command line, and why, is in
[decision 0047](docs/decisions/0047-browser-equals-desktop.md).

| Option | Default | Notes | In the app |
| --- | --- | --- | --- |
| `--port` | `4321` | — | Command line only: how the server is reached |
| `--host` | `127.0.0.1` | Use `0.0.0.0` to let collaborators on your network connect (Settings, opening folders and your identity are then off) | Command line only (as `--port`) |
| `--token` | random | Or set `KURAA_TOKEN` | Command line only (as `--port`) |
| `--static` | none | The built web client to serve | Command line only (as `--port`) |
| `--allow-origin` | none | A page served elsewhere that may use the server (its origin, e.g. `https://notes.example.org`); repeatable. The server's own page, `pnpm dev` and the desktop app need none | Command line only (as `--port`) |
| `--dir` | off | Serve this one folder, and nothing else | Command line only; **Open a folder…** adds one to your workspaces |
| `--settings` | `settings.json` in your app data folder | Where Settings are kept | Command line only |
| `--workspaces` | Settings, else `~/Kuraa Workspaces` | Where new workspaces go (their list kept in it). See below | Settings: New workspaces |
| `--bootstrap` | Hyperswarm's | DHT nodes for finding devices (`host:port`), for a private network | Settings: Other computers › Advanced |
| `--relay` | none | Relays to connect through when computers cannot connect directly, by key (`pnpm host relay` runs one) | Settings: Other computers › Advanced |
| `--peer-port`, `--public-address` | none (`kuraa-host server`: 5872) | A server's: take devices' connections over TCP on this port, and where they reach it (`host` or `host:port`), for networks that block UDP; told to members and put in invite links | Command line only |
| `--dht-port`, `--no-serve-dht` | any (`kuraa-host server`: 5872), serving | A server's: its DHT node on a fixed port, for members to start from; never serving the public DHT | Command line only |
| `--flush-ms`, `--commit-ms` | 2000, 30000 | Write to disk after this long idle; commit after this long idle | Settings: Saving › Advanced (in seconds) |
| `--engine` | `r` | Which engines run code: `--engine r`, or `--engine none`. See below | Settings: Run R code |
| `--env` | the only one loaded | Where code runs, by environment: `--env podman` | Settings: Where code runs (shown when there is a choice) |
| `--memory` | `4g` | The most memory a code session's container may use | Settings: Running code › Advanced |
| `--cpus` | `2` | How many CPUs a code session's container may use (fractions allowed: `0.5`) | Settings: Running code › Advanced |
| `--disk` | `2g` | The most a code session may write (its scratch folder and `/tmp`); past it, the session is stopped | Settings: Running code › Advanced |
| `--max-sessions` | `8` | The most code sessions at once (one for each document that runs code). Past it, the one unused longest is stopped for the next; when all are busy, a run for another document is refused, saying so | Command line only, for now |
| `--r-image` | the default | Further base images a workspace may name for R in `.kuraa/run.json` (repeatable) | Settings: Running code › Advanced |
| `--format`, `--feature` | — | Taken and passed over, saying so: every format and feature a host has is on, each workspace turning on the features it uses in Settings › Components ([decision 0201](docs/decisions/0201-settings-the-hosts-the-workspaces-and-yours.md)) | — |
| `--allow-write`, `--allow-network` | off | Let a workspace ask for write access to itself, or for the network | Settings: Running code › Advanced |
| `--allow-installs` | on | Let people install packages and download tools such as TeX (`--no-allow-installs` to refuse) | Settings: Running code |
| `--data-dir` | your app data folder | Where package versions and tools are stored, shared by workspaces (an empty folder, or one already used for them) | Settings: Running code › Advanced |
| `--podman` | found on the `PATH` or where the installers put it | The Podman program to run containers with; or set `KURAA_PODMAN` | Command line only: it names a program run with your rights |
| `--component` | none | Load a component by path or package name: a package (or a folder laid out as one) whose `package.json` has a `kuraa` manifest: a feature, a format, run components, a theme, a language pack, or several | Command line only: code run with your rights |
| `--without-components` | off | Start without components from elsewhere: neither those named with `--component` nor those in the Components folder (`components/` beside the settings, or in the desktop app's data), whose components are otherwise loaded as it starts, one that fails listed in Settings › Components rather than stopping it | Command line only |
| `--allow-unsandboxed` | off | Allow an environment that is not sandboxed (none ships) | Command line only: code run with your rights |

`--allow-invites`, `--manage-online` and `--manage-person` are gone: invites are always on, and the
personal backup and your identity follow from where the host listens.

Everyone who has the URL and token can edit. The first time, the app welcomes each person and asks
what to call them, with an email (for co-author credit) and a cursor colour; the menu's **You**
section changes them. In the app the URL and token are the **host address** and **access code**.

## Settings

**Settings…** in the menu's **You** section, or ⌥⌘, (Ctrl+Alt+,; ⌘, is the menu's own), opens
one window in a browser and in the desktop app (where it is also in the app menu on a Mac, and
in File elsewhere), in two parts ([0060](docs/decisions/0060-one-settings-window.md)). **You**:
your name, email and cursor colour, kept on this device (not synced) and saved as each is changed; your key
on this computer; and, where the app does not run the host itself, the host address and access
code. **This computer’s host**, wherever the host listens only on this computer: in view, the kinds of
documents that are on, running R code (and whether Podman is ready for it),
whether documents may install packages and download tools, and where new workspaces go. Under
**Advanced**: the starting points for finding other computers on a private network, the limits on each
document's code (memory, CPUs, disk), what a workspace may ask for (writing to its own folder, the
network), base images R may use, where packages and tools are kept, and how soon edits are written
and versions saved. A value that is wrong is refused, saying what. Saving reopens every workspace
with them, committing pending edits first, at the same address and access code, and the page reloads.
A flag given at start wins over its setting, and the window says so. The desktop app keeps them in
`preferences.json` with its data, `pnpm host` in `settings.json`, `pnpm dev` in
`.dev-workspaces/settings.json` ([decision 0047](docs/decisions/0047-browser-equals-desktop.md)).

The editor has no toolbar: type markdown (`**bold**`, `## `, ```` ```{r} ````, `[text](url)` and
so on) and it is formatted as you type; Backspace straight afterwards undoes the conversion. The
full list is in [decision 0008](docs/decisions/0008-markdown-cues.md). Citations are typed as
Pandoc writes them (`[@smith2020, p. 3]`, `@smith2020`); typing `@` offers the keys of the
bibliography the header names, and citations show as "Smith 2020", a key the bibliography lacks
marked. With your Zotero API key added under Settings › Components › Reference libraries, `@`
offers your libraries too (*From Zotero*; switch off any you do not cite from): taking an item copies its entry into the
workspace's own bibliography, `.kuraa/references.json`, which every document reads (Kuraa gives it to Pandoc before
any the header names; to render by hand, add `--bibliography .kuraa/references.json`) and no header names
([decision 0195](docs/decisions/0195-the-workspaces-own-bibliography.md)), so everyone renders the document
with or without Zotero; the key stays on your computer. The sidebar's **Library** (in the workspace's menu) browses them (collections;
an item clicked shows it whole in the main area, its details, abstract, notes and files, its PDF beside them
([decision 0179](docs/decisions/0179-an-item-whole-in-the-main-area.md)); **Cite** or dragging, **Open in Zotero**, an item's notes read, edited in
place in a window (in Zotero only), copied into the workspace or linked into it, the open document linked to
a note, a new note made from the document open) and offers to update cited
entries that have changed in Zotero. A document linked to a note (`kuraa-zotero-note:` in its header, [0207](docs/decisions/0207-metadata-across-formats-and-kuraas-own-fields.md)) is kept in
step with it both ways by the computer that linked it: changes in Zotero merged in, committed changes sent
back only from the version last in step, never what a note cannot hold
([decision 0177](docs/decisions/0177-reference-libraries.md)). With your reMarkable paired under
Settings › Components › Devices (a one-time code from my.remarkable.com; the pairing stays on your
computer), Export and Compile offer **Send to reMarkable**: the document rendered as a PDF and added to
`Kuraa/<workspace>/` on the tablet, named by its title and when, saying in the PDF where it came from;
Kuraa adds only to that folder, and nothing of the tablet comes into the workspace. What you highlight
there is shown to you alone, underlined in the document and listed in the Comments panel (*From your
reMarkable*), and so is what you write by hand, its drawing beside the words it is on or next to;
**Keep** makes one a highlight, or a comment with the drawing, of yours, which others see. The Comments
panel's **Send to reMarkable with comments** sends the document with its comments drawn in, and
**Import…** brings in a notebook you put in the Kuraa folder on the tablet, as a document. **Devices**, in
the workspace's menu, shows what was sent from the workspace with the marks not kept yet, the notebooks to
bring in, and the tablet's whole library: a PDF or a notebook opened from it is read from the tablet, in a
tab of its own, and never put in the workspace
([decision 0181](docs/decisions/0181-devices.md)). In a browser signed in to a server, you pair it in
your seat there, the pairing kept on the server, which can read it (a server's operator can turn this
off: `--no-seat-devices`; [decision 0385](docs/decisions/0385-a-seat-keeps-its-persons-devices.md)). Paste or drop an image to keep it with the document, in its own folder (`report.md.files/`,
not shown in the file list, renamed, moved and deleted with it, references following): a dialog shows
how large it is, lets you make it smaller, and says what it removes from the file, such as where a photo
was taken ([decisions 0108](docs/decisions/0108-images-in-git.md), [0109](docs/decisions/0109-a-documents-own-files.md)).
Select an image to drag its sides narrower or wider and, alone on its line, place it left, centred or
right from the bar above it; drag an image or selected text to the side of a paragraph to put them in
columns, and drag the gap between columns to share the line. The file keeps them as Pandoc and Quarto
write them (`{width=60% fig-align=right}`, `:::: columns`), typed that way too, and every export
follows them ([decision 0130](docs/decisions/0130-images-sized-and-placed-and-columns.md)); `| a | b |` then Enter
makes a table (Tab between cells, right-click for rows and columns; **Insert table** in the menu);
`$$` then Enter starts display math. ⌘F finds and replaces, ⌥⌘O shows the outline, and F8 goes to
the next conflict; clicking a file's conflict count opens it at the first
([decision 0040](docs/decisions/0040-writing-in-the-editor.md)). An empty document says how to start,
and ⌘/ (Ctrl+/), the menu, or the desktop app's Help menu lists everything that can be typed and
pressed, from the same tables the editor binds its keys from
([decision 0044](docs/decisions/0044-polish.md)).

The sidebar, the file tree in it, Preview, Search, the Outline and **Running code** (the code session
in the document's ⋯ menu, and **Packages…**) are **components**, each a feature
on by default that a workspace can turn off (Settings › Components, in the Workspace column): the core draws no
navigation, only what is done to files, and with no layout on, a menu at the upper left (the
workspaces, **New file**, **Files…** and **Settings…**:
[decisions 0087](docs/decisions/0087-navigation-is-made-of-components.md),
[0089](docs/decisions/0089-preview-search-and-outline-are-components.md),
[0092](docs/decisions/0092-running-code-is-a-component.md)). A component's keys are said once and bound
by the core, which refuses keys something else has ([0091](docs/decisions/0091-the-feature-runtime-commands-and-places.md)).
A component may offer **extension points** of its own for others to build on, and Settings › Components
says under each what it needs, what it adds to and what adds to it; components use each other's code only
through a `/contract` entry ([0146](docs/decisions/0146-components-own-extension-points.md)).

Any folder can be **arranged by hand**: drag a file or folder between two rows of the file tree (a line
shows where it lands), or move it with **Alt+↑** and **Alt+↓**. The order is kept in a plain
`.kuraa-order` file in the folder (one name per line), which moves with it. Anything new in an arranged
folder (made, dropped, imported or moved there) goes at its top and stays there until you move it; whatever
the order does not name is shown first, by name ([0306](docs/decisions/0306-whats-new-in-an-arranged-folder-goes-at-the-top.md)).
**Sort by name** on the folder's menu forgets the order. **Compile…** on any folder's
menu makes one book of its folders and documents, in that order (Word, PDF, HTML or EPUB, rendered as documents are,
where code runs): folders' names and documents' titles become headings, one level deeper for each folder
down. The Compile panel lists the folder's contents in that order, each at its heading's level: untick a document or folder to leave it out (it shows faded in the file tree), or untick a folder's **Heading** when it only organises. Untick a folder's **Titles** for scenes that run on under its heading, with what you put **Between documents without titles** (`#`, or `* * *` for a line) between them. The book has a subtitle and author for its title page, a table of contents, **Numbering** (*Chapter 1: …*, or every heading 1, 1.1, …), a Word template for a Word book and a cover for an EPUB (files in the workspace). These choices and the book's title are kept in
a `.kuraa-compile.yml` in each folder ([0093](docs/decisions/0093-order-and-compile-over-folders.md), [0106](docs/decisions/0106-a-books-own-settings-and-epub.md)).

**Import…** on a folder's menu (or the top level's: ▾ beside ＋) makes a Word document (or
OpenDocument, RTF, EPUB, HTML) or a Scrivener project (2 or 3, its folder or a .zip of it) a folder
of documents, converted by the built-in pandoc. A Word document gets a document for each chapter (or
section), its comments as comments on the words they were on, its tracked changes accepted
([0199](docs/decisions/0199-word-comments-imported.md)), and back out: the Comments panel's **Export to Word with
comments** saves a document as Word with its comments as Word's own, each on its words
([0216](docs/decisions/0216-comments-exported-to-word.md)); a Scrivener project its binder's folders and documents in order, with each one's synopsis,
label, status and keywords, what goes in its book and its title, author and target for Compile, its
research files, its notes and project notes in a Notes folder, its comments as comments (on the
words they were on) and its linked footnotes as footnotes ([0116](docs/decisions/0116-importing.md)).
A Notion export (as HTML, or Markdown & CSV; its .zip or its folder) gets its pages as documents, a page with
pages in it as a folder with its own text, each database as a document set whose columns are its
properties (their kinds guessed from a Markdown & CSV export's values), and the links between its pages kept ([0194](docs/decisions/0194-importing-from-notion.md), [0200](docs/decisions/0200-notion-markdown-and-csv.md)).
An Obsidian vault (or any folder of Markdown notes; its folder or a .zip of it) comes as it is, each
note keeping its properties, its `[[links]]` made links that follow the note, its embedded images
among its own files, and its callouts, highlights and comments in pandoc's Markdown
([0197](docs/decisions/0197-importing-from-obsidian.md)). Other components may bring kinds of their own to Import (`@kuraa/import/contract`).

**Composition mode** (⌥⌘P, or the document's ⋯ menu) shows the page alone, full screen, until Escape:
with typewriter scrolling, the document's words and target at the foot of the page, and the other
paragraphs faded, as you choose in Settings › Components › Composition mode
([0120](docs/decisions/0120-composition-mode.md)).

**Read Aloud** (⌥⌘R, or the document's ⋯ menu) reads the document from the cursor, the sentence being said
shaded and each word marked as it is said; again pauses. A click on a word while reading goes there, and the
player at the foot of the page steps a sentence back or forward and sets the speed and the voice. The desktop app
reads with the Mac's own voices (the premium and enhanced ones you have installed in System Settings ›
Accessibility › Spoken Content), a browser with its own. **Kokoro**'s natural voices read on this computer,
nothing sent away: the player offers them while it reads (a download of 200 MB, kept once per computer and listed
with the tools in Settings › Components), and once they are here they come first for English; in French, Spanish,
Italian, Brazilian Portuguese or Hindi it offers Kokoro's voices for those (24 MB more, pronounced by espeak-ng,
fetched on its own). **ElevenLabs**' and **Speechify**'s voices read with your own key, added under Settings › Components › Voices;
what is read is sent to the service, so the player asks first, for each workspace, saying what the service says it does with it.
A PDF is read from a passage you select in it (**Read
Aloud** beside the selection), less its running heads, page numbers, footnotes, captions, equations, references and
numeric citations ([0254](docs/decisions/0254-read-aloud-and-voices.md)).

The open document's **words** are at the foot of its ⋯ menu, below when it was saved: `Word count: 1,234 (Total today: +312)`, the total your net words today in every document; clicking it
opens a panel to set a target for the document (kept in its header as
`target-words`) and one for a day (yours, on this device), and to see everyone's words today and
yours for the last seven days. Words by day come from the workspace's history: every save but merges
counts on the day it was made, for everyone it names, on whichever device. Compile shows each document's words, the
book's total, and a target for the book ([0094](docs/decisions/0094-word-counts-and-document-details.md)).

The **inspector** (**Inspector** in the ⋯ menu, or ⌥⇧⌘I) is a column beside the document that stays open as
documents are opened, and after a reload, until it is closed. Its sections come from components: a
**synopsis**, **label**, **status** and **keywords** (tags, each in its colour), kept in the document's header
(`synopsis`, `label`, `status`, `keywords`), a label's colour by the document in the file tree; the
workspace's own **fields** (a checkbox, text, number, date, choice or tags, set in Settings › Components ›
Document details, a default shown faint until set); a set's columns, for a document in a set; its **words**
and target; **notes**, a document of their own kept with it (`chapter.md.files/notes.md`), edited there by
everyone at once; **bookmarks** to documents (by their id: they never break) and web pages, the document's in
its header and the workspace's in `.kuraa-bookmarks.yml`; when it was made and last changed; and the
workspace's notes (`.kuraa-notes.md`) ([0210](docs/decisions/0210-the-inspector.md)).

A document can have **documents in it**, and a folder a text of its own: both are a folder with its text in it, as
`index.md`, shown in the file tree as one row by its text's title, opening its text, the documents in it beneath; Compile
heads the folder by that title, its text first. **New document inside** (a document's menu in the file tree) and
dropping a document onto another's row put documents in it; **Add text to this folder** gives a folder its text. **Split
at cursor** (⌥⇧⌘K) puts what follows the cursor in a new document after this one, titled by a selection or the heading
it begins with, its footnotes, label, status and keywords with it; **Merge with next document** (a document's menu in the
file tree, or **Join** at the seam between two documents in the Text view) adds the next one's text at the end and
deletes it ([0147](docs/decisions/0147-documents-in-documents.md), [0192](docs/decisions/0192-one-page-tabs-and-beside.md)).

**Templates** are documents to start new ones from. Right-click a folder for **Use as templates folder**: its documents,
and those in folders inside it, are templates (a pages icon marks it; it is kept in the folder's `.kuraa-templates.yml`).
**New from template…** on a folder's menu, or ＋'s, lists them: choose one and give the new document a title, and it is
made with the template's text and its label, status and keywords. **Save as template** on a document's menu copies it
into the templates folder, making a `Templates` folder where there is none. **Template for new documents…** on a folder's menu
chooses one for the folder: a new document made there (＋ with the folder shown) begins with its text, the title left for you
to type, and nothing is saved until you type ([0211](docs/decisions/0211-templates.md)).

Beside a folder's **Corkboard** and **Outline** is its **Text**: all the documents in it, all through it, one after
another as one text, each written in where it stands (its own file, its own room); ↓ at the end of one goes on into the
next, ↑ from a title back into the one before, and ↗ opens one on its own ([0148](docs/decisions/0148-a-folder-as-one-text.md)).
Choose files in the file tree (Shift-click or Shift+↑/↓ for a range, ⇧⌘-click, Shift+Ctrl-click elsewhere, for one more
or one less) and two or more show together as one text, a folder chosen with all in it ([0150](docs/decisions/0150-files-chosen-together.md)).

The main area is **one page**: a click (in the file tree, on a card, a search's result, a link) opens a document in its
place, and **‹** at its top left (⌃⌘←, Alt+← elsewhere, or a mouse's back button) goes back, where you were in it.
**⌘-click** (Ctrl-click) opens it in a **tab** of its own, the tabs drawn while there are several; **⌥-click** (Alt-click),
or **Open beside** on a document's menu, opens it in a **pane beside**, two side by side at most; ⌘' (Ctrl+') opens or
closes the pane beside. Drag tabs, or documents from the file tree, into a pane, or to a side of the only one for a pane
beside it; drag the divider between them. The pane you are in is the open document's: its ⋯ menu (how it is seen, its
panels under Show, what to do with it), the panels, the word count and composition mode follow it. Your panes, tabs and
where you were in each are kept in this browser, for each workspace ([0178](docs/decisions/0178-panes-and-tabs.md),
[0192](docs/decisions/0192-one-page-tabs-and-beside.md)). In **Go to file** (⌘P), `>` (or ⇧⌘P) lists every command by
name, with its keys.

Click a folder's name for its **Corkboard** or its **Outline** (whichever was shown last), shown
where a document is; its icon opens and closes it (the folders above it head the view: click one, or the workspace, to show it). Both show what is in the folder, in the file
tree's order, as index cards (each document's title, synopsis, label, status and words) or as rows
(the synopsis a second line under each). Write a synopsis on a card, or a synopsis, label, status or target in a row,
and it goes into the document's header, open or not; drag a card or a row to arrange the folder, or
press **Alt+↑** or **Alt+↓** with its title focused (the file tree follows). A folder's card opens that folder; a document's title opens the document
([0096](docs/decisions/0096-corkboard-and-outline.md)).

A **document set** is a folder whose documents are seen as one: right-click a folder for **Make a
document set** (the top level's menu makes a new one, by name). Clicked, it shows as a **List**: a row
for each of its documents, with its title, its text below, and the set's columns, each a field of the
documents' headers (a checkbox, text, a number, a date, a choice, tags), with a default for a document
without it. A new set has no columns: choose them (a to-do list, say, is a set with a checkbox column
whose default is unchecked). A default is shown faint and never written; a value is written into the document's
header only when someone sets it in the list (× clears it, back to the default). **Columns** adds,
names, arranges and takes away columns (taking one away leaves every document's field as it is; the fields
the documents have that the set does not show are offered to add), **Filter** shows only the documents
every condition holds for, and a column's heading sorts by it. The set is kept in the folder's
`.kuraa-set.yml`, plain YAML for everyone in the workspace
([0142](docs/decisions/0142-document-sets.md)).

The sidebar's header has the workspace's name and, at its right, **＋**, with ▾ beside it for a new file of
another kind or a new folder ([decision 0156](docs/decisions/0156-the-sidebars-header.md)). The workspace's name opens
the menu of workspaces, and below them the other views: the Library and Devices, and what other components add. Below
the header are the files (⇧⌘E), with a quiet bar above them and a magnifier at its right for Search (⇧⌘F); ‹ in the bar
goes back to the files from Search or another view. At the sidebar's foot, the button at its left puts it away (as ⌘\
does), and brings it back from the same corner; ⚙ at its right opens Settings
([0190](docs/decisions/0190-the-sidebar-without-its-strip.md)).
Below it, the workspace folder; right-click the space below the files for a new file or folder, or a folder for one inside it. Documents (Markdown and R Markdown) are listed by their **title**;
text and source files by filename, each with a small icon its type defines (a page, code, data,
settings, a bibliography, …: [decision 0023](docs/decisions/0023-file-icons.md)). A PDF opens in a tab like any file,
drawn by pdf.js, its text there to select and copy; it is shown, never changed
([decision 0198](docs/decisions/0198-pdfs-a-format-shown-as-it-is.md)). Where comments are on, text selected in it is
**highlighted** or **commented** on from the bar above it, kept in your own file beside it as a document's comments are,
and drawn over its pages in everyone's colours; a comment's mark opens its thread
([decision 0202](docs/decisions/0202-highlights-and-comments-on-pdfs.md)); the speech bubble at its foot opens the Comments panel,
which lists them, each opened at its passage. A PDF opens where you left it in its tab, at its page and zoom
([decision 0214](docs/decisions/0214-reading-pdfs.md)). **Quote**, in the bar above a passage selected in it, puts the
words in the document you last wrote in, at its cursor, with their citation and page (`“…” [@smith2020, p. 12]`, a long
passage a block quote); the PDF's reference is the one its name says (`smith2020.pdf`), else the one chosen the first time,
kept in `.kuraa/sources.json` ([decision 0215](docs/decisions/0215-quoting-a-pdf.md)). An image (PNG, JPEG, GIF, WebP, AVIF) opens
the same way, whole or at its own size and zoomed (− +, ⌘-scroll, a pinch); drop images from your computer onto a
folder to add them there (or choose them with the folder's **Add images…**), through the same dialog as for a
document's images; drag one from the file list onto a document's text with ⌥ held to show it there; and open a
document's own image from the bar above it (**Open**, or ⌘-click it) ([decision 0209](docs/decisions/0209-images-a-format-shown-as-they-are.md)). **＋**, ⌘N in the desktop app or ⌥⌘N (Ctrl+Alt+N) anywhere, makes an untitled Markdown document at
once and opens it with the cursor in its title; when you leave it, its filename is made from the title you typed
(`Tidal notes: Café` → `tidal-notes-cafe.md`). **Rename…** changes a document's title and its filename, together or
apart ([decision 0022](docs/decisions/0022-titles-and-filenames.md)), and any file's kind: Markdown, R Markdown, a text
file ([decision 0056](docs/decisions/0056-new-files-at-once.md)). Drag a file or folder onto a folder to move it there, or onto the
workspace name to move it to the top level; each move is committed. Right-click a file for
**Document settings…**, **Rename…** and **Delete**, or a folder for a new file or folder in it and
**Rename…** (everything in it goes with it). The list works from the keyboard as a tree: arrows move and open folders,
Enter opens, F2 renames, Delete deletes, Shift+F10 shows the menu. A file is deleted at once, with **Undo** in the
note that says so; where no text is typed, ⌘Z (Ctrl+Z) undoes the last delete, rename, move, new folder or order
changed, and ⇧⌘Z does it again ([decision 0397](docs/decisions/0397-undo-for-files.md)).

A Markdown or R Markdown document's **header** (the YAML block at the top: title, authors, date,
bibliography, PDF and HTML settings, …) is not shown in the page, except its **title**, which is the page's top
heading and is typed there (↑ at the top of the text goes up to it, Enter comes back down; [decision 0055](docs/decisions/0055-title-in-the-page.md)).
**Document settings** shows the whole header as fields
to fill in, with Pandoc's standard fields (and R Markdown's `output` and `params`) offered by name,
or as YAML; the Source view shows it as text ([decision 0021](docs/decisions/0021-document-header.md)).

The open document's **⋯** (its top-right corner) is a menu of what to do with it
([0074](docs/decisions/0074-the-document-menu-is-a-menu.md)): **Source** (the markdown, which you
can edit there too, alongside others editing the rich view: [decision 0015](docs/decisions/0015-editable-source.md))
and **History**, ticked when shown; **Export…** (below); **Find and replace…**, **Outline**, **Insert
table**; **Save version…**; its code session (**Run all**, **Restart**, **Packages…**); and
**Permissions…**, **Document settings…** and **Markdown and shortcuts**, each with its keys; below
them, when it was last saved and kept in the history. **Search** (⇧⌘F: every text file, and open documents as they are being
typed, and the text of PDFs, read in the background and kept on this device, a result opening the PDF at the match:
[0213](docs/decisions/0213-search-finds-text-in-pdfs.md); by words in any of their forms, the best files first, "quotes" for a phrase, narrowed by
properties: `words:>2000`, `tag:harbour`, `status:draft`, `due:<2026-12`, `modified:7d`, `by:ana`, `in:chapters`, `-label:red`,
[0203](docs/decisions/0203-search-by-properties.md), suggested as they are typed, and listed while nothing is
([0217](docs/decisions/0217-search-suggests-properties.md)), and by what other components add: an annotation's code
(`code:harbour`), how many comments (`comments:>2`) ([0218](docs/decisions/0218-search-properties-from-other-components.md));
a search saved under a name for everyone in the workspace, and shown as a list of what it finds with a column for each
condition ([0220](docs/decisions/0220-saved-searches.md)); **Match case** for the exact text; a result opens the file at the match, [0042](docs/decisions/0042-search.md),
[0154](docs/decisions/0154-search-by-words.md)) is opened by the magnifier above the files: its field, and what it finds
below it (Escape, or ×, clears the field; Escape again goes back to the files: [0156](docs/decisions/0156-the-sidebars-header.md), [0190](docs/decisions/0190-the-sidebar-without-its-strip.md));
CSV files are not searched. **⌘P** goes to a file by a few letters of its title, name or path
([0157](docs/decisions/0157-quick-open.md)). There is no Sync button:
devices sync as they connect and the personal backup every few minutes
([0076](docs/decisions/0076-a-quieter-sidebar.md)).

Settings are in one window of four sections, each saying first who it applies to and where it is kept
([decision 0064](docs/decisions/0064-four-kinds-of-settings.md), [0169](docs/decisions/0169-settings-say-whose-and-where.md)): **You** (your name, email and
colour, your key, and how each kind of document is edited for you; on this device), **Document**
(the open document's header; in its file), **Workspace** (its name, as its heading, with **Rename
workspace…**; packages, people and computers, its groups and permissions, and removing it from the
list; in the workspace) and **Host** (its settings, only its owner changes them; and every component
it has, the personal backup among them, with its settings for the open workspace). **Settings…** at
the foot of ＋'s menu (▾ beside ＋) opens it at the workspace (with none open, **Settings…** in the
menu of the workspace's name, at You); in that menu, ⟳ at the right of a workspace's row, where it
syncs, syncs it now (with how many saves your backup lacks); ⌘, (Ctrl+,) at the open document
(else the workspace); **Document settings…** and right-clicking a file at the document; ⌥⌘, where you
left it. A light left of the workspace's name
says whether you are connected (green), and its tooltip who else is here; while the connection is lost, a banner says so, with how many changes are waiting to be sent and
**Try again now**. Saving paused or failing (git busy outside the app) is a banner while it lasts.
Passing news (an outside edit merged) appears as a note in the corner; an outside edit that
conflicted has **Open** and **Compare** in its note. Errors are said in plain words, with what was
actually said behind **Details** ([decision 0044](docs/decisions/0044-polish.md)).

A past version opened from **History** (shown by its date and who made it) can be compared with the
document now (**Compare with now**: changed paragraphs, the words in them marked) or restored
(**Restore this version…**: an edit like any other, which everyone sees and ⌘Z undoes;
[0043](docs/decisions/0043-past-versions.md)).

## Rendering: HTML, Word, PDF and EPUB

**Export…** in the menu, or ⇧⌘R, renders the document as it is now (R Markdown knitted by
rmarkdown, Markdown by pandoc) and shows the page beside it, in a frame where nothing in the document
runs; **Update when saved** renders it again each time it is saved. **Export as** PDF, Word, HTML or EPUB
renders that format and saves the file (Export… puts the focus on these; [0114](docs/decisions/0114-export-is-the-one-item.md)). The header's `output:` (or `format:`) settings apply, as do
`toc`, `number-sections`, `reference-doc` and `cover-image` at its top level.

**Markdown needs no Podman** ([decision 0107](docs/decisions/0107-rendering-without-podman.md)): the
app's own pandoc (its WebAssembly build) renders it inside the host, seeing only copies of the
document and the workspace files it refers to (images, a bibliography), and Typst's WebAssembly
build makes its PDFs, sealed where nothing of the computer's can be reached, given those copies and
its own fonts ([decision 0113](docs/decisions/0113-typst-sealed-in-webassembly.md)). So does every
book Compile makes. **Render Markdown where
code runs** (Settings › Host; `--render-where-code-runs`) sends Markdown to Podman instead, as R
Markdown is: the R image's pandoc, and LaTeX for a PDF whose header asks for it.

**R Markdown renders where code runs.** PDFs are
made with Typst, which the environment has, so no TeX is needed. A header asking for a LaTeX engine
(`latex_engine: xelatex`, `pdf-engine:`) gets TeX as a **tool**: where installs are allowed, the
panel offers **Download PDF with LaTeX** (TinyTeX, about 54 MB, kept once on this computer) and
renders again when it is there; LaTeX packages a document lacks are added when it first needs them
and recorded in `.kuraa/tex-packages.json`, so other computers add them before their first PDF.
Without permission, the PDF is made with Typst and says why
([decision 0045](docs/decisions/0045-tools.md)). Rendering R Markdown runs where code runs (in Podman, with the workspace
read-only and no network), so it needs `--engine r` and Podman, like running chunks; the panel says
what is missing. A Markdown PDF whose header asks for LaTeX goes there too, where it can. Outputs are kept in `.git/kuraa/renders/`, never beside the document
([decision 0041](docs/decisions/0041-rendering.md)).

## A personal backup

You can keep your own copy of a workspace on a git server: GitHub, GitLab, any git host, or a
folder. It is a component (`@kuraa/sync-git`, loaded with the others;
[decision 0059](docs/decisions/0059-online-copy-is-a-component.md)). In **Settings › Components**,
the personal backup's **Settings…**, in its Workspace column (for the open workspace), add the
address of an empty repository, such as `https://github.com/you/notes-backup.git`, then give the
token it asks for: a personal access token from the site, kept by Kuraa for that site and, if you
tick **On all your computers**, shared with your other computers. From the command line:
`pnpm host backup add <address> --dir <workspace>` (or the name of a remote already there, such as
`origin`). You can do this:

- **On a computer of yours** (the desktop app, `pnpm dev`, `pnpm host`, wherever the host listens
  only on that computer). An SSH address (`git@github.com:you/notes-backup.git`) works here too,
  with your own SSH key, as does your own git sign-in for https.
- **On a phone** ([decision 0383](docs/decisions/0383-a-phone-keeps-a-personal-backup.md)): an https
  address with a token. A phone has no SSH key.
- **In a browser signed in to a server**, from your seat there
  ([decision 0382](docs/decisions/0382-a-seat-keeps-its-persons-backup.md)): an https address on the
  internet with a token, which is kept on the server, in your seat's folder. None of the server's own
  git sign-in or settings is used. The seat syncs while you use it; your other computers sync
  when they run. A server's operator can turn this off (`--no-seat-backups`). The server itself
  keeps no backup.

Each save is pushed to it. Every few minutes it is fetched from and its work merged in, so your own
computers that cannot reach each other directly still meet through it: add the same address on
each. If one of them pushed first, this one fetches, merges and pushes again; it never force-pushes
([decision 0039](docs/decisions/0039-online-copy.md)).

**It is yours alone** ([decision 0115](docs/decisions/0115-a-personal-backup.md)). What comes in
from it is taken as your work, as if from another of your computers: judged by what you may change,
and by everyone else's devices the same way once it reaches them. It is not a way to work with other
people: a backup two people share lets each act as the other. To meet people whose computers cannot
reach yours, give the workspace a server ([Running a server](docs/running-a-server.md)).

**Keep it private.** On GitHub or GitLab, make the repository private and add no collaborators.
Whoever can read it reads every file in the workspace but those in spaces (which never go there),
whatever the workspace lets them read; whoever can push to it can change whatever you may change,
as you. A public repository publishes the workspace.

## Many workspaces: a hub

A hub serves many workspaces at one address and token, and lets people add them from the app
([decision 0029](docs/decisions/0029-hub.md)):

```sh
pnpm host --workspaces ~/research --static apps/web/dist
```

In the app, the workspace's name at the top of the sidebar switches between them and adds new
ones: a new folder (made a git repository, inside `~/research`), or a workspace someone shared,
joined with their invite link. **Invite people…** (there, and in the menu) makes an invite link
for the open workspace, to send to whoever should join it, or to show as three words (**Show as
words**) for someone with Kuraa open now to type in Add a workspace
([0171](docs/decisions/0171-pairing-words.md)); your identity goes to another computer of yours the
same way (Settings › You › Sign in from another device). The desktop app works this way by itself:
new workspaces go in `~/Kuraa Workspaces` (or `--workspaces <folder>`), and **Open a folder…** adds
any folder on the computer. A workspace in a folder iCloud Drive, Dropbox, Google Drive or OneDrive
keeps in sync says so, as those services hold back its files while they upload them (it can take
minutes to open), and **Move it…** moves it into that folder (0103).

**A workspace has one name, the same for everyone in it**
([0061](docs/decisions/0061-one-name-for-a-workspace.md)). Whoever makes it names it; it is kept in
the workspace itself, in `.kuraa/workspace.json`, so whoever joins sees it by that name and is not
asked for one. **Rename workspace…** in the menu renames it for everyone: the rename is a commit,
crediting who made it, which reaches every device as any change does, and each device's list of
workspaces follows. A workspace made before then goes by what each device calls it until it is
first shared (its first invite link names it, as that device calls it) or renamed. Two renames at
once keep the first of them, the same on every device, until someone renames it again. The folder
a joined workspace is copied into is `shared-workspace` (or `-2`, …): only its name is shared.

## A server that updates itself

For a computer that runs kuraa all the time, each release has it on its own:
`kuraa-server-<version>.tar.gz`, one program in two roles, needing only Node 24 and git 2.38 or later
(and Podman to run R): a **host** serving the app to browsers (this section), or a **server**, a headless,
always-on device of shared workspaces (the next section). Installed, it updates itself
([decision 0052](docs/decisions/0052-the-server-updates-itself.md)):

```sh
v=$(curl -sLo /dev/null -w '%{url_effective}' https://github.com/<owner>/<repo>/releases/latest); v=${v##*/v}
curl -L https://github.com/<owner>/<repo>/releases/download/v$v/kuraa-server-$v.tar.gz | tar xz
node kuraa-server-*/kuraa-host.mjs install --service -- --workspaces ~/kuraa
# Installed kuraa in ~/.kuraa/server, with a service (systemd on Linux, launchd on macOS) that runs
# ~/.kuraa/server/kuraa-host --auto-update --workspaces ~/kuraa, with an access code of its own.
systemctl --user daemon-reload && systemctl --user enable --now kuraa   # as it says
```

The flags after `--` are the server's (`--host`, `--port`, `--workspaces`, as above). For devices on
networks that block UDP (many companies and universities), and to be where the workspace's devices
start from, give it a public address: `-- --workspaces ~/kuraa --peer-port 5872 --public-address
kuraa.example.org --dht-port 5872`, with that port open in its firewall (TCP and UDP 5872: kuraa's
own number, as a server's below; a service cannot listen on one below 1024, such as 443).
Members learn them from it, and invite links made from then on carry them. With
`--auto-update`, it looks for a newer release every six hours, takes it only if it is signed with
the release key, puts it beside the one running, and restarts to use it at night (between 3 and 5),
or at once when a device of a workspace runs a newer kuraa (the two do not sync until then). It
takes every release so, whatever protocol it speaks: devices still on an older one update themselves,
and a server meant to stay on one version is run without `--auto-update`
([decisions 0112](docs/decisions/0112-server-hardening.md), [0284](docs/decisions/0284-a-server-takes-every-release.md)). Removed
from a workspace by its owner, a server keeps its copy a week (`--keep-removed-days`), then deletes it. `install --service --no-auto-update`
makes a service that does not update itself: whoever runs it updates it, as below. Its
service starts it again; the version before is kept. `~/.kuraa/server/kuraa-host update` takes the
latest by hand, for the next start; `--version` says which runs. Run from the repository (`pnpm
host`), a server does not update itself: `git pull`, `pnpm install` and `pnpm web:build`.

## A server in your workspaces

A server is in a workspace as itself, not as anyone's computer
([decision 0099](docs/decisions/0099-servers.md)): always on, it keeps everyone's work and passes it
on while people are apart; it reads everything in the workspace, as its owner does, files only some
people read too ([decision 0110](docs/decisions/0110-the-owner-reads-everything.md)), and changes
nothing. Only the workspace's owner adds one: **People › Add a server…**
makes an invite link for one server.

It is the same program as the host above, in its server role: `kuraa-host server`. For a computer
that runs one unattended, install the release (as above) with a service that runs it as a server,
updating itself and started again whenever it stops:

```sh
git --version                                                           # 2.38 or later (Ubuntu 22.04's is 2.34: ppa:git-core/ppa)
sudo ufw allow 5872/tcp && sudo ufw allow 5872/udp                      # members' connections, and its DHT node
node kuraa-server-*/kuraa-host.mjs install --service -- server --public-address kuraa.example.org
systemctl --user daemon-reload && systemctl --user enable --now kuraa   # as it says (launchd on macOS)
loginctl enable-linger "$USER"                                         # to run while no one is logged in
~/.kuraa/server/kuraa-host server join 'kuraa-invite:…'                # the owner's link for a server
~/.kuraa/server/kuraa-host server list                                 # what it holds, and whether each took it in
~/.kuraa/server/kuraa-host server status                               # how it stands: release, updates, members, latest work
~/.kuraa/server/kuraa-host server remove <id>                          # let a workspace go (its copy here taken away)
```

Before running one for others, read [Running a server](docs/running-a-server.md): what it holds
(everything, every space too), who can read it, what to back up, and what to do when its key or its
disk is lost.

From the repository, `pnpm server` is the same (`pnpm server join …`, `pnpm server list`,
`pnpm server key`), not updating itself. Its folder is `~/.kuraa/server-data` (`--data`): its key
(one for all its workspaces; no identity), its workspaces, and `server.json` (where its API is, and
its access code). It makes no workspaces and runs no code. Without `--web-domain` it is headless: it
serves no page, and its port (`--port 4322`, on this computer only unless `--host` says otherwise) answers, with its
access code, only what its commands ask: `join` (and how a join is going), `list`, `status`,
`remove` and `new-key`. Members reach it on **5872**, TCP for their connections and UDP
for its DHT node (`--peer-port`, `--dht-port` say otherwise; 0, any free port). `--public-address`
tells them where, so devices on networks that block UDP reach it too; without it, it is reached as
any device is. `server join` says how it goes, the copy included, however long it takes. The owner
takes it out from its view under **People** (**Remove from workspace…**), and may invite it back with a
new link; **Block this server's access…**, there too, shuts its key out for good (a server with a new
key may join again). Either way, the server deletes its copy as soon as it hears. A server blocks
its own key in every workspace it holds with `server new-key`, run while it runs; run again once it
is stopped, it puts the old key aside and starts afresh. One
service per computer: installing one as a server replaces a host's.

### Signing in from a browser

With `--web-domain`, people in the server's workspaces sign in from a browser at that address, with a
passkey, and use the app there as on a computer of their own
([decision 0170](docs/decisions/0170-signing-in-to-a-server-from-a-browser.md)). Each has a **seat**
on the server: a computer of theirs, with a key that signs as them and its own copy of each of their
workspaces, holding only what they may read. There is no open sign-up and no password:

- someone with the Kuraa app chooses **I use the Kuraa app** on the sign-in page, and approves the code
  it shows in the app, in **Settings › You › Sign in on a server**;
- someone with only a browser chooses **I have an invite link** (a link for a workspace the server
  holds), and keeps the recovery key their browser makes, which the server never has: with it, a lost
  passkey is replaced (**Use your recovery key**);
- after that, their passkey; another browser, a passkey the platform syncs, or the same code approved
  from the app or a browser signed in.

The server keeps a key that signs as each person signed in to it, so whoever runs it could make
changes in their name; anyone may block their seat under their computers, as a lost laptop is.

HTTPS is needed (passkeys need it, and a fixed domain), in one of three ways:

```sh
# Certificates from Let's Encrypt (it asks on port 80; renewed by the server):
kuraa-host server --public-address kuraa.example.org --web-domain kuraa.example.org --acme-email you@example.org
# Certificates of your own (taken again when they change on the disk):
kuraa-host server … --web-domain kuraa.example.org --tls-cert /etc/ssl/kuraa.crt --tls-key /etc/ssl/kuraa.key
# Behind a proxy that does HTTPS (the server listens on 127.0.0.1:4323, plain HTTP):
kuraa-host server … --web-domain kuraa.example.org --behind-proxy
```

Ports below 1024 (443, and 80 for Let's Encrypt) need leave for an ordinary user on Linux
(`sudo sysctl -w net.ipv4.ip_unprivileged_port_start=80`, and in `/etc/sysctl.d/` to keep it), or a
proxy. Behind Caddy, for one:

```
kuraa.example.org {
  reverse_proxy 127.0.0.1:4323
}
```

`--web-port` and `--web-host` say where it listens; `--web-origin`, where its pages are if not
`https://<domain>`; `--trust-proxy`, a proxy on another computer; `--name`, what it is called to
people; `--acme-staging`, Let's Encrypt's service for trying it out. To try it on this computer:
`pnpm web:build`, then `pnpm server --web-domain localhost --behind-proxy`, and open
`http://localhost:4323` (browsers allow passkeys on `localhost` without HTTPS).

### Pages published

A server with `--web-domain` also serves the pages its workspaces' members publish, to anyone with the link
([0268](docs/decisions/0268-pages-published-from-a-server.md)). **Publish…** in a document's ⋯ menu makes a
page of it as it is now, at `https://<domain>/p/<id>`, read with no account; it stays as it was until
**Update page**, and **Unpublish** takes it away for good. Whoever may say who reads a file
may publish it: an admin for the workspace's own files, whoever chose a space's readers (or the owner) for
a file in one. Markdown documents only, for now: a server runs no code. A page runs nothing and asks search
engines to pass it by.

## On several devices

A workspace can be on several devices at once, each running its own host, with no server in
between ([decision 0028](docs/decisions/0028-peers.md)). A workspace syncs once it is shared:
inviting someone to it, or joining it from an invite link, makes it so, for good. One on this
computer alone has nothing to sync with, so there is no setting for it
([0048](docs/decisions/0048-shared-workspaces-always-sync.md)). When people on two devices
have the same document open, they edit it together live, in one session of it; what is done apart
reaches the other devices through git as soon as they meet, and their sessions become one
([0077](docs/decisions/0077-one-leader-per-room.md)). Merges read documents and never stop: a passage both
sides changed differently stays in the document with both versions and, below them, what both started
from, to choose between there; a paragraph one side moved and the other changed is changed where it was
moved to, and prose rewrapped on one side merges with words changed on the other
([0025](docs/decisions/0025-merging.md), [0247](docs/decisions/0247-merge-version-9.md)).

```sh
# On the first device (inviting makes the workspace shared; its host syncs it from then on):
pnpm host invite --dir ~/research/notes          # an invite link for one person, for a week, as a member
pnpm host invite --anyone --forever --dir ~/research/notes   # or for anyone with it, with no expiry
pnpm host invite --admin --dir ~/research/notes  # who joins by it is an admin
# On another device:
pnpm host join kuraa-invite:… --dir ~/notes      # fetches the workspace
pnpm host --dir ~/notes --static apps/web/dist
```

**A workspace has an owner, admins and members** ([decisions 0066](docs/decisions/0066-permissions-without-a-centre.md),
[0070](docs/decisions/0070-an-owner.md)). The owner, whoever made the workspace, is the one admin
who makes and unmakes admins; they hand the role to someone else with **Make owner…**, staying an
admin.
everyone reads everything; only admins invite people, remove devices, make others admins or
members or take them out, and say who may change a file or folder (Workspace settings' **Permissions**, below its **Groups**; a
file's or folder's **Permissions…**, or `pnpm host rule chapters/ Ada group:editors`; `rules` lists
them, `group` manages groups). Where nothing is said, anyone may change it. A document you may not
change opens read only, saying who may. A change by anyone else (made outside the app) is kept out
where it comes in: every device's merge keeps its own version of the file, and the change stays in
the file's history, listed as *not kept*, to read and for someone who may change it to restore; its
maker is told ([0072](docs/decisions/0072-ranks-devices-and-changes-not-kept.md)). Changes to the
policy made at the same time on different devices settle the same way everywhere: the one that
gives less counts, whoever made it (out beats member beats admin; a removal beats what the one taken
out did meanwhile; of two rules, the narrower), and each such clash is listed in Workspace settings,
where whoever may can **Make it again** after both
([0078](docs/decisions/0078-restrictive-wins.md)). What someone taken out, or a dropped, revoked or lost key, signs after that counts for
nothing anywhere; merges are made again by every device that brings them in, so none can slip a
change past the rules. How every device works the policy out is in [docs/policy.md](docs/policy.md).

**Devices are in as their people are** (0072): a computer is in the workspace where its key is
vouched for by someone the workspace has in it; taking someone out takes their computers out, and
**Block…**, beside a computer in its person's view, drops that computer's key for good (its own person,
or an admin; [0138](docs/decisions/0138-a-blocked-computer-starts-afresh.md)). Workspace settings list recent removals and who has confirmed each so far.

**Permissions** are on files and folders ([0069](docs/decisions/0069-permissions-on-files-and-folders.md)):
a file's or folder's **Permissions…** (its right-click menu, or a document's ⋯ menu) say who can
read it and who can change it, each its own or as the folder above says (the nearest up the tree
counts). Who can change anything is the admins' to say; who reads a file, whoever may change it;
who reads a folder (and so what is made in it, which goes straight to its readers), the admins'.
Permissions go with a file or folder when an admin moves it (anyone else is told they cannot move
what has its own). The file list marks what fewer read (a lock) or fewer may change (a pen), and
Workspace settings' **Permissions** lists them all. A permission about something private names it
by a hash, so members who cannot see it do not learn its path.

**Who can read a file**: everyone in the workspace, only you, or people and groups. A file read by fewer is kept in a *space*: a
history of its own in the repository (`refs/spaces/…`), which devices send only to the devices
of the people who may read it, so no one else's device ever has it, nor its history. On your
device its files lie in the folder with the rest, marked with a lock in the file list, and kept
out of plain git's way (`.git/info/exclude`). A folder read by fewer holds a space of its own:
changing who reads it moves nothing, sends its history to whoever is added, and sends nothing new to
whoever is taken out (0072). Code run for a document cannot see files fewer people read than the
document, and nothing of a space goes to a personal backup.

**Who is in** is a signed policy every device holds alike, so no device takes
a removal from someone who is not an admin. Whoever makes a workspace is its first admin, and its
owner. An invite link puts whoever joins
by it in as a member, or as an admin (`--admin`, or the checkbox in the app); it is for one person
(the first device it lets in uses it up) or for anyone who has it, and lasts a day, a week
(`--hours`) or forever (`--forever`), unless revoked (`pnpm host revoke-invite <id>`; `pnpm host
invites` lists them). Any running device of the workspace can let someone in. A link does not
carry the workspace's secret: the device that lets its holder in gives it, and removing a device
makes a new one, so the removed device can no longer find the others
([0050](docs/decisions/0050-networking-review.md)).

Joining in the app says how it is going: looking for a computer the workspace is on, being let in,
copying, opening; and, on a network that makes direct connections take a few tries, that it may take
a minute or two. The joined workspace goes on with the connection the join made. Devices tell each other whom they
are connected to: a device reached through another shows as "online, through" it, its work reaching
you that way, and while one is missing the workspace is looked up again, less and less often
([0049](docs/decisions/0049-joining-on-slow-networks.md)).

Two computers whose networks keep them from connecting directly (some office, campus and phone
networks) connect through another device of the workspace that reaches both, which passes on what
it cannot read, or through a relay: the workspace's other computers on ordinary networks offer one.
**Devices** says how each device is connected (on this network, by its address, through another
device), when an offline one was last seen, and when this computer's network is the problem
([0053](docs/decisions/0053-reaching-each-other.md)). A workspace on only two computers needs one run elsewhere: `pnpm host relay`
runs one and prints its key, to name in Settings (Other computers › Advanced) or with
`--relay`. Computers on the same local network find each other there too, with or without the
internet. All the workspaces on a computer share one connection to the DHT, which remembers the
nodes it knew for next time ([0050](docs/decisions/0050-networking-review.md)).

In the app, Workspace settings' **People** lists everyone, by kind (owner, admins, members, servers),
online or not ([0068](docs/decisions/0068-people-and-their-computers.md),
[0111](docs/decisions/0111-people-first.md)); nothing on the list changes anything. Each opens a view of
their own: their role (a menu, for whoever may change it), their computers, each with how it is
connected and **Block…** (blocking its key, for good: your own, whether or not you are an
admin, its key revoked too where your identity is on this computer; anyone's, for admins), and
**Remove from workspace…** (they can be invited back). Admins have **Invite people…**, which makes and
lists invite links, to revoke; you rename this computer from your own view. At the end of Workspace
settings, **Leave this workspace…** takes you out (everyone is told; the owner makes someone else owner first, as the line beside the greyed-out button says),
and **Remove this device from this workspace…** stops this computer syncing it (its folder stays, and no
one is told). Another copy of the workspace on this computer is shown *on this computer*, and never
blocked from here, as it signs with the same key. A computer removed from its workspace with no way
back in (blocked, or no one left to invite it) may **Start afresh…**: its copy goes on as a workspace
of its own, you its owner, its files, history, permissions and private folders as they were
([0138](docs/decisions/0138-a-blocked-computer-starts-afresh.md)). From the command line, `pnpm host
devices` and `people` list them; `remove-device`, `role <person> admin|member`, `remove-person`,
`name` and `fork` manage them. Paired devices
are git remotes (`kuraa://<device key>`): `git log laptop/main` shows what a device has.

Merges are the same on every device, so work done apart comes together into one history (of two
devices, the one with the lower key makes the merges). A document open on several devices is one
live session there, led by one of them (the one with the lowest key): it alone writes the file,
commits it and brings changes from git into it; the others' copy of the file follows git, and an
edit made outside the app on one of them is committed there and reaches the session through the
leader ([0077](docs/decisions/0077-one-leader-per-room.md)). Commits are signed, for attribution only: each person has a signing key on each
computer, which their identity vouches for, so `git log --show-signature` and the app can say who
wrote what ([0035](docs/decisions/0035-identities-and-signing-keys.md)). Your identity is made for
you, from your name, the first time the app knows it; Settings › **You** says "You on this
computer". Its **Sign in from another device** copies your identity to a second computer (it replaces
the one made there) or takes one copied on another, lists your computers to revoke a lost one's key,
and shows the keys themselves. Your identity is a stable ID whose key can change: Settings shows its
**recovery key** until you say it is saved somewhere safe (then it is removed from the computer), and
with it **Account recovery** recovers your identity on any computer if its key is lost or stolen; what the old key signs from then on is no one's
([0066](docs/decisions/0066-permissions-without-a-centre.md)). From the command line, `pnpm host
person [create | export | import | recovery [saved] | recover <recovery key> | revoke <key>]`;
`pnpm host signing-key` prints this computer's signing key, to add to GitHub as a signing key.

**Your settings follow you** ([0205](docs/decisions/0205-your-settings-kept-in-step.md)): your name,
email and colour, formatting as you type and the features you hid are kept in a workspace of your own,
`~/.kuraa/you/` beside your identity, shown on no list and kept in step among your computers as any
workspace is. Copying your identity to another computer takes them with it. The desktop app and `pnpm
host` keep it, one process at a time; `pnpm dev` leaves it to them (`KURAA_YOU=on pnpm dev` keeps it,
`KURAA_YOU=off` turns it off anywhere), and a page whose host does not keep it keeps your settings in the
browser, as before.

Devices running different versions of kuraa can work together. Each tells the others how it merges
(a version, and the document types that merge on their own); where two differ, only the one with
the lower key makes the merges between them and the other takes them, so their histories never part.
**Devices** in the menu marks such a device *other version*. Merges read files with every format the
host has.

## Running R chunks

Where the host runs code, each R chunk has **Run** in its header. ⇧⌘↩ runs the chunk; ⌘↩ runs
the current line or the selection. An output computed before a chunk above it changed is dimmed
and says so ("chunk 2 changed since"); when the session does not have the chunks above as they now
read, the chunk also offers **Rebuild above**, which runs them again from the first that changed. Output appears under the chunk for everyone with the document
open: text, messages, warnings, errors, data frames as tables, and plots at the chunk's
`fig.width` and `fig.height`. Each document has its own R session, so objects carry over between
runs; **Interrupt**, **Restart** and **Run all** are in the menu, which also says where code runs. Outputs are kept in `.git/kuraa/`, never in the `.Rmd`.

In a shared workspace, outputs reach the other devices too: each device publishes its latest
outputs on a git ref of its own (`refs/kuraa/data/code/<device>`, the code component's shelf of the device's data, not a branch, never merged, pushed
to backups or to a personal backup), and the others fetch it. Devices connected with the document
open are also sent each run as it happens, so it shows there within moments, and a run under way
on another device shows where ("Running on ada-laptop… 3 s"). An output from
another device says where it ran ("Ada · on ada-laptop · 14:02"); the newest output of a chunk is
shown, whichever device it came from, dimmed as usual if the code has changed since. Clearing an
output clears it on every device ([decisions 0058](docs/decisions/0058-shared-outputs.md),
[0062](docs/decisions/0062-outputs-as-they-happen.md), [0319](docs/decisions/0319-device-data.md)). `KURAA_TIMINGS=1` logs how long each step takes.

Code runs through two kinds of component, which meet only through the contract in `@kuraa/run-kit`
([decision 0019](docs/decisions/0019-engine-and-environment-components.md)): **engines** are
languages (R), and **environments** are where their processes run. The host itself knows neither;
the ones that ship are R and **Podman**: a container with no network, the workspace read-only and
`.git` hidden, nothing else of the computer visible. Install Podman once: `brew install podman`,
`podman machine init`, `podman machine start`. The first run builds an R image, which takes a few
minutes. Package installs run in containers too. A workspace may name another base image only if the host allows it (`--r-image`); containers a host left behind (it crashed) are removed by the next host to start one on that computer.
The images the app builds from are pinned by digest, their tags kept to be read
(`docker.io/rocker/tidyverse:4.5@sha256:…`, and Ubuntu for TinyTeX's installer), and pak by version
and SHA-256, so what is published under a name later is not taken unseen; updating them is a step of
its own: `node scripts/pin-images.mjs` says what the tags point to now and which pak CRAN has,
`--write` pins them to that (the pins are in each package's `pins.json`; [decision 0136](docs/decisions/0136-what-a-review-of-the-whole-application-found.md)).
`--r-image` and `r.image` take a name with a digest or without, as given.

**Nothing in a document runs on the computer itself** ([decision 0018](docs/decisions/0018-untrusted-users.md)):
code runs only where the environment keeps it from your files and network. No environment
that runs code on the computer itself ships. One can be written, but a host uses an environment
that is not sandboxed only when started with `--allow-unsandboxed`.

What runs and which formats are on are the host's Settings (or its flags); loading a component,
turning off the sandbox and naming the Podman program are flags only (`--component`,
`--allow-unsandboxed`, `--podman`), as they choose code that runs with your rights. The desktop app
takes `--engine` (`--engine none` for none), `--env`, `--format`, `--feature`, `--component`,
`--allow-unsandboxed` and `--podman` too. Settings' **Host** section shows what is on, read-only, and its **You** section lets each person turn their own
editing behaviour on and off (markdown cues and footnote ordering, chunk fences), kept in their
browser. The Host section also lists the **tools** the host knows (TeX, as TinyTeX), what each downloads, and
where installs are allowed offers **Download** and **Remove**: tools are kept once per computer in
the data folder and used only where code runs ([decision 0045](docs/decisions/0045-tools.md)). Every
format the host has is on; a file of one it lacks opens as a Text file, and a PDF on a host without
its format is not opened
([decision 0201](docs/decisions/0201-settings-the-hosts-the-workspaces-and-yours.md)). A workspace can say what it needs in
`.kuraa/run.json`, but cannot loosen what the host allows:

```json
{
  "r": { "packages": ["dplyr", "ggplot2"], "system": ["libxml2-dev"], "renv": true },
  "access": { "workspace": "read-write" }
}
```

Write access and the network are granted only where Settings (or `--allow-write`,
`--allow-network`) allow them. What `r.packages`, `r.system` and `r.renv` ask for is installed as
the image is built, with the network, so only where installs are allowed: elsewhere code does not
run for a workspace that asks, saying why. `renv.lock` is restored only from CRAN, Bioconductor and
GitHub, from the image's own repositories whatever the lockfile names.

**Packages.** The environment starts with the tidyverse. Install more with `install.packages()` in
a chunk, or **Packages…** in the menu (CRAN names, `name@version`, `bioc::name`, or
`owner/repo` from GitHub). Installs run apart from your data, with the network; your code keeps
running without it. Each workspace records its packages in `.kuraa/r-packages.json` (committed),
so collaborators and other machines get the same ones; each package version is stored once per
computer. Installs are allowed unless Settings (or `--no-allow-installs`) turn them off
([decision 0014](docs/decisions/0014-packages.md)). A run component is a module exporting `defineRunComponent({ name, engines,
environments, tools })` from `@kuraa/run-kit`, in a package: examples of [an engine](packages/host/test/fixtures/echo-engine/),
[environments](packages/host/test/fixtures/environments/) and [a tool](packages/host/test/fixtures/tools/),
loaded with `--component <folder>`.

A component of any kind is a package (or a folder laid out as one) whose `package.json` says what it is in a `kuraa`
field, its manifest ([decision 0196](docs/decisions/0196-components-from-elsewhere.md), its shape
[0403](docs/decisions/0403-one-manifest-versioned-points.md)), read before any of its code runs: its id, its modules
(`host`, `page`), where its host half runs (`runtimes`: `node`, `bare` for phones; Node alone where unsaid), what it
brings by kind and id (`brings`), and the points it requires (`requires`, each `major.minor`: `kuraa.feature`,
`kuraa.format`, `kuraa.run.code`, …), uses and provides. The host module's default export is a run component, a
feature's host half (`defineFeature` from `@kuraa/feature-kit/host`), a format, or a list of them: what `brings`
says, all of it and nothing more. A component from elsewhere has ids with its publisher's name (`acme.cloud`); Kuraa's
own are single words. An example: [a feature in a package](packages/host/test/fixtures/acme-cloud/).

```json
"kuraa": { "id": "acme.cloud", "host": "./host.mjs", "brings": { "features": ["acme.cloud"] }, "requires": { "kuraa.feature": "4.0" } }
```

A theme is a component with no code: a package whose manifest names only a `theme`, a JSON file of the app's
colours (light and dark, `#rgb` or `#rrggbb`), fonts (by name, Kuraa's own among them: `Kuraa Face Plex Mono`, `Kuraa
Face Literata` and the others of 0274, offered in the theme editor; the interface's, a document's text, its title and
headings, and its code), a document's sizes (`doc-text`, `doc-leading`, `doc-measure`, its column in characters, 0274)
and fonts it brings beside it, WOFF2, TTF or OTF, for a document's text, title and code (`fontFiles`). It is checked to be
only that, and legible, before it is offered; everyone using the host chooses their own in Settings › You › Theme,
where anyone can also add a theme of their own from a file (its JSON, or a .zip with its fonts), or make one there
(**New theme…**, the theme editor, 0212) and save it as such a file. Examples:
[Sepia](packages/host/test/fixtures/acme-sepia/theme.json), and
[Fraktur](packages/host/test/fixtures/acme-fraktur/theme.json), which brings a font.

```json
{ "label": "Sepia", "light": { "bg": "#f4ecd8", "text": "#3b2f1e" }, "fonts": { "serif": "Literata, Georgia, serif" } }
```

A style is CSS of the host's owner's: a package whose manifest names a `style` (a CSS file) and a `label`. It is
not checked, as nothing in CSS can be made safe: it can change anything on the page, hide the app's warnings and
send what is shown elsewhere. So only the owner adds one, Settings says so plainly, and it is shown only to those
who choose it in Settings › You. It may rely on the page's tokens (`var(--accent)`), not its class names. An
example: [Compact](packages/host/test/fixtures/acme-compact).

```json
"kuraa": { "id": "acme.compact", "label": "Compact", "style": "./style.css" }
```

A language is a component with no code too ([decision 0269](docs/decisions/0269-languages-as-components.md)): a
package whose manifest names `languages`, JSON files each giving the app's words in one language, by component (`core`
for the app's own) and key, in ICU MessageFormat. A pack may give only some: the rest are shown in English. Each
translation is checked against the English (the same values, none dropped) and the English shown where it fails.
Everyone using the host chooses their language in Settings › You › Language, where anyone can also add a pack of their
own from a file. Kuraa's own English is such a component, built in: start a translation from a copy of
[its pack](packages/language-en/en.json) (written from the code by `pnpm english`). An example:
[some French](packages/host/test/fixtures/acme-french/fr.json).

```json
"kuraa": { "id": "acme.french", "label": "French", "languages": ["./fr.json"], "requires": { "kuraa.language": "1.0" } }
```

The repository is also served over git's HTTP protocol at `/w/<workspace>/git`, with the token as
the password (the host prints the command):

```sh
git clone http://kuraa:<token>@127.0.0.1:4321/w/notes/git notes
```

If the folder is not a git repository yet, add `--init` to make it one, committing what is
already there.

## Develop

```sh
pnpm dev                          # a folder of workspaces: .dev-workspaces/ (git-ignored)
pnpm dev --workspaces ~/research  # another folder of workspaces
pnpm dev --dir ~/research/notes   # one folder, as `pnpm host --dir` serves it
```

To try a feature branch from the main checkout (each is made in a git worktree,
`.claude/worktrees/<name>`), while your own `pnpm dev` and the desktop app go on as they are:

```sh
pnpm try                          # the worktrees to choose from: ↑↓, Enter for pnpm dev, d for the desktop app
pnpm try words                    # its pnpm dev, on a free port (never 5173), with your pnpm dev's workspaces (--open: the browser too)
pnpm try words --own              # its pnpm dev with workspaces of its own (the worktree's .dev-workspaces: a Scratch)
pnpm try words desktop            # its desktop app, with data of its own
```

A name is the worktree's folder or branch, or the start of only one. Its packages are installed
first. Its `pnpm dev` serves your `pnpm dev`'s workspaces, the main checkout's `.dev-workspaces`
(its list and its settings), so a branch is tried on what you work with, and what you do there is
kept. If your `pnpm dev` is serving them at the same time, it says so and goes on: both hosts save
to them, each taking the other's saves as changes made outside the app, so typing in one document
through both at once can double or drop a little of it (git keeps every version committed).
`--own` gives the branch the worktree's own `.dev-workspaces` instead. Its desktop app keeps its
preferences and workspaces in the worktree (`.try-desktop/`), never with yours.

Like the desktop app, `pnpm dev` serves a folder of workspaces you can add to from the app, with
Settings and **Open a folder…** in the page; its settings are kept in
`.dev-workspaces/settings.json` (beside `--workspaces`, if given, or where `--settings` says). The first time, it starts with a
Scratch workspace.

R chunks run in Podman, as everywhere. `--allow-write` and `--allow-network` let the workspace ask
for those in `.kuraa/run.json`.

Open <http://127.0.0.1:5173>. There is nothing to configure: the dev server puts the host behind
its own address and gives the page the token. Client changes apply in place without a reload;
changes to the host, session, kernel or format packages restart the host, and open editors
reconnect without losing anything typed. Ctrl+C writes and commits pending edits before exiting.

To point the dev client at some other host instead, run `pnpm web:dev` and enter that host's
URL and token in the welcome, or later in **Settings…** (You).

## Run the desktop app

The desktop app is `apps/tauri` ([decisions 0127](docs/decisions/0127-a-tauri-shell.md),
[0140](docs/decisions/0140-the-tauri-app-is-the-desktop-app.md)): the web client in the system's
webview (WKWebView on macOS, WebView2 on Windows, WebKitGTK on Linux), its hub in a Node the app
carries, with the git it carries. Building it needs Rust (`rustup`), and on Linux WebKitGTK's
development files (the Tauri workflow's list):

```sh
pnpm --filter @kuraa/tauri build        # this platform's app and packages, in apps/tauri/src-tauri/target/release/bundle
pnpm --filter @kuraa/tauri build:test   # the app the desktop tests drive
pnpm test:e2e --project tauri           # those tests (KURAA_TAURI_BUILT=1: the app built already)
node apps/tauri/scripts/test-linux.mjs  # the same on Linux, in a Podman container, from any computer
```

It takes flags (on a Mac, `Kuraa.app/Contents/MacOS/Kuraa`; elsewhere the program):

```sh
Kuraa                                   # your workspaces (new ones in ~/Kuraa Workspaces)
Kuraa --workspaces ~/research           # new workspaces in another folder
Kuraa --open ~/research/notes
Kuraa --open ~/research/notes --engine none            # nothing runs code
Kuraa --join http://192.168.1.20:4321 --token <token>
```

The app runs a hub inside it, on the loopback address, with a port and token kept from one start to
the next (any free port where its own is taken: [0244](docs/decisions/0244-kept-in-the-menu-bar.md)): your workspaces,
added from the app (see above), each committing under its folder's git identity. **Open a
folder…** (or `--open`) adds a folder and opens it. If the folder is not a git repository, the app asks
before initialising one. The folder stays usable by other programs while it is open; their
changes appear in the editor. Quitting writes and commits any pending edits.

Joining a shared host or hub runs none of the app's own; the launcher leads back to your workspaces.

**Keep Kuraa in the Menu Bar** (in the Kuraa menu on a Mac; *Keep Kuraa in the System Tray* in File
elsewhere) keeps the app running with its window closed, in the menu bar, the notification area or the
system tray ([0244](docs/decisions/0244-kept-in-the-menu-bar.md)): closing the window hides it while
your workspaces keep syncing, and Quit quits. The icon's menu opens the window again, opens your
workspaces in your browser (**Open in Browser**: the address, with its access code, which the browser
then keeps, so a bookmark works after a restart too), and can open Kuraa at login, in the menu bar alone
(`Kuraa --background`). On Linux it needs libayatana-appindicator (the `.deb` and `.rpm` recommend it);
where the desktop shows no tray, opening Kuraa again shows its window.

**Settings…** is the client's dialog, as in a browser ([above](#settings)). What stays the
desktop app's own: its native menus, the system's spell checker (with suggestions in the right-click
menu on a Mac), the git it ships, the launcher and joining another host, native save dialogs (a browser
downloads instead), and leaving out the host address and access code, which it manages itself. Its data
is in the system's folder for apps' data (`~/Library/Application Support/kuraa` on a Mac,
`%APPDATA%\kuraa` on Windows, `~/.config/kuraa` on Linux), where the Electron app it replaced kept it.

## Package the desktop app

`pnpm --filter @kuraa/tauri build` makes this platform's downloads, each needing nothing else, not
even git: on a Mac `Kuraa-<version>-mac-<arch>.dmg` (and the `.zip` and `.app.tar.gz` updates are made
from); on Windows an NSIS installer; on Linux an AppImage, a `.deb` and an `.rpm`.

Its git is libgit2, built into it ([0281](docs/decisions/0281-libgit2-carried-by-the-app-and-the-server.md)):
the app brings no git program ([0288](docs/decisions/0288-the-desktop-app-brings-no-git-program.md)), and
is not built without libgit2. Where the computer has git installed, the app also uses it for what it does
better (serving a workspace to `git clone`, git's own housekeeping, your git sign-in, GPG signing), unless
Settings › Host turns that off. Its Node is a build of our own, smaller than nodejs.org's
([0135](docs/decisions/0135-a-smaller-desktop-download.md)); pandoc and Typst are downloaded the first
time a document is rendered.

Running R still needs Podman installed; everything else works without it, and Settings says
whether it is ready.

Signing and updates come from the environment, as `apps/tauri/scripts/build.mjs` says:

**macOS.** Build on a Mac. `KURAA_SIGN_IDENTITY` names the *Developer ID Application* certificate in
the keychain it is signed with (make one at developer.apple.com → Certificates; *Apple Development* and
*Apple Distribution* certificates sign only for this Mac and the App Store); without it, it is signed ad
hoc, and runs only on the Mac that built it. It is notarized when Apple's credentials are in the
environment, most simply a keychain profile:

```sh
xcrun notarytool store-credentials kuraa --apple-id <apple id> --team-id <team id>
KURAA_SIGN_IDENTITY="Developer ID Application: …" APPLE_KEYCHAIN_PROFILE=kuraa pnpm --filter @kuraa/tauri build
```

**Windows.** An installer, x64 (it also runs on Arm under emulation), for the person installing it
alone (no administrator), unsigned: Windows SmartScreen warns before its first run. Signing is a
command Tauri runs on each file, given in `KURAA_WINDOWS_SIGN_COMMAND`. Installed over the Electron app
Kuraa was before 0.14, it uninstalls that first (`src-tauri/windows/hooks.nsh`).

**Linux.** x64 and Arm, three ways, each updating itself:

- **`.deb`** (Debian, Ubuntu, Mint, Pop!_OS, …) and **`.rpm`** (Fedora, RHEL and its rebuilds,
  openSUSE, …): installed with the system's own tool (`sudo apt install ./Kuraa_….deb`,
  `sudo dnf install ./Kuraa-….rpm`), with Kuraa in the app menu. An update asks for an
  administrator's password when you choose **Restart now**, not when Kuraa quits.
- **AppImage**, for anything else: `chmod +x` it and run it. Some distributions need FUSE
  (`libfuse2`) for AppImages; the packages do not.

It needs WebKitGTK 4.1 and glibc 2.35 or later (Ubuntu 22.04, Debian 12, Fedora 36 and later); not musl
(Alpine).

The app's icon is the placeholder in `apps/tauri/src-tauri/icons` (`pnpm --filter @kuraa/tauri tauri
icon <a 1024×1024 png>` makes them all).

### Updates

The app updates itself ([decisions 0051](docs/decisions/0051-the-app-updates-itself.md),
[0127](docs/decisions/0127-a-tauri-shell.md)): it looks for a newer release a minute after starting and
every four hours (and from **Check for Updates…** in its menu, which stays open and shows the download's
progress, then offers **Restart Now**), downloads it in the background, and puts it in place when it
quits; the page offers **Restart now**. Both offer the release's notes, in the browser
([0143](docs/decisions/0143-an-updates-release-notes.md)). It also looks at once when a device of a
workspace runs a newer kuraa, as the two do not sync until this one is updated (**Devices** says "newer kuraa" or "older kuraa").

Where it looks is set when it is built, with `KURAA_UPDATES`: `github:<owner>/<repo>` for GitHub
Releases (each release's `latest.json`), or an https URL of a folder holding `latest.json` and the
updates. Its `latest.json` says where the release's notes are: the GitHub release's page, or, for a
folder, the https URL in `KURAA_RELEASE_NOTES` when the manifests are made. It takes only updates
signed with the key whose public half is built in (`TAURI_UPDATER_PUBKEY`; `TAURI_SIGNING_PRIVATE_KEY` signs them). Without `KURAA_UPDATES`, the app
built does not update itself.

**Code-only updates** ([0145](docs/decisions/0145-code-only-updates.md)): a release whose changes are
all in the host and web client is taken as those alone, about 2 MB instead of the whole app (40 MB on a
Mac). Each release publishes, for each platform, its code (`Kuraa-<version>-code-<target>.tar.gz`), a
manifest of it signed with the same key, and the fingerprint of the shell it runs on: the Rust program,
its pages, Node, git and the native addons (`scripts/shell-fingerprint.mjs`, built into the app). A copy
whose shell has that fingerprint downloads the code into `<data>/code/<version>` and runs it from the next
start, checking it again each time; anything else (a change to the shell, a new Node) is the whole app.
Code that does not start is marked bad: the app starts again with its own, and takes that release whole.

Copies of the Electron app (Kuraa before 0.14) update through electron-updater from the release's
`latest-mac.yml`, `latest.yml` and `latest-linux*.yml`, which name the same builds: each becomes this
app, with its data ([0140](docs/decisions/0140-the-tauri-app-is-the-desktop-app.md)).

### Releasing

```sh
pnpm release --candidate 0.2.0  # candidate/v0.2.0 at main's tip here, pushed: CI tests it
pnpm release 0.2.0              # once it passes; or 0.3.0-beta.1 for a pre-release; --dry-run says what it would do
pnpm release 0.2.0 --at <commit>  # a commit of origin's main other than the newest tested
```

Every release goes out from its candidate branch, `candidate/v0.2.0`
([0228](docs/decisions/0228-against-a-main-that-moves.md),
[0272](docs/decisions/0272-every-release-from-its-candidate.md)). `pnpm release --candidate 0.2.0` makes
it at `main`'s tip here (`--at` names another commit of `main`), in a worktree of its own
(`.claude/worktrees/candidate-v0.2.0`), and pushes it: **Check**, **Tauri** and **Browsers** run on it, in
runs that pushes to `main` do not cancel. If something fails, commit the fix there and push it
([0237](docs/decisions/0237-a-candidate-fixed-out-of-line.md)). A commit that failed already is not
pushed until its fix is; one that passed all three already needs no candidate.

`pnpm release 0.2.0` then releases the candidate's tip, once all three passed on it; with no candidate, the
newest commit of origin's `main` they passed on since the last release (`--at` names another; `--untested`
takes it as it is, a flaky browser test, say). It makes a commit on top of it that sets the app's version
(`apps/tauri/package.json`) and nothing else, tags it `v0.2.0`, and pushes the two alone, to
`candidate/v0.2.0` and the tag; it says what origin's `main` has after the commit released, left for the
next. Tauri and Browsers skip that commit (`scripts/version-only.mjs`): its parent passed them. The
candidate branch here is moved to it (or made at it, in its worktree), and `merge-to-main` there brings the
version, and any fix, into `main`.

Its notes are written first ([0261](docs/decisions/0261-release-notes-written-before-releasing.md)). The
first run drafts them into `release-notes/v0.2.0.md` in the main checkout and stops. The draft has a warning
when devices on the last version and this one no longer work together, the decision records added, and
every merge (`node scripts/release-notes.mjs v0.1.0 v0.2.0` shows the draft for any range). Write them for
the people who will install it, delete the draft's first line, and run the same command again: the notes go
in the tag's message, and the Release workflow publishes them, on the release's page and in `latest.json`, so
installed copies show them with the update ([0262](docs/decisions/0262-release-notes-shown-in-the-app.md)).
`--notes <file>` takes notes written already, with no draft. The push runs the **Check** workflow (lint, typecheck and the unit tests)
once, on the release commit; once it passes on a commit with a version tag, the **Release** workflow
(`.github/workflows/release.yml`) builds it. If Check fails (a flaky test, say), re-running it starts
the release once it passes.

1. **tag**: the commit's version tag, and that it is the app's version.
2. **draft**: a draft GitHub release, with the notes from the tag's message (a pre-release for
   a tag with a `-`: installed apps never update to one).
3. **build**: the desktop app for macOS (Apple silicon and Intel, signed and notarized), Windows and
   Linux (x64 and Arm), each started once, then added to the draft; **manifests**: what the release
   tells installed copies (`latest.json`, and the Electron app's `.yml` files); **server**: the server
   on its own ([above](#a-server-that-updates-itself)), signed with the release key.
4. **publish**: once everything is in it, the release is published, and installed apps and servers
   update to it within hours. If a build fails, the release stays a draft: fix, and release the next version
   (or publish the draft by hand).

Every push to `main`, and every pull request, runs the same checks (`.github/workflows/check.yml`), and
the Tauri workflow rehearses the release's build (unsigned, with an updater key made for the run).

**Setting up the repository, once:**

- **Settings › Environments › New environment** `release`, its deployment tags limited to `v*`
  (add yourself as a required reviewer to approve each release before it is built). Its secrets
  and variables:

  | Secret | What |
  |---|---|
  | `MAC_CERTIFICATE_P12` | Your *Developer ID Application* certificate and key, exported from Keychain Access as a `.p12`, base64: `base64 -i cert.p12 \| pbcopy` |
  | `MAC_CERTIFICATE_PASSWORD` | The password it was exported with |
  | `APPLE_API_KEY_P8` | An App Store Connect API key (Users and Access › Integrations › Team Keys, *Developer* access): the `.p8` file's text |
  | `APPLE_API_KEY_ID`, `APPLE_API_ISSUER` | That key's id, and the issuer id shown above the list |
  | `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | The key installed copies take updates signed with, and its password, from `pnpm --filter @kuraa/tauri tauri signer generate -w kuraa-updater.key` (keep a copy: copies built with its public half take only updates signed with it) |
  | `SERVER_SIGNING_KEY` | The release key that signs the server's archive, from `node scripts/server-signing-key.mjs` (keep a copy: servers built with it take only updates signed with it) |

  | Variable | What |
  |---|---|
  | `TAURI_UPDATER_PUBKEY` | The updater key's public half (`kuraa-updater.key.pub`) |
  | `RELEASE_UNSIGNED` | A platform released unsigned all the same: `win` (or `mac`, or `mac,win`) |

  A release is signed, or not built: a build whose signing secrets are missing fails, and the
  release stays a draft, unless `RELEASE_UNSIGNED` names its platform. Windows is released unsigned
  for now (`win`): SmartScreen warns before the app's first run.
- **Settings › Rules › Rulesets**: a tag ruleset for `v*` that only you may create, update or
  delete, so no one else can start a release.

On macOS, a release must be signed with the same Developer ID as the app installed, or it is not
put in place.

## Checks

```sh
pnpm check       # lint (including the package dependency rules), typecheck, unit and host tests
pnpm test:e2e    # browser and desktop tests; run `npx playwright install chromium webkit firefox` once first
pnpm test:e2e --project web       # the browser tests in Chromium only (or --project webkit, --project firefox)

pnpm test:unit                    # the unit tests without the host's network ones (about 20 s)
pnpm test:integration             # those: hosts, servers, real network connections
pnpm exec vitest related <files> --run   # the unit tests the files' imports reach
pnpm e2e-for [files]              # the browser specs a change reaches (default: this branch's), and why
```

While working and before a merge, the tests a change reaches (`vitest related`, `pnpm test:integration`
for the host, the server and the peers, and the specs `pnpm e2e-for` names); the whole suite, every
spec in every engine, is GitHub's, on each push to `main` ([0193](docs/decisions/0193-tests-for-the-change.md),
[0231](docs/decisions/0231-the-whole-suite-is-ci-s.md)).
`pnpm test` runs two projects, told apart by what a test file does: *integration*, the files that
start a host or a server or open network connections (most of the time), and *unit*, the rest.

The browser tests run in Chromium (`web`), WebKit (`webkit`: Safari, and a webview on macOS and
Linux) and Firefox (`firefox`), the same tests in each ([0122](docs/decisions/0122-every-browser-engine.md)).
GitHub runs them on every push to main and every pull request (the Browsers workflow, a job for each).
There a test that fails is run once more: one that then passes is reported **flaky** (each failed
attempt an annotation on the run, its trace kept), not passed. `pnpm flaky` lists the tests that failed
or were flaky in the Browsers workflow's last 30 runs (`pnpm flaky 60`: the last 60), most often first
([0188](docs/decisions/0188-flaky-tests.md)). On this computer a test is never run twice.
Each worktree's run takes ports and a workspace folder of its own, from the worktree's path (`tests/e2e/env.ts`;
the main checkout keeps 4400), so runs in two checkouts never meet. Two runs in one checkout need their own port,
temporary folder and output folder: `KURAA_E2E_PORT=4472 TMPDIR=/private/tmp/k2 pnpm test:e2e --output
/private/tmp/k2/results` (`KURAA_E2E_DEV_PORT` for dev.spec's).

The desktop tests run the app with its windows hidden, so they do not take over the screen;
`KURAA_SHOW_WINDOWS=1 pnpm test:e2e` shows them, to watch. Each says what it is doing as it goes
(`[tauri-test +1.8s] …`, on stderr), and one that fails carries in its report what every app it ran
said and each app's log (`<data>/logs/kuraa.log`), so a failure on GitHub's Windows or Linux runner can
be read from the report (the Tauri workflow keeps `test-results/` a week); `DEBUG=1` streams what the
apps say as they say it.

| Milestone | Test |
| --- | --- |
| M0 | `pnpm check` |
| M1, M6, M7 | `packages/format-*/test`: identity, locality, oracle, fixed point, fuzz and totality on the 22-file corpus in [fixtures/corpus](fixtures/corpus/); exact round trips and matching for source files in [fixtures/text](fixtures/text/) |
| M2–M5, M9 | `packages/host/test`: headless clients against a real host and git repo |
| M2 | `tests/e2e/collab.spec.ts`: two browsers type into one paragraph, converge and show each other's cursors |
| — | `tests/e2e/cues.spec.ts`: typed markdown cues format the text, and the file keeps that markdown |
| — | `tests/e2e/citations.spec.ts`, `images.spec.ts`, `tables.spec.ts`, `find.spec.ts`: the citation picker and chips, pasted images, tables, find and replace, the outline and going to conflicts |
| — | `tests/e2e/text.spec.ts`: source files are highlighted; Enter, Tab and paste keep indentation and line endings |
| — | `packages/format-pdf/test`, `packages/host/test/components.test.ts`, `tests/e2e/pdf.spec.ts`: a PDF listed with its type and never read as text, opened from the file list and drawn, its text selectable, the file untouched ([0198](docs/decisions/0198-pdfs-a-format-shown-as-it-is.md)) |
| — | `packages/feature-ui/test/pdfText.test.ts`, `packages/host/test/annotations.test.ts`, `tests/e2e/pdf-annotations.spec.ts`: a PDF's passages highlighted, commented on and replied to, kept in your own file beside it named by page, quote and place, drawn again from it ([0202](docs/decisions/0202-highlights-and-comments-on-pdfs.md)) |
| — | `packages/format-pandoc/test/quotation.test.ts`, `packages/host/test/library-sources.test.ts`, `tests/e2e/pdf-quote.spec.ts`: a passage of a PDF quoted in the document last written in, short in the text and long a block quote, cited by the key its name says or by the reference chosen once and kept ([0215](docs/decisions/0215-quoting-a-pdf.md)) |
| — | `packages/format-image/test`, `packages/host/test/writing.test.ts`, `tests/e2e/image-files.spec.ts`: an image listed with its type and opened from the file list, shown whole, at its own size and zoomed; images dropped on a folder, or chosen by its Add images…, added there through the dialog, cleaned and named as they came; a document's image opened from its bar; one dragged onto a document's text with ⌥ shown there; `packages/format-pandoc/test/image-layout.test.ts`: written relative to the document ([0209](docs/decisions/0209-images-a-format-shown-as-they-are.md)) |
| — | `packages/host/test/render.test.ts`, `render-podman.test.ts`, `tests/e2e/render.spec.ts`: documents render to HTML, Word and PDF in Podman, from the live text, never into the workspace, previewed without running anything (Podman ones skipped without it) |
| — | `packages/host/test/search.test.ts`, `tests/e2e/search.spec.ts`: search finds text in every text file and in what is being typed, and opens the match; `tests/e2e/versions.spec.ts`: past versions compared and restored |
| — | `packages/client/test/polish.test.ts`, `packages/format-pandoc/test/editor-help.test.ts`, `tests/e2e/polish.spec.ts`: the shortcuts sheet lists what is bound, errors in plain words, the offline banner, the keyboard file tree, dialogs keeping focus |
| — | `packages/host/test/runner.test.ts`, `tests/e2e/run.spec.ts`: R chunks run on the host, outputs reach every client, interrupt and restart work, files stay untouched, and code cannot see this computer (skipped without Podman) |
| — | `packages/host/test/outputs.test.ts`, `peers.test.ts` (run outputs between devices): outputs published on a signed ref of each device's own, taken by the others (passed on only if signed by the device they came from, the newest kept), shown with where they ran, and cleared everywhere from any device; sent as they happen to devices with the document open, before any publish, believed only from the device that ran them, kept until its commit holds them, and cleared there at once; `link.test.ts`: never sent to a device whose kuraa does not open their channel |
| — | `packages/host/test/sessions.test.ts`: one session per room and one leader (0077): a device leaving and coming back (its room warm, or closed) on either key, a commit or an outside edit arriving at a device that does not lead, the leader leaving while others type, a network split and its healing, the last device leaving; and three devices at random (`KURAA_SESSION_SEED`), each ending in one session, every room and file the same, every edit once; `seed.test.ts`: two sessions started apart would show the text twice |
| M8 | `tests/e2e/tauri.spec.ts`: the desktop app opens a folder, edits and commits while other programs edit the folder and `git pull` into it; survives a reload; joins a shared host; the launcher initialises a plain folder and joins a host |
| — | `tests/e2e/dev.spec.ts`: `pnpm dev` serves a working client with nothing to configure, and Ctrl+C commits pending edits |
| — | `packages/host/test/settings.test.ts`, `tests/e2e/preferences.spec.ts`: one settings model in the hub (read leniently, saved strictly, flags winning), applied by reopening every workspace at the same address; the owner's features only on loopback; Settings and Open a folder… in the browser, through the folder picker |

## Layout

| Package | Role |
| --- | --- |
| `packages/kernel` | Document type registry, hook bus and merging (lines, words, blocks). No DOM, no Node, no formats |
| `packages/run-kit` | The contract between run components: engines (languages), environments (where processes run), tools (toolchains downloaded on request), syncs (the personal backup), reference sources (Zotero), devices (reMarkable) and voices (Kokoro), the policy |
| `packages/engine-r` | Engine component: R, running `r` chunks through `evaluate`, and rendering R Markdown and Markdown (rmarkdown, pandoc, Typst) |
| `packages/env-podman` | Environment component: a locked-down Podman container |
| `packages/tool-tinytex` | Tool component: TinyTeX, for PDFs made with LaTeX, pinned per architecture; reads LaTeX logs for missing packages |
| `packages/sync-git` | Sync component: the personal backup, a git server each save is pushed to and fetched and merged from every few minutes |
| `packages/device-remarkable` | Device component: reMarkable, through its cloud by rmapi-js, paired by each person with a one-time code (kept on their computer); documents added only in Kuraa's own folder on the tablet ([0181](docs/decisions/0181-devices.md)) |
| `packages/references-zotero` | Reference library component: Zotero, by each person's API key (kept on their computer), a copy of each library kept up to date by its versions, searched as `@` is typed; what is cited is copied into the workspace's bibliography ([0177](docs/decisions/0177-reference-libraries.md)) |
| `packages/voice-kokoro` | Voice component: Kokoro, natural voices that read aloud on this computer, run by ONNX Runtime in the host, pronounced by misaki-js (no espeak), each word timed by the model's own durations; its model fetched on request ([0254](docs/decisions/0254-read-aloud-and-voices.md)) |
| `packages/voice-cloud` | Voice component: cloud voices with the person's own key (ElevenLabs, Speechify), one generic voice source over any service a provider module describes (its key, voices and one request); chunks, retries, audio and the timing of every shape services give turned into word marks done once ([0254](docs/decisions/0254-read-aloud-and-voices.md)) |
| `packages/devices` | Feature: Devices, a navigation view of your paired devices: what was sent from the workspace with its marks, notebooks to bring in, and the device's whole library, a document opened in a tab of its own ([0181](docs/decisions/0181-devices.md)) |
| `packages/import-notion` | Feature: a Notion export (HTML) imported, built on Import's extension points: pages as documents, databases as document sets, links between pages kept ([0194](docs/decisions/0194-importing-from-notion.md)) |
| `packages/import-obsidian` | Feature: an Obsidian vault (or any folder of Markdown notes) imported as it is, built on Import's extension points: `[[links]]` and embeds made Kuraa's links and images, callouts, highlights and comments pandoc's ([0197](docs/decisions/0197-importing-from-obsidian.md)) |
| `packages/library` | Feature: the Library, a navigation view browsing your reference libraries (collections, an item's details, Cite at the cursor, Open in Zotero), and cited entries that differ from Zotero updated when asked ([0177](docs/decisions/0177-reference-libraries.md), step 2) |
| `packages/inspector` | Feature: the inspector, a column beside the document of sections other components give (`inspector.sections`), and its own: notes, history, the workspace's notes ([0210](docs/decisions/0210-the-inspector.md)) |
| `packages/run-components` | The run components that ship, for the programs that start a host; the host imports none |
| `packages/editor-kit` | The contract for a format's editor module, and a shown type's view module (types only) |
| `packages/format-pandoc` | Pandoc markdown: schema, position-preserving parser, block-preserving serializer; `/editor`: cues, keys, footnotes |
| `packages/format-rmarkdown` | R Markdown, built only on format-pandoc's extension points; `/editor`: chunk fences |
| `packages/format-text` | The Text file type for scripts, data and settings files, one node per line, highlighted by file name |
| `packages/format-pdf` | PDF, a shown type: PDFs listed and opened, never edited; `/view`: drawn by pdf.js ([0198](docs/decisions/0198-pdfs-a-format-shown-as-it-is.md)) |
| `packages/format-image` | Images, a shown type: images listed and opened, never edited; `/view`: whole, at their own size and zoomed ([0209](docs/decisions/0209-images-a-format-shown-as-they-are.md)) |
| `packages/formats` | `standardTypes` (document types, then shown types), which the host and the web client both load; `/editor`: their editor and view modules |
| `packages/session` | The only package that touches Yjs, y-prosemirror and Hocuspocus |
| `packages/host` | Relay, bridge between rooms and files, committer, git peer, merges (`merging.ts`), devices (`peers/`), hub of many workspaces (`hub.ts`), HTTP API, CLI, run component registry |
| `packages/server` | The server role (`kuraa-host server`, `pnpm server`): a host in workspaces as itself, with its own key and no person ([decision 0099](docs/decisions/0099-servers.md)); its web side, where people sign in from a browser to seats of their own (`web.ts`, `seats.ts`, `tls.ts`: [decision 0170](docs/decisions/0170-signing-in-to-a-server-from-a-browser.md)); and the release's entry, which picks the role. What a server may do is the host's (`peers/`) |
| `packages/client` | The client (Vue): file tree, editor, menu, history, settings ([decision 0016](docs/decisions/0016-vue-client.md)) |
| `apps/web` | Web shell for the client (Vite) |
| `apps/tauri` | The desktop app: a Tauri shell (Rust, `src-tauri`) on the system's webview, the hub in a Node it carries (`src/host.ts`) |
| `scripts/dev.ts` | `pnpm dev`: host under `tsx watch`, client under Vite, one origin |

## Known limits

- Two people typing at exactly the same caret position interleave their keystrokes. Text still
  converges; typing anywhere else in the same paragraph does not interleave.
- Conflicts are kept a block at a time (a whole paragraph), not marked within a sentence.
- The Windows and Linux packages have not yet been run on Windows or Linux; only the macOS one has
  been tested. On Windows the desktop app cannot serve its workspaces' git over HTTP (`git clone` from
  a host's `/git`): the git it ships has no `git-http-backend`.
- Edits made while disconnected are kept and sent on reconnect; if the room's session ended
  meanwhile, they are carried into the new one, but only while the page stays open: edits not sent
  before the page was closed are not carried across a reload.
- Edits not yet committed when the network parts are in both sides' rooms; where both sides then
  edit the same paragraph beside them, the merge keeps a conflict block
  ([0077](docs/decisions/0077-one-leader-per-room.md)). A device that does not lead a room renders
  the file as last committed.
- The corpus does not yet include real working files from the project's first users.
- A repository with sha256 ids cannot be a workspace: libgit2, the host's git, reads only sha1 repositories as
  Kuraa carries it ([0346](docs/decisions/0346-libgit2-the-hosts-only-git.md)).
- Symbolic links in a workspace are listed but never opened or followed, and files not saved as
  UTF-8 (a Latin-1 `.bib`) are not opened for editing ([decision 0037](docs/decisions/0037-host-safety.md)).
- While git is in the middle of an operation in the folder (a rebase, a merge with conflicts), or no
  branch is checked out, nothing is saved: edits wait in the app until it is done. A branch switched
  outside the app moves open files to that branch's version, saving their edits on the old branch.
