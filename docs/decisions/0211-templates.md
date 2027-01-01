---
status: in progress
area: components
---
# 0211 · Templates

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1109](1109-ten-more-open-questions-answered.md), [1111](1111-ten-more-open-questions-answered-again.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md) and [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

**Status: going ahead; steps 1 and 2 built** (a templates folder, New from template…, Save as
template; a folder's template for new documents). A component, `@kuraa/templates` (on by default);
step 2 adds one hook to the feature contract (`draftText`, version 2.6). Joined with shapes by
[0591](0591-templates-and-shapes-joined.md): a draft begins with its shape where its folder names no template, a folder
may name a shape in place of a template (`shape:`), the workspace's shapes are offered beside the templates, and
templates are set aside from the documents of their shape.

The owner, of the gap analysis against dedicated writing apps, which listed templates among what
Kuraa lacks (*"a templates folder, a default new-document type per folder, starter projects"*):

> "start work on a templates component"

and, of step 2 as proposed below: *"Continue with step 2"*.

## What is decided

**A templates folder is a folder whose `.kuraa-templates.yml` says `templates: true`**, as a
document set's folder has its `.kuraa-set.yml` (0142). (The file says one more thing, a folder's
template for new documents, below: one saying only that does not make a templates folder; nor does
one that is empty or does not parse.) The file is the folder's own: it moves, is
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
  template is for. Its id (`kuraa-document-id`, 0182, 0207) is not carried over: Links gives a document made with an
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

**A folder's template for new documents** (step 2). **Template for new documents…** (a folder's
menu, and the top level's, where there are templates) opens the same dialog, its list headed by
*Nothing: a blank document*, the folder's choice chosen; saved, the folder's `.kuraa-templates.yml`
says `new: <template>` (the top level's is `.kuraa-templates.yml` at the top, which says only that).
A new document made in the folder by the core's New document (＋, with the folder shown; *New
document inside*, 0147) then begins with that template:

- **A draft still** (0097): the template's text as it is now, its title taken away, so the page shows
  the title's place with the cursor in it, as for any new document; its other fields and its text
  kept; an id of its own from Links. Nothing is written until something is typed; a draft left
  untouched leaves nothing behind. Once something is, its name follows its title, as any new
  document's does.
- **The core asks; a feature answers** (`FeatureSession.draftText(path)`, host side, `@since 2.6`):
  as a draft's room opens, the features in use are asked in turn what it begins with, the first to
  give text having it. The host takes that text, sets the fields features give a new document
  (`newDocument`, 0182) in its header, and begins the room with it, as it already began a draft with
  those fields alone. On the host and not the client, so it is the same for every device and page
  opening the draft, and the template is read as its room has it. An addition, so the contract's
  minor is bumped (0196): a feature written for 2.6 is refused by an older core.
- **Of the draft's own kind only**: New document makes a Markdown document, so a Markdown template
  applies; an R Markdown one named for the folder leaves its new documents blank.
- **The folder alone**, not the folders inside it: a part's chapters may want another template than
  the part's. *Since [1111](1111-ten-more-open-questions-answered-again.md), the folders inside it too, until one chooses for itself.*
- **Followed**: the template renamed or moved here (or a folder it is in), the file names it there;
  deleted here, the file forgets it (and goes, if it said nothing else), each in a commit of its own,
  once, by the device that did it, as Compile follows a book's Word template (0106). A template moved
  out of every templates folder is still named, but no longer a template: new documents are blank
  until it is one again or another is chosen.
- **New file…** (a kind chosen, then a title, 0116) still makes an empty document of that kind; New
  from template… is there for another template than the folder's.

Its host half's routes: `GET templates` (the templates folders, their templates in order, and each
folder's template for new documents), `POST new`, `POST save`, `POST folder`, `DELETE folder`,
`POST default`. It writes files named `.kuraa-templates.yml` (`names`), makes new documents
(`create`), and answers `draftText`.

## Steps

1. *Built.* The templates folder, New from template…, Save as template, the folder's mark.
2. *Built.* A folder's template for new documents, as above. (Proposed on the client contract; built
   on the host's, where a draft's room is begun, beside `newDocument`.)
3. **Starter workspaces**: a new workspace begun from a template workspace (folders, templates,
   Compile settings, a bibliography), offered where a workspace is made. A matter for the host and
   the hub, which make workspaces, not for a feature in one; to be decided with them.

## Not yet

- **Placeholders** in a template filled as a document is made from it (today's date, the person's
  name, the folder's name): which words to use, and whether they are kept in the text or only filled
  in once, is to be decided. *Done in [1109](1109-ten-more-open-questions-answered.md).*
- Templates of other kinds of file (a data file, a script): a template is a document with a title.
- A templates folder left out of a whole workspace's word counts and targets, and out of Compile where
  a book takes in the folder that holds it (it is a folder like any other there: a document left out
  of a book is left out by hand today). *Done in [1109](1109-ten-more-open-questions-answered.md).*
- New from template from the document's ⋯ menu or a command with keys (0192: what makes documents is
  in the tree's menus). *Decided against in [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md): documents are made from the file list.*
- A template's companions (comments, its images folder) copied with it.
  *Done in [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md), for its pictures; its comments are about the template.*
- A folder's template for new documents taken by the folders inside it. *Done in [1111](1111-ten-more-open-questions-answered-again.md).*
- New document making a document of the template's kind (an R Markdown template for an R Markdown document).
  *Done in [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md).*
- *Template for new documents…* in ＋'s menu, which is for making: the top level's menu and ＋'s are
  one list for features today. *Known limit.*
