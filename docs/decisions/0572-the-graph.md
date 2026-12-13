---
status: done
area: research
---
# 0572 · The graph: documents and their links, codes and their documents

Adds to [0096](0096-corkboard-and-outline.md)'s views of a folder and [0182](0182-links-between-documents.md)'s links
between documents. Builds on the workspace's index ([0196](0196-components-from-elsewhere.md), step 14) and
Coding's contract ([0570](0570-kuraa-khaani.md) step 2: `coding.codebook`).

**Status: built.**

> Asked for by the owner (2026-12-09): *"I'd like to create a visualization similar to Obsidian's graph view that shows
> links between documents. Additionally, I'd like a version that works with codes, showing what's linked to what via
> codes. Obsidian's implementation is the guide here. It's beautiful."*

## 1. Two views of a folder: Graph and Code graph

A new component, **Graph** (`graph`, on by default), gives two views of a folder for the main area (`shell.tabs` 2.0),
beside Corkboard, Outline and Text, on a folder's menu and in the views' switch at the view's top right; each, too, of
files chosen together (0150):

- **Graph**: the folder's documents (all through it; the whole workspace from the top level), each a node, and a line
  for each link from one to another (`doc:` links by the id the document carries, relative links by path). Where asked,
  the files documents link to that are not documents (pictures, PDFs: **Attachments**), a link to a path with nothing
  there (a dim node, left out with **Existing files only**), and the **Codes** each document is coded with, as nodes in
  their codebook colour (as Obsidian shows tags).
- **Code graph** (offered where Coding is in use): the codes used in the folder's documents, each in its codebook
  colour, and the documents coded with them, a line from a document to each of its codes, thicker for more codings of
  it there. **Code tree** links each code to the one it is under (dashed), the codes above those used drawn too.
  **Unused codes** shows the codebook's codes used nowhere here. With **Documents** off, codes alone, linked where they
  are **used together**: in one passage (passages overlapping, or one of the document as a whole), or in one document;
  thicker for more times. This is the code co-occurrence network of qualitative analysis tools, from the codings each
  device holds, everyone's.

**Show graph** (⌥⌘G, Ctrl+Alt+G) shows the workspace's graph; **Show code graph** its code graph (no keys).

## 1a. The local graph, beside a document

Asked for next by the owner (the same day: *"Add the local graph too"*). Obsidian's local graph, the open note and what
is linked with it, is a section of the inspector (0210: **Local graph**, about the open document, after its words and
bookmarks, before its history; `inspector.sections` 1.0), drawn anew for each document opened, so clicking a node there
opens that document and the local graph follows it. It shows the document (ringed in the accent) and, out to a
**Depth** (1 to 5 links away):

- **Links**: what it links to (**Outgoing links**) and what links to it (**Incoming links**), and, from those, theirs;
  with the graph's Filters (search, Codes, Attachments, Existing files only). Depth 1 at first.
- **Codes** (where Coding is in use): its codes and the other documents coded with them (a document's codes, and a
  code's documents, are reached either way); with Code tree where asked. Depth 2 at first, so the documents it shares
  codes with show.

**Neighbour links** draws the links between what it reaches too; off (Obsidian's default), only the links it was
reached by. Its settings box is the graph's (Filters, Groups, Display, Forces), over the whole of its frame; its
settings are yours, apart from the views' and the same in every workspace, as a section is not told which workspace
it is in. A button at its top right shows the whole graph (or code graph) in the main area; **Show local graph** opens
the inspector.

## 1b. A header's links, and its fields in a search

Asked for by the owner (2026-12-10), to see the whole of a Kuraa Khaani project as a graph: the method's lines (a field
memo written from observations, a theory memo from a concept map) are its documents' `from:` fields (0570), in their
headers, which the graph did not read; and its kinds (`khaani:`) could not be told apart by colour.

- **A header's links are links,** as Obsidian's links in properties are: a field's value, or one of a list's, that is a
  `doc:` address (`doc:k7f3q2`, `<doc:k7f3q2>`) or the path of a file of the workspace, drawn as a link from the
  document, once, as a link in its text is. Any field, not Khaani's alone: a reading response's `source:` naming a PDF
  of the workspace links to it too (an attachment, where Attachments is on). A value that is anything else is words.
- **A search, and a group, finds a document by its header,** as Obsidian's `[property:value]`: `[khaani]` a document
  whose header has the field, `[khaani:memo]` one with a value having the words (field memos, literature memos and theory
  memos), case aside, quotes around the words allowed; with words or `path:` beside, each must hold. A code, a file and
  a path with nothing there have no header, so none answers. A group of `[khaani:observation]` and one of
  `[khaani:field-memo]` draw a project's kinds in colours of their own; a workspace whose kinds come from another field
  (`kindsFrom:`, 0570) finds them by that one.

The host sends each document's fields as words (text, numbers and yes/no, a list's each; a mapping's left out) with its
path and title. Only the graph reads them so: the workspace's index, and Links' list of what links to a document, still
read links in a document's text alone.

## 1c. A Kuraa Khaani project's graph

Asked for by the owner (2026-12-10): a Khaani project is shown only as its dashboard (0570: its view says it is the
project's only one, 0164's rule), so the Graph view, offered beside a folder's other views, was never offered for a
project. Rather than loosen that rule, the dashboard has a **Graph** button by the project's name: it shows the
project's folder, chosen alone, in the Graph view, as files chosen together are (0150), whose views are not narrowed by
a folder's own. Two things follow, in the core, for any such choice:

- **A folder chosen alone is named as the folder is**, in its pane's tab and at the graph's top, not *1 chosen*.
- **A view asked for by name for files chosen (`showFiles(paths, view)`) is that view or none:** where it is not there
  (its component off) no other is shown in its place, and the asker is told (false), as the dashboard then says to turn
  Graph on in Settings › Components. Before, the one last shown for a selection stood in.

## 1d. Groups a component gives: Khaani's kinds coloured

Asked for by the owner (the same day: *"colour the graph by kind automatically"*). The graph gives a point,
`graph.groups` 1.0 (`@kuraa-writer/graph/contract`, `GRAPH_GROUPS`), where a component gives colour groups of its own:
a label for them together and each group's query (as Groups takes one), colour (`#rrggbb`) and name. Kuraa Khaani gives
its six kinds (`[khaani-type:observation]`, …), each in its line's hue as the dashboard draws it, deep for the kind
written first-hand (observation, reading response, concept map), lighter for what is written from it (field memo,
literature memo, theory memo): a line's two read as one and apart.

- **After the person's own groups:** a document one of theirs finds keeps their colour, so nothing they set is undone.
- **Listed under Groups, each component's with a switch** (*Kuraa Khaani's kinds*), and what each group is called beside
  its colour; switched off, it is off for that graph in that workspace (`givenOff` among the graph's settings, yours, as
  the rest are). On at first: the colours come without anything to set.
