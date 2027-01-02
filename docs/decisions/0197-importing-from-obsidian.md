---
status: done
area: formats
---
# 0197 · Importing from Obsidian

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md) and [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md).
<!-- /made -->

**Status: built.** An Obsidian vault, or any folder of Markdown notes, becomes a folder of the
workspace through **Import…**, as it is:

- its folders become folders;
- its notes become documents, keeping their properties;
- its `[[links]]` and Markdown links between notes become links by a permanent id
  ([0182](0182-links-between-documents.md));
- the images and files its notes show come with those notes (0109);
- Obsidian's own Markdown (callouts, highlights, comments, block ids) is made what pandoc reads.

It is a component of its own, `@kuraa/import-obsidian` (on by default), built on Import's extension
points as Notion's is ([0194](0194-importing-from-notion.md)). It does what
[0116](0116-importing.md) left for later: "Importing Markdown folders (Obsidian, Ulysses)".

The owner, after the Notion import: *"okay, how about an obsidian import now. Can that be handled?"*

## What is decided

### What is a vault

- **What is recognised.** A vault is a folder with Obsidian's settings in it (`.obsidian/`). Any
  folder of Markdown notes is taken as one too, as Obsidian would open it. It may be dropped, chosen
  as a folder or as a .zip of the folder, and one note may be chosen alone.
- **Order of sources.** It is offered after Notion, so a Notion export in Markdown is still refused
  as such (0194).
- **What is sent.** Everything in it but what it hides: any file or folder whose name begins with a
  dot. That leaves out its settings (`.obsidian`), its trash (`.trash`) and a git folder. A vault's
  settings and plugins are Obsidian's, not the workspace's.
- **What it is called.** It is named by its folder.

### Its folders and notes

- **Order.** Folders come first, then notes and files, each by name, as Obsidian lists them. A
  folder left with nothing in it once its files went to the notes that show them (an attachments
  folder) is not made.
- **A note** is a document titled by its file's name, as Obsidian titles it, or by its `title`
  property where it has one.
- **Properties.** A note's properties (its YAML header) are kept as they are: `tags`, `aliases` and
  any others. Only `title` is taken as its title, and it is given its `document-id`. Properties that
  cannot be read as YAML are kept at the top of its text, as a `yaml` code block, and the result
  says so.
- **File names.** Its file is named from its title as the app names one (`Ada, Countess of
  Lovelace` → `ada-countess-of-lovelace.md`). Links go by id, so nothing depends on names.

### Links, as Obsidian finds what they name

A link names, in this order:

1. a path from the vault's top or from the note's folder (`Projects/Engine`, `../Daily/x.md`);
2. else a file of that name anywhere in the vault (a note by its name without `.md`), the one
   nearest the note first, then the shortest path. A name with a path in it (`sub/Notes`) names a
   file whose path ends so.

Case is not minded.

| In Obsidian | In Kuraa |
| --- | --- |
| `[[Note]]` | `[doc:k7f3q2](doc:k7f3q2)`, the note's title as it is now (0182) |
| `[[Note\|words]]` (`\|` escaped in a table) | `[words](doc:k7f3q2)` |
| `[[Note#Heading]]`, `[[#Heading]]` | `[Note > Heading](doc:k7f3q2#heading)`, the heading as pandoc names it (`pandocIdentifier`, now in Links' contract) |
| `[[Note#^block]]` | a link to the note: Kuraa has no blocks' ids |
| `[words](Other%20note.md#Heading)` | `[words](doc:…#heading)` |
| `![[image.png]]`, `![[image.png\|300]]`, `\|300x200`, `\|alt words` | `![](…)`, with `{width=300px}` (and `height`), or the words as its alt |
| `![](attachments/image.png)` | the same, the image among the note's files |
| `[[report.pdf]]`, `![[report.pdf]]` | `[report.pdf](…)`, a link to the file among the note's files |
| `![[Note]]` | a link to the note: one note is not shown inside another. The result counts them |
| a link to nothing in the vault | its words. The result counts them |

**Files a note shows or links to** go in its own files folder (0109). A file several notes show is
copied to each, as each document's files are its own. A file no note shows is kept where it was.

### Obsidian's own Markdown

- **Callouts** (`> [!note]- Title` and the quote's lines after it) become fenced divs as Quarto
  writes them, `::: {.callout-note title="Title"}`, so their kind is kept. A callout in a callout
  gets a shorter fence than the one around it. Folding (`+`, `-`) is not kept. A link in a title
  keeps only its words.
- **Highlights** (`==words==`) become `[words]{.mark}`.
- **Comments** (`%%words%%`) become HTML comments, hidden as Obsidian hides them.
- **Blocks' ids** (`^abc123` at a line's end, or on a line of its own) are taken away.

Fenced code, code spans and math (`$…$`, `$$…$$`) are never changed. The rest is Markdown that
Obsidian and pandoc read alike: headings, emphasis, lists, task lists, tables, footnotes, math and
`#tags`, which stay words.

**Said and left:**

- canvases and bases (`.canvas`, `.base`), kept as files, which Kuraa does not show;
- links to notes not in the vault, and notes embedded in notes, each counted.

### Not yet

- Notes shown inside notes (transclusion), and links to blocks. *Partly built in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md); left: links to blocks.* *Done in [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md).*
- Folding of callouts. *Known limit.*
- Dataview queries and other plugins' blocks, which stay as code blocks. *Known limit.*
- A shared attachments folder kept as one: each note's files are its own. *Known limit.*
- Ulysses' and Bear's exports. A folder of their Markdown imports as any folder of notes, but their
  own marks are not read. *Decided against in [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md).*
