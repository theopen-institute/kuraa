---
status: done
area: render
---
# 0471 · Export styles: how a document looks to its readers, in every format

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md) and [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).
<!-- /made -->

> Asked by the owner (2026-12-07): *"Pandoc styling. We need a way to define styling choices for pandoc outputs of all
> types. How should Kuraa handle this?"* Then: *"Users should have the option to chose among multiple styles, and
> styles should also be sharable. […] Are kuraa components the right "unit" for sharing themes and export styles? Or
> should it be possible to share them as just data files? Or maybe both?"* Asked whether a style used is copied into
> the workspace, and whether a person's own themes follow them across their devices with this work: *"yes to both"*.
>
> Settles what [0106](0106-a-books-own-settings-and-epub.md) left (*a PDF template, or LaTeX and Typst settings
> (margins, fonts)*) and [0274](0274-typography-for-writing.md) left (*a PDF's or a Word file's faces … a question of
> export styles*). Extends [0041](0041-rendering.md), [0107](0107-rendering-without-podman.md) and
> [0113](0113-typst-sealed-in-webassembly.md). Leaves themes ([0212](0212-theming.md), [0302](0302-light-or-dark-chosen-fonts-the-themes.md))
> as they are, but for step 5.

**Status: decided by the owner (2026-12-07); all five steps built.**

## What was there

A rendered document took its look from its own header alone, a file at a time: HTML a stylesheet (`css:`), Word a
template (`reference-doc:`), EPUB a cover; a table of contents and numbered sections. A book (0106) could name a Word
template and a cover. A PDF, made by Typst, could be styled by nothing: Typst's fonts alone, pandoc's page. Fields such
as `mainfont:` reached pandoc's templates by accident, so worked in HTML, in a PDF only for a font Typst has, in Word
not at all. Nothing was shared between documents, or between people, but by copying the same lines into each header.

## What is decided

### A style is data, separate from the theme

A **theme** is how Kuraa looks to *you* while you write: yours, chosen in Settings › You, never in a workspace (0212).
A **style** (an *export style*) is how a document looks to its *readers*: the workspace's, synced and versioned with
it, because everyone who renders the same commit must get the same file (0081). The two never stand in for each
other; a component may bring a theme and a style that go together.

A style is a YAML file: settings for every format at its top, each format's own under `format:`, the shape Kuraa
already reads in a header (Quarto's).

```yaml
# .kuraa/styles/manuscript/style.yml
name: Manuscript
description: Double-spaced, wide margins, for sending out.
mainfont: Literata
monofont: Courier Prime
fontsize: 12pt
linestretch: 2
papersize: a4
margin: 2.5cm             # or top, bottom, left, right, x, y, each a length
page-numbering: "1"
number-sections: false
toc: false
fonts: [fonts/Literata-Regular.ttf, fonts/Literata-Italic.ttf]
format:
  pdf:  { template: manuscript.typ }   # a Typst template exporting conf, as pandoc's
  html: { css: [manuscript.css] }
  epub: { css: [ebook.css] }
  docx: { reference-doc: manuscript.docx }
```

- **Shared settings are pandoc's own variables** (`mainfont`, `monofont`, `fontsize`, `linestretch`, `papersize`,
  `margin`, `columns`, `page-numbering`, `toc`, `number-sections`), which pandoc's HTML and Typst templates already
  read; EPUB is given them as a stylesheet after pandoc's own, Word as its styles and its page. Each is checked as it is
  read (a length is a number and `pt`, `mm`, `cm` or `in`; a font a family's name), and a setting Kuraa does not know is
  left out, saying so: a style is shared, so it is checked data, as a theme is.
- **Each format may be given a file instead**, for experts: a stylesheet, a Word template, a Typst template. Typst stays
  sealed (0113): a style's template can do no more than a document's own Typst.
- **Fonts a style brings** (TrueType or OpenType; WOFF2 for HTML and EPUB alone) are given to Typst for a PDF, embedded
  in an HTML page and an EPUB, each named as the font file names itself; Word names them and does not embed them.
- **Files a style names are beside it**, relative to its `style.yml`, so a style is one folder.

### Where styles are, and the order they apply in

**Several styles to choose from.** A workspace's styles are the folders of `.kuraa/styles/` (`<id>/style.yml`, its
files beside), its id the folder's name. Later they are offered from elsewhere too (step 4): Kuraa's starting styles, your own,
a host's components.