- Every graph has them where Khaani is on: the workspace's, a folder's, a project's, and the local graph.

Weighed: Graph reading `khaani-type` itself would tie it to one component; Khaani writing groups into the person's
settings would put them where the person would have to keep them, and lose them on Restore. A point keeps both sealed
(0426), and is open to any component with kinds of its own to show.

## 2. As Obsidian draws it

Its look and handling follow Obsidian's graph view, the owner's guide:

- Laid out by forces (d3-force: links pull their ends together, nodes push each other apart, all is drawn to the middle),
  drawn on a canvas in the page's own colours (its theme's text, muted, accent and background, read again as the theme
  changes). The first time, it flows out from the middle and the view follows it as it settles, until it is zoomed or
  moved by hand. A node's size grows with what it links with (a code's, with its codings).
- The pointer on a node lights it and its neighbours, the lines between them in the accent, and fades everything else;
  its name shows whole over the others. Names fade in as the graph is zoomed in.
- Drag a node (the others follow), drag the background to move, the wheel or a pinch (or + and −, the buttons at the
  bottom right) to zoom, the arrow keys to move, 0 or ⛶ to see everything. A click opens a document or a file (⌘ in a
  tab, ⌥ beside: 0192), a code shows everything coded with it (Retrieve); a right-click gives a menu of those.
- **Graph settings** (the cog at the top right) has Obsidian's four sections, each opened and closed: **Filters** (a
  search: words in a name or path, `path:` for a path alone; the toggles above; Orphans), **Groups** (a query and a
  colour each: the nodes it finds drawn so, the first group that finds one winning), **Display** (Arrows, Text fade
  threshold, Node size, Link thickness) and **Forces** (Center, Repel, Link force, Link distance), and **Restore default
  settings**. Obsidian's Animate (a time-lapse by when files were made) is left out: when a document was made is not
  known without its history.
- The settings are yours (the feature's settings for you, 0205), kept for each workspace (by its id, 0379) and each of
  the two graphs apart.

## 3. Where it reads from

Its host part reads every document from the workspace's index (`kuraa.workspace-index`, which reads each document once
as it changes, for every component) and tells its views when anything is saved, moved, merged or changed on the disk;
nothing is kept. Its page part asks Coding, through its contract, for every document's codings: **`coding.codebook`
1.1** adds `coded()`, each document coded with its codings' codes (a merged code's as what replaces it), where their
passages are and whether a coding is of the document as a whole (Coding's `GET coded`). The graph names Coding's point
in `uses`, so it runs, without its Code graph, where Coding is off.

## What was weighed

- **A graph of its own component, not the Links feature's.** It reads links and codes alike, and a workspace may want
  links without the graph (or a graph from a component of someone else's); a view of a folder is how a component adds a
  way of seeing one (0096).
- **A canvas, not SVG; d3's forces, zoom and drag, not code of its own.** A workspace of a few thousand documents draws
  smoothly on a canvas where as many SVG elements would not; d3's modules (ISC, built into the component) are the
  established way to lay out and handle such a graph, as the owner prefers libraries well tried to code of Kuraa's own.
  Obsidian draws with WebGL (PixiJS); a canvas is enough for Kuraa's workspaces and keeps the component small.
- **The local graph in the inspector, not a pane or a folder view of its own.** Obsidian keeps it in a sidebar beside
  the note; the inspector is Kuraa's place for what is about the open document, follows it as documents are opened,
  and is opened and closed by the person already. A view in the main area would show the document's graph in its place.
- **Animate left out** (above).
