# Rendering: HTML, Word, PDF and EPUB

**Export…** in the menu, or ⇧⌘R, opens Export, a dialog over the page, and renders the document as it is now
(R Markdown knitted by rmarkdown, Markdown by pandoc), showing the page in a frame where nothing in the document runs.
Close it to go on writing: it is not kept open beside the document
([0816](../decisions/0816-export-is-a-dialog.md)); **Render** renders it again while it is open. **Export as** PDF,
Word, HTML or EPUB renders that format and saves the file (Export… puts the focus on these;
[0114](../decisions/0114-export-is-the-one-item.md)); while a file is made to be saved, Escape and a click outside leave
the dialog open, and its × closes it. The header's `output:` (or `format:`) settings apply, as do
`toc`, `number-sections`, `reference-doc` and `cover-image` at its top level.

**Export styles** ([0471](../decisions/0471-export-styles.md)) say how a Markdown document looks to its readers, in
every format, kept in the workspace so that everyone who exports it gets the same file. A style is a folder in
`.kuraa/styles/`, its name the style's, with a `style.yml` and the files it names beside it:

```yaml
# .kuraa/styles/manuscript/style.yml
name: Manuscript
mainfont: Literata          # monofont for code
fontsize: 12pt
linestretch: 2
papersize: a4               # a PDF's
margin: 2.5cm               # or top, bottom, left, right (x, y), each a length in pt, mm, cm or in
page-numbering: "1"         # a PDF's, as Typst numbers pages; columns: 2 too
toc: true
number-sections: false
fonts: [fonts/Literata-Regular.ttf, fonts/Literata-Italic.ttf]
format:
  pdf:  { template: page.typ }         # a Typst template exporting conf, as pandoc's own
  html: { css: [manuscript.css] }      # in place of none (pandoc's look stays under it)
  epub: { css: [ebook.css] }           # in place of pandoc's own
  docx: { reference-doc: house.docx }  # a Word template
```

A document takes the style its header names (`style: manuscript`, or the path of a style's YAML file), else the
workspace's default, named in `.kuraa/styles.yml` (`default: manuscript`); a book takes the one its folder's
`.kuraa-compile.yml` names (`style: manuscript`). Its header's own settings win, one at a time. The settings reach a
PDF (Typst, given the style's fonts as well as its own), an HTML page (its fonts embedded) and an EPUB (a stylesheet
after pandoc's own, its fonts embedded) and a Word file (its styles' fonts, sizes and line spacing, its page's size,
margins and columns, page numbers in its footer; the fonts named, not embedded). A style or header that names a Word
template gives Word that template's look instead. A setting a style has wrong, or one it does not know, is left out,
and the render says so. R Markdown takes no style, nor a PDF made with LaTeX.

**Kuraa's own fonts** (Literata, Inter, IBM Plex, Source Serif 4 and the others the app offers for writing) can be named
without bringing their files: the first PDF that names one asks to download them, 16 MB, once ([1159](../decisions/1159-twenty-more-open-questions-books-fonts-and-an-index.md)). In
other formats a font is named, and shows where the reader has it.

**Choosing and editing a style**: Export's **Style** shows the one the document takes and chooses another,
written in its header (`style:`), so its history says how it was exported: the workspace's default, one of the
workspace's styles, one of Kuraa's starting styles (*Manuscript*, *Book*, *Article*, *Plain*, copied into
`.kuraa/styles/` when first chosen), or **None** (`style: none`, pandoc's own look). **Edit…** changes the style in
use for every document that takes it (fonts, size, line spacing, paper, margins, columns, page numbers, contents,
numbered sections), saved as you change it, the page rendered again; **New style…** makes one from it; **Make it the
default** names it in `.kuraa/styles.yml`. A folder's Export has a **Style** that chooses a book's among the workspace's styles.

**Sharing a style**: **Save as file…** saves the style in use as one `.kuraa-style` file (its YAML, or a zip of its
folder when it brings fonts or templates) to send to someone or keep; **Add from file…** adds one (or a style's YAML)
to the workspace's styles, under a name of its own if the workspace has one by that name, and uses it for the
document. A file that is not a style, or brings files a style does not (a program, a place outside its folder), is
refused. A style file, or a style's folder, dropped on Export is added the same way. Components may bring
styles too ([Making components](Making-components.md)): the Style menu offers them under *From components*, and one
is copied into the workspace when it is first chosen, made the default or changed, so a new version of the
component never changes how your documents look. The styles of your other workspaces on this computer are offered
under *From your other workspaces*, as each last committed them, and copied in the same way: an organisation's house
styles can live in a workspace of their own. Where that workspace changes a style later, the copy stays as it is
until you press **Update from …** beside the Style menu, which takes that workspace's files in place of the copy's
(what was changed in the copy is given up). **Save to your styles** keeps the style shown as one of your own, kept
with your settings and offered under *Your styles* in every workspace of yours, on all your computers; saved again
from a copy of it, yours becomes that copy. **Remove from your styles** takes one away from yours; the workspaces'
copies of it stay.

**Your name is the author in what you export** ([0458](../decisions/0458-your-name-in-files-you-export.md)): a PDF's
document information, a Word file's properties, an HTML page's `author` meta tag and an EPUB's creator name you, as
Settings › You has your name, where the document's header names no `author:` (a header's authors are the file's, and
printed under its title). Nothing is added to the page. **Put my name in the file**, in Export beside its
formats, turns it off, for every document and on all your computers, until ticked again
([0484](../decisions/0484-your-name-chosen-where-you-export.md)). Each renderer writes it, given the name for the
formats it says it names an author in (`takesAuthor`); one that takes none leaves its files as it made them.

**Markdown needs no Podman** ([decision 0107](../decisions/0107-rendering-without-podman.md)): the
app's own pandoc (its WebAssembly build) renders it inside the host, seeing only copies of the
document and the workspace files it refers to (images, a bibliography), and Typst's WebAssembly
build makes its PDFs, sealed where nothing of the computer's can be reached, given those copies and
its own fonts ([decision 0113](../decisions/0113-typst-sealed-in-webassembly.md)). So does every
book a folder's Export makes. **Render Markdown where
code runs** (under *Pandoc* in Settings › Running code; `--render-where-code-runs`) sends Markdown to Podman instead, as R
Markdown is: the R image's pandoc, and LaTeX for a PDF whose header asks for it.

**R Markdown renders where code runs.** PDFs are
made with Typst, which the environment has, so no TeX is needed. A header asking for a LaTeX engine
(`latex_engine: xelatex`, `pdf-engine:`) gets TeX as a **tool**: where installs are allowed, the
panel offers **Download PDF with LaTeX** (TinyTeX, about 54 MB, kept once on this computer) and
renders again when it is there; LaTeX packages a document lacks are added when it first needs them
and recorded in `.kuraa/tex-packages.json`, so other computers add them before their first PDF.
Without permission, the PDF is made with Typst and says why
([decision 0045](../decisions/0045-tools.md)). Rendering R Markdown runs where code runs (in Podman, with the workspace
read-only and no network), so it needs `--engine r` and Podman, like running chunks; the panel says
what is missing. A Markdown PDF whose header asks for LaTeX goes there too, where it can. Outputs are kept in the workspace's git folder (`kuraa/cache/renders/`, beside the workspace since [0700](../decisions/0700-a-workspaces-history-beside-its-folder.md)), never beside the document
([decision 0041](../decisions/0041-rendering.md)).
