---
status: in progress
area: formats
---
# 0207 · Metadata across formats, and Kuraa's own fields named `kuraa-`

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0766](0766-fields-and-settings-for-every-file.md).
<!-- /made -->

**Status: step 1 built.** Kuraa's own header fields are named with `kuraa-`. The old names are still read,
and are replaced whenever Kuraa writes the field. Where a format with no YAML header keeps its fields, and the
file beside a document for a format that has no place for them, are decided here and held until such a format
is added.

The owner asked: *"at the moment, kuraa metadata is applied to pandoc markdown's yaml headers. In the
future, when we're using other document formats, that may not be possible. How should metadata be handled in
that case? Document format specific, or one generalized external file? Also, should we be namespacing
kuraa-specific metadata keys?"* Of the answer: *"Go ahead with this. Prefix kuraa's own keys."*

## What is decided

### Fields are where the format keeps them, else beside the document, and always through its type

A document's fields are already read and written through its type
([0123](0123-what-a-document-is-its-type-says.md): `DocumentType.header`, `read(text)` and
`write(text, fields)`). No component reads YAML for itself. A type without `header` has no fields (a PDF,
[0198](0198-pdfs-a-format-shown-as-it-is.md)). That stays the one way in. What changes from format to format
is only where the type keeps them:

| Format | Where its fields go |
| --- | --- |
| Pandoc's Markdown, R Markdown (and Quarto, once it opens as a document) | the YAML header, as now |
| AsciiDoc | the document's attributes (`:status: draft`) |
| Org | `#+KEY: value` lines |
| Typst | a `#metadata((…)) <kuraa>` value, or a comment block at the top |
| Word, OpenDocument | the document's custom properties (`docProps/custom.xml`, `meta.xml`), which are typed |
| HTML | `<meta>` elements |
| PDF, images, anything Kuraa does not rewrite | none: a file beside it (below) |

**In the document wherever the format can hold them.** A document's fields travel with it: a link names a
document by the id in its header ([0182](0182-links-between-documents.md)), so it still finds it after the
document is renamed, moved or copied in Finder or with git. They are what other tools read: Pandoc and Quarto
render the title, authors and bibliography from the header, and Word shows its properties.

**Else in a file of its own beside it** (`report.pdf.fields.yml`, plain YAML of the fields), which the core
gives any type without a place for them. It moves, is renamed and is deleted with its file, as a document's
files folder does ([0109](0109-a-documents-own-files.md)) and as a PDF's annotations do
([0202](0202-highlights-and-comments-on-pdfs.md)). A PDF could then be in a set
([0142](0142-document-sets.md)), have a status, and be linked to. Renamed outside Kuraa without its companion,
it loses them. That is why this is the fallback and not the rule.

**Not one file for the workspace.** One file holding every document's fields by path would:

- break every link to a document that is renamed or moved outside Kuraa (git, Finder);
- split the fields anyway, since Pandoc needs the title, authors and bibliography in the document to render it;
- make one file that everyone's edits meet in, where today each document is its own room and its own lines in
  git;
- leave a document copied out of the workspace without its title or id.

