---
status: done
area: formats
changes: [0207, 0646, 0764]
---
# 0766 · Fields and settings for every file

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1008](1008-the-main-panels-drawn-by-the-core.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md), [1115](1115-ten-more-open-questions-books-fields-and-gestures.md), [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md) and [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

**Status: built.** Every file has Document settings: its fields, wherever it keeps them, and in a shared workspace its
permissions. A file's right-click menu offers **Document settings…** for any file, and no longer **Permissions…**,
which Settings › Document says and changes. A folder's menu keeps its **Permissions…**. Fields of a file whose format
has no header are kept in the file where it can hold them (a Word or OpenDocument file's custom properties), else
beside it, in its own files' folder (`report.pdf.files/fields.yml`). This builds what [0207](0207-metadata-across-formats-and-kuraas-own-fields.md)
held until a format needed it.

The owner, of a file's right-click menu offering both **Document settings…** and **Permissions…**: *"isn't
permissions here redundant, now that permissions are in the document settings menu?"* It was, for a document. For a PDF,
an image or an Office file the menu offered no Document settings: they had no header, so "no settings". The owner: *"Why
don't pdfs/docx/images have settings? The fact that they have permissions prove that this is false. They don't have
yaml built into the header, but elsewhere we discussed that they could receive metadata fields in another way"*. Of the
two steps proposed (the menu; the fields 0207 held), *"do both steps"*.

## What is decided

### Every file has settings; a file's permissions are in them

- **Document settings… is in every file's menu**, whatever its kind, and in the command palette where a file shown as
  it is (a PDF, an image, an Office file) is open. Settings › Document is of that file: its fields, and in a shared
  workspace its permissions, said with **Change…** where you may change them ([0646](0646-a-documents-permissions-in-its-settings.md),
  [0656](0656-a-documents-permissions-in-the-body-of-its-settings.md), [0691](0691-a-documents-permissions-said-in-its-settings.md)).
- **A shown file's ⋯ menu has Document settings…** too ([0764](0764-a-shown-files-bar-where-the-formatting-bar-is.md)
  left it out, as such a file had no settings then).
- **A file's menu no longer has Permissions…**: it was a second way to the same dialog. 0646 kept it in the menu for
  files and folders alike; a folder, which has no settings, keeps it.

### Where a file's fields are kept

As 0207 said, through its type, in the file where its format can hold them, else beside it:

| A file | Its fields | Shown in |
| --- | --- | --- |
| A document whose type has a header (Pandoc's Markdown, R Markdown) | its header, as before | its format's form |
| A Word, Excel, PowerPoint or OpenDocument file | its custom properties, in the file | the fields form |
| Any other (a PDF, an image, a text or source file) | `<file>.files/fields.yml`, YAML | the fields form |

- **Beside it, in its own files' folder**, not a file of its own beside it as 0207 had it (`report.pdf.fields.yml`). A
  file's own files' folder ([0109](0109-a-documents-own-files.md)) already moves, is copied, deleted, carried across
  workspaces and shared with it (it takes the file's permissions and space), and the inspector keeps its notes there:
  nothing new to carry. The YAML is kept as typed, its comments and order with it; with no field left, the file goes.
- **In an Office file, its custom properties** (`docProps/custom.xml` in a Word, Excel or PowerPoint file;
  `<meta:user-defined>` in an OpenDocument file's `meta.xml`), where Word and LibreOffice show them (File ›
  Properties). Each holds one value, text, a number, or yes or no: a list, or fields within a field, is refused in words.
  The rest of the file is left as it was. The format says so through its shown type, **`ShownType.properties`**
  (`ShownProperties`: where, `read`, `write`; kuraa.format 4.9), which format-office gives.
- **An Office file open in LibreOffice keeps what Document settings set meanwhile.** LibreOffice writes the properties
  it read when it saves; its service saves the file with the disk's properties in place of those, and tells a file
  changed elsewhere by what it holds besides its properties, so properties set while it is open are neither written
  over nor taken for someone else's edit.

### One form for every file's fields

The form Pandoc's header was edited in (fields to fill in, or YAML; fields offered by group; a field of your own by
name) is **feature-ui's** (`@kuraa-writer/feature-ui/header-form`), no longer format-pandoc's: Pandoc's page half draws
it in its words (*Header*, what Pandoc reads), and the core draws it for any other file in its own (*Fields*, where
they are kept). It writes what was changed as Settings closes. A file's fields are written by the host (`POST
/api/fields`, the YAML whole; `GET` reads them, wherever kept), committed, credited to who changed them; refused (not
yours to change, a list in an Office file), the form says why and asks whether to let the changes go.

The fields offered are those that mean the same everywhere (0207): title, author, date, status, keywords and abstract
for a file beside which they are kept; status and date for an Office file, whose own title and author are its built-in
properties.

## Not decided

- **An Office file's built-in properties** (its title, author, subject, keywords: `docProps/core.xml`, `meta.xml`'s
  Dublin Core) as the fields that mean the same everywhere: shown and set with its custom ones, or left to Word.
  *Settled by [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md): shown and set with them.*

## Later

- **Fields of a file without a header read by what reads a document's**: the workspace's index (sets' columns, a
  status in the outline, a link to a PDF by its id) reads a document's header alone; a PDF's fields are kept and shown,
  not yet listed there. *Done in [1115](1115-ten-more-open-questions-books-fields-and-gestures.md) and, for
  a link to a PDF by its id, [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).*
- **A PDF's or an image's title from its fields**, shown in the file list in place of its file's name, as a document's
  is. *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md).*
- **Undo for a file's fields** set from Document settings, as a header's change is undone in its document (0063).
  *Done in [1115](1115-ten-more-open-questions-books-fields-and-gestures.md).*