**Later settings win, a setting at a time**:

1. Kuraa's look, pandoc's defaults as before (an export without a style comes out as it did);
2. the workspace's default style (`.kuraa/styles.yml`: `default: manuscript`), where it names one;
3. the style a book names (`.kuraa-compile.yml`'s `style:`), or a document's header (`style: manuscript`, or the path
   of a style's YAML file, relative to the document), in place of the workspace's default;
4. the style chosen in the Export panel for this export (step 3), in place of those (built as 3: the panel writes it in the header);
5. each setting the document's header gives itself (`mainfont:`, `css:`, `reference-doc:` …).

### Sharing: data files, components one way of bringing them

A style (and a theme) is shared as **data**; a component is **one way of bringing it**, not the only one. A component
is made for code (packages, versioned contracts, sealing, the host's owner adding it); checked data needs none of
that, and a writer sending their house style to a co-author should not have to make a package. Components still suit
whoever publishes a set (a publisher's styles with their fonts, citation styles and templates, versioned and updated
together), and they are where anything that runs belongs. One format, one check, however a style arrives:

- **in a workspace**: shared with its people by syncing, nothing more to do;
- **as a file**: **Save as file…** and **Add from file…** (or dropped), one `.kuraa-style` file: its YAML, or a zip of
  its folder when it brings fonts or templates;
- **between workspaces**: imported as 0415 imports documents, fixed at a commit, updated only by hand: an
  organisation's house styles kept in a workspace of their own;
- **in a component**: a manifest's `exportStyles` beside `theme`, under a point of its own, `kuraa.export-style`
  (`kuraa.style` is a theme's CSS: 0403);
- **yours**: kept with your settings (0205), offered in every workspace.

**A style used is kept in the workspace.** Exporting with your own style, or a host's, copies it into
`.kuraa/styles/` as it is then, so the commit says what the export was made from, a co-author's export is the same as
yours, and a component's update never changes a book unasked. Bringing the copy up to date is done on purpose, as an
import is.

**Anyone may add a style.** Its stylesheet and Typst are for the file exported, never the app's page: Typst is
sealed, and the preview frame runs nothing (0041). So a style needs no owner's leave, unlike a theme's CSS (0212).

## Steps

1. **The engine** (built): styles in `.kuraa/styles/`, the workspace's default, `style:` in a header and a book, the
   order above; the shared settings reaching HTML, EPUB and PDF; a style's own stylesheets, Typst template and Word
   template; its fonts given to Typst and embedded in HTML and EPUB.
2. **Word from the shared settings** (built): the styles of the Word file pandoc writes (as 0439's looks already are)
   given the style's fonts, sizes, spacing and page, where no Word template is named.
3. **Choosing and editing**: in the Export and Compile panels (never Settings), the style in use shown and another
   chosen; a style editor (fonts, size, spacing, paper, margins, headings) with the open document shown in it; Kuraa's
   starting styles (a standard manuscript, a book, an article, a plain one).
4. **Sharing**: Save as file… and Add from file… (`.kuraa-style`); your own styles with your settings; a used style
   copied into the workspace; styles brought by components (`kuraa.export-style`); styles imported from another
   workspace.
5. **Your themes on all your devices**: 0205's `themes/` built, your own themes (with their fonts) kept with your
   settings rather than in each browser; a theme as a zip when it brings fonts, as a style is.

## Step 1, as built

- **render-pandoc's `style.ts`**: the style a render takes found (the header's `style:`, else the workspace's
  default), read through `RendererContext.read` as the document's files are, and checked (`readStyle`); its settings
  given to pandoc as its templates' variables where the header has none of its own, so the header wins (as variables,
  taken as written: metadata would be written as the format's text, a `_` in a font's name escaped inside Typst's
  string); its files copied into the render
  beside the document's, its fonts into `work/fonts/`, which Typst is given (here and as a job, 0300) with its own.
- **HTML**: pandoc's own variables (its `styles.html`), the style's stylesheets after them, its fonts as `@font-face`
  in the page, embedded with the rest. **EPUB**: pandoc's own stylesheet (asked of pandoc as it is), then the shared
  settings as CSS, then the style's own; its fonts embedded (`--epub-embed-font`). **PDF**: pandoc's Typst variables;
  the style's Typst template as pandoc's `template` (a file exporting `conf`). **Word**: the style's Word template
  where the header names none.
- **An EPUB takes the stylesheets its header names** (`css:`), as an HTML page did, in place of pandoc's own; before,
  an EPUB took none.
- **Compile**: `style:` in `.kuraa-compile.yml`, carried in the compile request and written into the book's header.
  The panel carries it as the file says; choosing one there is step 3.
- The render says which style it took (*Styled by Manuscript.*) and what of it was left out.

## Step 2, as built

render-pandoc's `word-style.ts`, after pandoc writes the Word file and 0439's looks are put in, where a style applies
and neither the header nor the style names a Word template (a template's look is Word's own, and the style's settings
are not put over it):

- **Fonts**: every font word/styles.xml takes from the file's theme (its body's, and its headings', Title's and their
  characters') named as the style's `mainfont` for Latin text, the theme's kept for East Asian and complex scripts,
  which a Latin face may not have; the code's (`Verbatim Char`) its `monofont`. Named, not embedded.
- **Sizes**: the text's the style's `fontsize`, every other size the styles give scaled with it (pandoc's are for
  12pt: a heading 1 of 20pt is 21.5pt under 13pt text), as Typst's and HTML's headings follow their text's size.
- **Spacing**: `linestretch` the default paragraph's line spacing (auto, 240 × it), which every style without one of
  its own takes.
- **The page**, in the body's last section, in the order Word's schema has them: `papersize` (the sizes Typst names
  that Word has: A3–A6, ISO and JIS B5, US letter, legal and executive; another is said and left out), `margin`
  (a side not given Word's inch), `columns`.
- **Page numbers**: `page-numbering` a footer of its own (`word/footer-kuraa.xml`, with its relationship and content
  type), centred: Typst's pattern read as Typst reads it, its first counter the page's number (`PAGE`), a second the
  number of pages (`NUMPAGES`), in the counter's kind (1, i, I, a, A), the text between kept: `i / i` is *iii / xvii*.

Tried by hand as well as tested: the file opened in LibreOffice is A5, in the style's fonts, numbered *i / xvii*.

## Step 3, as built

- **The choice is the document's header, not one export's.** Item 4 of the order above (a style chosen in the Export
  panel *for this export*) is built as item 3: the panel's **Style** writes `style:` in the document's header (Preview's
  host part, through `setHeader`), so the commit an export is made from says how it looks (0081's *Files it was made
  from…* holds it), a co-author's export comes out the same, and nothing is kept beside the document for one panel.
  **The workspace's default** takes `style:` away; **None** writes `style: none`, which render-pandoc now reads as no
  style, whatever the default.
- **Kuraa's starting styles**, offered beneath the workspace's own until taken: *Manuscript* (12pt, double-spaced,
  US letter, an inch of margin), *Book* (A5, 11pt, contents first), *Article* (A4, New Computer Modern, numbered
  sections) and *Plain* (pandoc's look with room and page numbers). Their fonts are those Typst comes with (Libertinus
  Serif, New Computer Modern, DejaVu Sans Mono), so a PDF looks as the style says on every computer; Kuraa's own faces
  (IBM Plex, 0274) wait on the PDF fonts below. A starting style is copied into `.kuraa/styles/<id>/` (as it is, with a
  comment saying where it came from) the first time it is chosen, made the default or changed; after that the
  workspace's copy is the style.
- **Editing**: **Edit…** opens the style the document takes (its own, or the default) above the rendered page;
  **New style…** starts from it under a new name, made at its first save (its id from its name, none a starting style
  has) and chosen for the document. Name, description, font and code font (Typst's own suggested), size, line
  spacing, paper, one margin for every side, columns, page numbers, contents and numbered sections; saved into the
  style's file a moment after each change (what else the file says, its fonts, each format's files, its comments,
  kept; a margin of sides of its own kept until one for all is given), checked as render-pandoc checks them, and the
  page rendered again. **Make it the default** names it in `.kuraa/styles.yml`.
- **Compile**: a **Style** select with the workspace's styles, its default and None, kept in `.kuraa-compile.yml`
  (`FILES` now lists the styles). Starting styles and editing are the Export panel's.
- **Its manifest**: Preview now has host routes (`styles`, `choose`, `default`, `save`) and may `workspace.edit` and
  `workspace.header`.

## Step 4, as built so far: a style as a file

- **`.kuraa-style`**: a style's `style.yml` alone, as YAML, where its folder holds nothing else; else a zip of its
  folder (fonts, stylesheets, Typst and Word templates beside its `style.yml`). Read back either way, a style's bare
  YAML (`.yml`) too, and a zip of the folder itself (its files taken from inside it). Checked before anything is
  written: a `style.yml` that is YAML naming settings; only the kinds of file a style brings (YAML, CSS, Typst, Word
  documents and templates, fonts, pictures, citation styles, text); no place outside the folder; hidden files and the
  Mac's `__MACOSX/` left out; at most 64 files and 32 MB unpacked, the sizes checked before anything is inflated.
  What the style says is checked as it renders, as any style's is.
- **Save as file…** in the Export panel saves the style in use as `<id>.kuraa-style` where the person says.
  **Add from file…** adds one to the workspace's styles, whole, in one commit, under an id from its name that no style
  of the workspace or Kuraa's has (its file's name where its YAML names none, then written into it), and chooses it
  for the document.
- **`kuraa.host` 6.2: `readBytes`**: a host part could read only text, and a style's fonts and Word templates are
  bytes; `WorkspaceContext.readBytes(path)` gives a file's bytes as its file has them, null where it is not a file
  here, as `read` does. The fakes give it too (`bytes` given, and kept by `create`). Preview requires 6.2 and may
  `workspace.create`.
- **Dropped**: a style file, or a style's folder (zipped in the page as a style file is, the folder's name its
  file's), dropped on the Export panel is added as **Add from file…** adds one (Preview requires `kuraa.drag` and
  `kuraa.page.files`).

## Step 4: styles brought by components

- **The manifest's `exportStyles`**: folders of the package, each a style as a workspace keeps one (its `style.yml`
  and the files it brings), the folder named as the style is; under a data point of its own, `kuraa.export-style`
  1.0 (theme-kit's table, beside `kuraa.theme` and `kuraa.style`), which the manifest must require. Data, never run.
- **The core loads them** with the component, bounded (in the package, a `style.yml`, hidden files left out, a link
  refused, at most 64 files and 32 MB; two folders of one name refused), and gives them to host parts:
  `WorkspaceContext.exportStyles()`, in `kuraa.host` 6.2 beside `readBytes` (6.2 not yet released). A component
  the host watches while it is being made is loaded again with its styles when they change.
- **Preview offers them** under *From components*, each by its key (`acme.house/memo`) and its component's name. One
  chosen, made the default or edited is **copied into the workspace** (0471's "a style used is kept in the
  workspace"), its files checked as a style file's are, under its folder's name where no style of the workspace or
  Kuraa's has it, else an id from its name; its `style.yml`'s first line says where it came from
  (`# Acme House’s style (acme.house/memo), copied …`), so it is not offered again, and choosing it again takes the
  copy. A new version of the component changes no workspace's copy; bringing one up to date is done by hand, as an
  import is.
- Your own styles with your settings come with step 5's person settings, so that they are built once.

## Step 4: styles imported from another workspace

- **The core lists them** (the owner's choice, of a component reading the other workspaces itself or a list the core
  makes): a hub that is the person's own (never a server's, whose workspaces are other people's) gives each of its
  workspaces' hosts the export styles of its other open workspaces, each `.kuraa/styles/` **as that workspace last
  committed it**, read only, a style's version its folder's git tree (the same while the style is), never its working
  files. Bounded as a component's are (64 files, 32 MB).
- **Given to host parts** by `WorkspaceContext.otherWorkspaces` (`styles()`, `styleFiles(workspace, id)`, `kuraa.host`
  6.2), behind a manifest `may` of its own, `workspaces.styles` (Settings says: *read the export styles of your other
  workspaces on this computer*), which Preview takes.
- **Preview offers them** under *From your other workspaces*, each by its key (`@<workspace key>/memo`, the key 0415's
  imports use) and its workspace's name. Chosen, made the default or edited, one is copied in as a component's is,
  its first line saying where from and at which version (`# Thesis’s style (@…/memo, version <tree>), imported: …`),
  so it is not offered again.
- **Updated only by hand**, as an import is: where that workspace has changed the style since, the panel shows
  **Update from Thesis**, which makes the copy's files that workspace's as it last committed them, in one commit
  (what was changed here given up, as an import's update gives it up). For that, `WorkspaceContext.replaceFolder`
  (`kuraa.host` 6.2, `may` *workspace.delete*): a folder's files made these, those there not among them taken away,
  all or none (never the repository's, a folder holding the core's own files, or one fewer people read). A workspace no longer
  on this computer leaves its copies as they are, with nothing to update from.

## Step 5, as built: your themes and your styles on all your devices

- **0205's `themes/`**, in your settings' store (`~/.kuraa/you/`): each theme of yours a folder,
  `themes/<id>/theme.json` with the fonts it brings beside it under the names its `fontFiles` give them (as a theme's
  .zip holds them), checked as written and as read (theme-kit's `themeProblem`, each font a font, a theme's limits).
  Written in one commit each (`replaceFolder`), so it reaches your other computers as the rest of your settings do,
  and a page there is told (0204's feed) and takes it.
- **The hub's routes**: `GET /hub/api/you/themes`, `PUT /hub/api/you/themes/<id>` (the theme, and its fonts as base64
  in its `fontFiles`' order; none given, those it has: the theme editor saves as it changes, 0405),
  `DELETE …/<id>`, and `GET …/<id>/font?file=`. The owner's, or a seat's person's (0384), as `/hub/api/you` is.
- **The theme you chose is a setting of yours** (`theme`: a host's or one of yours, with the theme then, or
  `{ from: 'app' }`), so it follows you, and may be set differently on a device as any setting of yours may (0239).
  **Light or dark stays each device's** (0302: a laptop in the dark, a phone in the sun).
- **The page** (`theme.ts`): where the hub keeps your settings, your themes are kept there; the browser keeps a copy
  of the list, shown at once as a page opens, and has their fonts from the store. The first time, the themes this
  browser kept are added (one whose id the store has for another theme under an id of its own; one whose fonts this
  browser could not keep, as on a shared computer, as it was shown here, without them), and the theme chosen here
  fills in yours where you have none. A theme made on a computer has a random id (`own-<8>`), so two made apart never
  meet. Elsewhere (a host that is not yours), this browser keeps them, as before.
- **Your own export styles**, kept beside them in the store's `styles/`, as a workspace keeps its own. The core lists
  them with your other workspaces' (step 4), marked `yours`, read the same way (as the store last committed them, a
  style's version its folder's tree); so Preview offers them under *Your styles* in every workspace of yours, copies
  one in when it is used (its first line `# Your style (@<store's key>/memo, version …), one of yours: …`), and shows
  **Update from your styles** where yours has changed since.
- **Kept as yours by hand**: **Save to your styles** beside the Style menu keeps the workspace's style shown as one
  of yours (its files, its first line left out), in place of the one of yours it came from where it did, else under
  its id, or one like it, that none of yours has; its copy here then says it is one of yours, at the version kept.
  **Remove from your styles**, on a copy of one of yours, takes that one away from yours; copies stay as they are.
  Written by `WorkspaceContext.otherWorkspaces.keepYours` and `removeYours` (`kuraa.host` 6.2), behind a `may` of
  their own, `you.styles` (*keep export styles as your own, offered in every workspace of yours*), which Preview takes:
  writing your settings is more than reading your workspaces.

## Not decided here

- Whether an export with no style keeps pandoc's look or takes a Kuraa look of its own (IBM Plex): it keeps pandoc's
  until the owner says otherwise; the starting styles (step 3) offer Kuraa's. *Decided against: [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md), it keeps pandoc's.*
- Kuraa's bundled faces in a PDF: they are WOFF2 split by script, which Typst cannot read; a PDF takes them once they
  are fetched as OpenType, as Typst's own fonts are (0135). *Done in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).*
- R Markdown, rendered by R's own script (0041): styles reach it later. *Decided against in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).*
- LaTeX PDFs, made where code runs: with R Markdown. *Decided against in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).*
- Lua filters: code, so a component's, through the run contract, if ever. *Decided against: code, so a component's through the run contract, not a style's.*
