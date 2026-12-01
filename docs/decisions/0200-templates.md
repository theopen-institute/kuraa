# 0200 · Templates

**Status: going ahead; step 1 built** (a templates folder, New from template…, Save as template). A
component, `@kuraa/templates` (on by default), built on what the core already gives components: no
change to any contract.

The owner, of the gap analysis against dedicated writing apps, which listed templates among what
Kuraa lacks (*"a templates folder, a default new-document type per folder, starter projects"*):

> "start work on a templates component"

## What is decided

**A templates folder is a folder with `.kuraa-templates.yml` in it** (`templates: true`), as a
document set's folder has its `.kuraa-set.yml` (0142). The file is the folder's own: it moves, is
renamed, is deleted and is merged with its folder, so no setting has to follow the folder, and the
file tree does not list it (the app's `.kuraa-` files never are). A workspace may have several; the
top level is never one. Every document in a templates folder is a template, and so is every document
in a folder inside it. The folder is an ordinary folder in every other way: its templates are edited,
moved, searched and versioned as any document is.

- **Not a folder by name** (a `Templates` folder at the top, found by its name): a name is a word in
  one language, a folder renamed would stop being one, and a folder called that for some other reason
  would become one unasked.
- **Not a workspace setting naming the folder**: a setting does not follow a rename or a move unless
  the component rewrites it, and two devices renaming at once could leave it naming neither.

**New from template…** (a folder's menu in the file tree, and the top level's, ＋'s): a dialog of the
component's own (a panel in `dialog` place, as Import… is) lists the templates, grouped by the folder
they are in, in the file tree's order (each folder's `.kuraa-order`, then by title); one is chosen
and the new document's title typed; its filename is made from the title as New file… makes one
(`pathForTitle`, shown as it is typed). The host half makes it (`POST new`) and the document opens.
Offered only where there are templates.

- **A copy of the template's text as it is now** (its room's, if it is open), with the title given.
  Its other header fields are the template's: a label, a status, keywords, a synopsis are what a
  template is for. Its `document-id` (0182) is not carried over: Links gives a document made with an
  id another document has one of its own, as it gives a copy one, through its `newDocument` hook.
- **Written at once**, not opened as a draft with no file (0097): it has text in it already, as a
  document made by New file… with a title has.
- **Committed as one change**, credited to whoever made it: `New <path> from template <template>`.

**Use as templates folder** and **Stop using as templates folder** (a folder's menu): the file
written, or taken away; its documents stay as they are. A templates folder is marked in the file tree
with a pages icon. A folder inside one is not offered *Use as templates folder*: it is one already.

**Save as template** (a document's menu in the file tree, for a document that is not a template): the
document copied into the first templates folder, as it is now, titled as it is. Where the workspace
has none, a `Templates` folder is made a templates folder with it, in the same commit.

Its host half's routes: `GET templates` (the templates folders, and their templates in order),
`POST new`, `POST save`, `POST folder`, `DELETE folder`. It writes files named
`.kuraa-templates.yml` (`names`) and makes new documents (`create`).

## Steps

1. *Built.* The templates folder, New from template…, Save as template, the folder's mark.
2. **A folder's own template for new documents**: what its ＋ (the core's New document, 0097) starts
   with, chosen on the folder's menu and kept in the folder's `.kuraa-templates.yml`
   (`new: <template>`, followed when the template is renamed or moved, as Compile follows a book's Word
   template, 0106). This needs the core: New document opens a draft with no file and no text, made
   when something is written in it. A feature would say what a new document in a folder starts with
   (on the client contract, an addition: `newText(folder)`, the first to answer having it), and the
   draft would start with that text, written once it is left changed.
3. **Starter workspaces**: a new workspace begun from a template workspace (folders, templates,
   Compile settings, a bibliography), offered where a workspace is made. A matter for the host and
   the hub, which make workspaces, not for a feature in one; to be decided with them.

## Not yet

- **Placeholders** in a template filled as a document is made from it (today's date, the person's
  name, the folder's name): which words to use, and whether they are kept in the text or only filled
  in once, is to be decided.
- Templates of other kinds of file (a data file, a script): a template is a document with a title.
- A templates folder left out of a whole workspace's word counts and targets, and out of Compile where
  a book takes in the folder that holds it (it is a folder like any other there: a document left out
  of a book is left out by hand today).
- New from template from the document's ⋯ menu or a command with keys (0192: what makes documents is
  in the tree's menus).
- A template's companions (comments, its images folder) copied with it.
