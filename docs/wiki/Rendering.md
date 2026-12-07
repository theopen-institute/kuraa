# Rendering: HTML, Word, PDF and EPUB

**Export…** in the menu, or ⇧⌘R, renders the document as it is now (R Markdown knitted by
rmarkdown, Markdown by pandoc) and shows the page beside it, in a frame where nothing in the document
runs; **Update when saved** renders it again each time it is saved. **Export as** PDF, Word, HTML or EPUB
renders that format and saves the file (Export… puts the focus on these; [0114](../decisions/0114-export-is-the-one-item.md)). The header's `output:` (or `format:`) settings apply, as do
`toc`, `number-sections`, `reference-doc` and `cover-image` at its top level.

**Your name is the author in what you export** ([0457](../decisions/0457-your-name-in-files-you-export.md)): a PDF's
document information, a Word file's properties, an HTML page's `author` meta tag and an EPUB's creator name you, as
Settings › You has your name, where the document's header names no `author:` (a header's authors are the file's, and
printed under its title). Nothing is added to the page. Settings › You › **Put my name in files I export** turns it off.

**Markdown needs no Podman** ([decision 0107](../decisions/0107-rendering-without-podman.md)): the
app's own pandoc (its WebAssembly build) renders it inside the host, seeing only copies of the
document and the workspace files it refers to (images, a bibliography), and Typst's WebAssembly
build makes its PDFs, sealed where nothing of the computer's can be reached, given those copies and
its own fonts ([decision 0113](../decisions/0113-typst-sealed-in-webassembly.md)). So does every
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
([decision 0045](../decisions/0045-tools.md)). Rendering R Markdown runs where code runs (in Podman, with the workspace
read-only and no network), so it needs `--engine r` and Podman, like running chunks; the panel says
what is missing. A Markdown PDF whose header asks for LaTeX goes there too, where it can. Outputs are kept in `.git/kuraa/renders/`, never beside the document
([decision 0041](../decisions/0041-rendering.md)).