**What the contract will need**, when the second kind of place is built: a small set of value kinds every
place can hold (text, number, true or false, a date, a list of texts: what a set's columns already are), with
nesting (authors with affiliations) left to the formats that have it. And a way for a type to say where its
fields are kept (`inline` or `beside`), so Document settings can say so.

### Three kinds of field

| Kind | Named | Examples |
| --- | --- | --- |
| Fields that mean the same everywhere | as everyone names them, never prefixed | `title`, `author`, `date`, `keywords`, `abstract`, `lang`, `bibliography` |
| The writer's own | as the writer, or the project imported, names them | a set's columns, `status`, `label`, `synopsis`, `target-words` |
| Kuraa's own: what only Kuraa reads, kept for its own work | `kuraa-…` | `kuraa-document-id`, `kuraa-linked-by`, `kuraa-linked-by-id`, `kuraa-zotero-note`, `kuraa-<device>-notebook` |

The first kind is not prefixed because other tools are meant to read it. The second is not prefixed because
the names are the writer's, and Scrivener's import already writes them by the names the project gave them
([0116](0116-importing.md)).

The third is prefixed because nothing outside Kuraa should take its meaning from them, and a clash would be
silent. Another tool's `linked-by`, or an Obsidian Zotero plugin's `zotero-…` field
([0197](0197-importing-from-obsidian.md) imports vaults), would be read as saying who keeps a link in step.
Pandoc also passes every field to templates and filters as a variable, so a generic name can be picked up by
someone's template. And components will come from elsewhere ([0091](0091-the-feature-runtime-commands-and-places.md)):
they need a rule that keeps their fields from meeting Kuraa's, or each other's.

**A component from elsewhere names its fields with a prefix of its own**, never `kuraa-`.

**A flat prefix, not a `kuraa:` map.** A header's fields are set one at a time: Document settings writes only
the fields changed, a set writes one column's value, and a merge works field by field. In one map, all of
Kuraa's fields would be one field, so two people changing different ones at once would meet.

### Step 1, as built: Kuraa's own fields renamed

| Before | Now |
| --- | --- |
| `document-id` | `kuraa-document-id` |
| `linked-by`, `linked-by-id` | `kuraa-linked-by`, `kuraa-linked-by-id` |
| `zotero-note` | `kuraa-zotero-note` (and since [0196](0196-components-from-elsewhere.md), step 10: `kuraa-reference-note`, any library's; the two before still read) |
| `<device>-notebook` (`remarkable-notebook`) | `kuraa-<device>-notebook` |

- **One rule, in the kernel** (`fields.ts`): `kuraaField(name)` gives a field's name now;
  `fieldIn(fields, field)` reads it by its name now, else by its name before; `writingFields(fields)` writes
  each by its name now and takes the old name away; `fieldNames(field)` gives both names.
- **Read by either name, indefinitely.** A header with the field by its name now is read by that. Without it,
  the field is read by its name before. Every document written before 0207 keeps working as it was.
- **Written by the name now, the old name taken away**, whenever Kuraa writes the field: an id given to a copy
  or a document linked to, a link made, taken over or unlinked. Pandoc's header renames the field where it is,
  so the header reads as it did, with one line changed. Nothing is renamed for its own sake: no commit no one
  made, and a document no one changes keeps its old name.
- **A restored version** keeps the document's id whichever name either has. Where the id is kept, it is written
  by the name now.
- **Document settings** leaves out the id by both names (the links component's `ownHeaderFields`).
- **Imports**: Notion's never writes a property as one of Kuraa's own fields, by either name, nor as any name
  beginning `kuraa-` (such a property is written `notion-…`). Obsidian's gives each note its id by the name now,
  in place of one it had by either name.

## Compatibility

*Since [0208](0208-what-a-kuraa-must-know.md):* a workspace opened by a Kuraa with these names says so in
`.kuraa/format.json` (`kuraa-fields`). Every Kuraa that reads that file knows these names, as both come in the same
release: it guards the changes after this one. A Kuraa from before 0208 still misreads these, as below.

This changes the files a workspace keeps, and **a Kuraa from before 0207 cannot read what this one writes.** It
does not see `kuraa-document-id`, so to it a document made or copied by a newer Kuraa has no id. If it links to
that document, it gives it a `document-id` of its own. The newer Kuraa reads the name now first, so the older
one's links to that document do not resolve on the newer. A link made by a newer Kuraa is not seen by an older
one as a link at all. So the next release is a minor one (0.x → 0.x+1), and every device of a workspace should
update together.

What an older Kuraa wrote, a newer one reads.

## Contracts

- **The links contract's `ID_FIELD`** is now `kuraa-document-id`. A component that uses the constant needs no
  change. One that writes it should write `idFields(id)`, which takes the old name away too, and read it with
  `idInHeader`, which reads either. No version changes: components are all in this repository for now.
- **The kernel** gains `KURAA_FIELD_PREFIX`, `kuraaField`, `formerFieldName`, `fieldNames`, `fieldIn` and
  `writingFields`: additions.

## Not decided

- **Formats other than Pandoc's**, and **the file beside a document**: built with the first format that needs
  them, and with them the value kinds and where a type says its fields are kept. *Done in [0766](0766-fields-and-settings-for-every-file.md): an Office file's custom properties (`ShownType.properties`), and every other file's fields in its own files' folder (`report.pdf.files/fields.yml`), not a file of its own beside it.*
- **Renaming the old names across a workspace at once** (one commit, or a command in Settings): not offered.
  The old names are read indefinitely, and replaced as documents are written. *Decided against: the old names are read indefinitely and replaced as documents are written.*
- **Whether `target-words`, which only Kuraa reads, is Kuraa's own.** It is left the writer's: they set it in
  Details, and a word target means the same to anyone who reads it. *Decided against: it is left the writer's field, as the item says.*
