---
status: done
area: apps
changes: [0107, 0113, 0127]
---
# 0135 · A smaller desktop download: pandoc and Typst when first needed, and a Node of our own

> Changes [0107](0107-rendering-without-podman.md) and [0113](0113-typst-sealed-in-webassembly.md) (pandoc and
> Typst came with the app) for the Tauri app ([0127](0127-a-tauri-shell.md)).
>
> *A Node of our own set aside by [0280](0280-a-smaller-code-update-and-a-steadier-shell.md): `build-node.mjs`, the
> Node workflow and its release `node-v24.20.0-kuraa` removed; the app carries nodejs.org's Node while the desktop and
> mobile hosts move to Bare, to be looked at again once Bare is tested there.*

The owner, shown what the Tauri app's 88 MB download is made of (Node 37 MB, pandoc 16, git 14, Typst 10,
its fonts 6, the shell 1): *"slim down node, and make pandoc/typst/fonts install on demand"*. Not every
person renders, nor on every device; and Node carried data and parts the hub never uses.

## pandoc and Typst, fetched when first needed

- **The renderer says what it downloads** (`Renderer.downloads` in run-kit, a `RendererDownload` each:
  what it is, how big, whether it is here, how to fetch and remove it). `@kuraa/render-pandoc` has two:
  **pandoc** (pandoc.wasm, 17 MB), and **Typst** (typst.ts's module and glue, 11 MB, with its fonts,
  10 MB).
- **A render asks for what it lacks** rather than failing: with no pandoc, `render` answers with `needs:
  { tool: 'pandoc' }` (a PDF, once pandoc is here, `typst`), as a render already asked for LaTeX. The
  Preview shows *Download pandoc (about 17 MB)*, follows the download, and renders again once it is
  here. Nothing is unavailable meanwhile: the render buttons stay.
- **Listed with the tools** (Settings › Components › Tools), downloaded and removed through the same
  routes (`/api/tools`, `render-downloads.ts`), but **whether or not code runs here**: they run in the
  host and run no one's code, unlike the tools, which install through the environment. `ToolInfo.always`
  says so to the client. One download of each at a time, for every host in the process.
- **Checked, kept once per computer**: each comes from where `packages/render-pandoc/src/sources.json`
  says (pandoc's GitHub release; typst.ts's npm package, against the lockfile's own integrity hash; the
  fonts from typst-assets, each by its sha256), and is kept in the render-tools cache folder `where.ts`
  already looked in, made whole under another name before it takes its own. `scripts/fetch-render-tools.mjs`
  (a checkout's) reads the same `sources.json`.
- **Importing** (0116) needs pandoc too: without it, the import says to download it (Settings, or by
  rendering once).
- **The Tauri app carries neither.** The Electron app (until it goes) and the server's release still do.

## A Node of our own

`apps/tauri/scripts/build-node.mjs` builds Node from nodejs.org's source (checked) with ICU's English data
only (`small-icu`) and without npm, Corepack, Amaro (TypeScript), the inspector and SQLite: the hub
formats numbers and compares names in English, and normalises Unicode (all of which small-icu has); it
uses none of the rest. The page runs in the system's webview, with the system's own ICU. Packed as
nodejs.org packs its builds.

The **Node workflow** (`.github/workflows/node.yml`, run by hand when `NODE_VERSION` changes) builds it on
each platform the app ships on and publishes the archives, with their checksums, as a release of its own
(`node-v<version>-kuraa`, which is not a version of Kuraa). `fetch-node.mjs` takes ours for every target
whose checksum is pinned in its `SLIM`, and nodejs.org's otherwise (or with `KURAA_NODE=official`).

Two things Node's build needed: GCC 12 on Linux (Ubuntu 22.04, whose glibc the app's Linux builds need
already, has 11), and, on Windows, genccode's `-c <cpu>` in Node's small-icu rule, which ClangCL needs and
only its full-icu rule passes (`build-node.mjs` adds it, and stops if the rule has changed).

**What it saved** (Node 24.20.0): on a Mac, `node` 58 MB unpacked where nodejs.org's is 116 MB; on Windows
55 MB. The Mac app's zip went from 55 MB to 38 MB (88 MB before pandoc and Typst were fetched when needed).
Sorting by the hub falls to ICU's root collation, the same for every language, and dates it writes for
another language come out in English, as the app's words do.

**What small-icu does not have, found later.** ICU's word breaker: making an `Intl.Segmenter` in this
Node crashes it outright (signal 11, no word said), and Search by words
([0154](0154-search-by-words.md)) used one, so the desktop app's hub stopped on the first document it
indexed. Search now asks first (`process.config.variables.icu_small`) and, without the word breaker,
cuts words by Unicode's letters and digits (the same words, but Thai, Lao, Khmer and Burmese, which need
its dictionaries, are cut at spaces alone). Whether the app should carry ICU's full data instead (about
30 MB more, built by the Node workflow) is not decided. And a hub that stops without a word is now said
in the log (Help › Show Log File) with how it went: its exit code or signal, or that it closed its
output while running (`host.rs`).

## Not done

- **git** (14 MB) still comes with the app: it is what makes every device run the same git, and no one
  need install one. *Done in [0288](0288-the-desktop-app-brings-no-git-program.md).*
- Typst's fonts are fetched with Typst, not one by one as documents use them.
