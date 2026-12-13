---
status: done
area: components
changes: [0181]
---
# 0245 · New majors of the contracts: run 2.0, feature 3.0, format 2.0

> Follows [0242](0242-what-leaves-the-core-for-components.md), whose steps 4 and 5 need it, and applies
> [0196](0196-components-from-elsewhere.md) §3 (contracts versioned `major.minor`, a component served only on the same
> major) for the first time to a removal. Changes [0181](0181-devices.md)'s split between the core and a device: what
> is drawn into a PDF sent, and read from one, is the device's. No `PROTOCOL` bump; nothing a workspace keeps changes.

**Status: built.** Run 2.0 first, then feature 3.0 and format 2.0, each merged on its own.

The owner chose a major version of the run contract over keeping the core's PDF code as a fallback: *"(a): a major
version change of the run contract."* The audit wanted the core's PDF code (pdf-lib, its fonts, pdf.js) out of the
host, but the core's `devices` service promised it to features (run contract 1.4: `sendable` drew comments and wrote
where a PDF came from, `origin`, `pdfText` and `placeInk` read it). Under 0196 a member taken away is a new major.

## Run 2.0

### What a component written for 1.x meets

**It is refused.** A host speaks run 2.0 alone (`RUN_API_VERSION` 2, `RUN_API_MINOR` 0), and a component is served
only where its major is the host's. A run component built outside this repository against 1.x (an engine, an
environment, a tool, a sync, a renderer, a reference source, a device), and a package whose manifest names
`"run": "1.n"`, is refused when it is loaded, saying it *"was written for version 1 of the run component API; this
host speaks version 2.0"*. It has to be built again against run-kit 2.0. None is known to exist: every run component
so far is in this repository, and each is built with `defineRunComponent`, which stamps the kit's version, so each now
declares 2.0 with no change of its own (engine-r, env-podman, tool-tinytex, sync-git, render-pandoc, office's format
service, references-file, references-zotero, device-remarkable). The test fixtures that write out a component by hand
say 2.

The tags `@since 1.n` are left on the members added during 1.x, as their history: in 2.0 every one of them is there.
What is added from now on says `@since 2.n`.

### What changed

| Where | 1.x | 2.0 |
| --- | --- | --- |
| `DevicesService` (the core's, to features) | `sendable(path, comments)`: the PDF with where it came from written in and the comments drawn in | `rendered(path)`: the PDF as rendered, its title, the workspace's name, and where it came from (`PdfOrigin`), for the device to write in |
| | `origin(pdf)`, `pdfText(pdf)`, `placeInk(page, box)` | gone: the device's |
| `DeviceSend.send` | `send(file, format, name, folder)` | `send(…, folder, { origin?, comments? })`: the device writes where it came from into the file and draws the comments in, and says how many beside their passages and how many at the end (`SentDocument.inMargin`, `atEnd`) |
| `SentItem` | | `origin?`: where it came from, as the file says, given by `sent()` (read once for each item, and remembered) |
| `DeviceInk` | | `about?`: what text it is about (the words under it, the line beside it, what it was near), placed by the component |
| `DeviceContext` | `cacheDir`, `log` | `pdfText(pdf)`: a PDF's text where it lies, as the host's PDF format reads it (below) |
| `SyncGit.run` | the git program, deprecated since 1.5 | gone: the narrow methods (fetch, push, refs, ahead, remotes, settings) are the way, and work on any device |
| `DeviceSend.file` | "the core reads where it came from in it" | kept, a plain read of what is there |

### Where a PDF's text is read: the PDF format, through its type

The host read a PDF's text twice, with pdf.js in each: format-pdf's `text` for search (0213), and its own
`pdf-text.ts`, with each character's place, for ink and comments. Now there is one reader, format-pdf's, reached
through its type as every format is (0207): the shown type gains `layout?(bytes)` (format contract 1.4, an addition):
each page's lines, each character where it lies, in points. The host gives a device's component `DeviceContext.pdfText`,
which asks the shown type that claims a `.pdf` and lays one out, bounded to a minute.

Better than the device reading the PDF with pdf.js itself: it keeps one PDF reader for search, ink and comments
alike, with format-pdf's bundling guards (its worker loaded beside it for the desktop app's bundle), and a device
written by someone else gets PDF text without bringing a PDF library. The cost is that a device's component depends
on the host having a PDF format on: where it is off, placing ink and drawing comments say so, and sending without
comments still works.

### Where the code went

- **device-remarkable** (`origin.ts`, `comments.ts`, `place.ts`): where a PDF came from written and read (pdf-lib), the
  comments drawn as a reMarkable shows them (pdf-lib, fontkit, DejaVu Sans), ink placed by the words of its page. Its
  font is its own asset (`packages/device-remarkable/assets/fonts`), which the desktop app's staging
  (`apps/tauri/scripts/stage.mjs`) and the server's build (`scripts/build-server.mjs`) copy beside the bundle, where
  the host's was.
- **format-pdf**: `pdfLayout` beside `pdfFileText`, one pdf.js reading for both (`@pdf-lib/standard-fonts` for the
  characters' widths, as before).
- **The Devices feature**: sends `rendered`'s PDF with `{ origin, comments }`; reads where each item came from from
  `sent()`, and what ink is about from `about`. It no longer reads any PDF.
- **The host** drops `pdfjs-dist`, `pdf-lib`, `@pdf-lib/fontkit` and `@pdf-lib/standard-fonts` from its dependencies;
  nothing in `packages/host/src` imports them. Its tests keep `pdf-lib` as a development dependency (a renderer of
  their own makes PDFs). Its `assets/` folder is gone.

### The same as before

The PDF sent with comments is the one the host made: a test sends the owner's field note with fourteen comments (a
reply, Greek, Arabic, a highlight alone, one not found, one on the document, eight that fill the margin) and an
origin through the component, and compares it, annotation by annotation (each one's kind, place, colour, writer, text
and drawn appearance), the pages added at the end, and the origin written, with what the host's code made before it
moved (`field-note-sent-before.json`, made at the commit before). Ink is placed as before: the owner's underline,
circle, note and arrow, now from the component's marks.

### Release

A compatibility break, so the next release is a minor one (0.19.x → 0.20.0), as the release-versioning rule asks: a
run component from elsewhere built for 1.x is refused by it. Nothing a workspace keeps, and nothing two devices say to
each other, changes: devices of an older and a newer Kuraa still work together.

## Format contract 1.4

`ShownType.layout?` and `ShownPage` (the kernel's; run-kit's `PdfPage` is the same shape): an addition, made with run
2.0 and carried into format 2.0.

## Feature 3.0 and format 2.0: the type of lines no longer given by the contracts

The audit: *"`createTextType` re-exported by feature-kit and editor-kit from `@kuraa/format-text`: … The contracts
should not depend on a format. Removing a re-export is a contract version change."* The owner: *"do it now. Move it
into the kernel, or into a small helper package if the kernel's 'knows no format' rule argues against that."*

**A small package of its own, `@kuraa/text-type`, not the kernel.** The kernel "knows nothing about any file format",
and a document type of lines (its schema, how it parses and writes a file, which files it claims and how each is
coloured) is a format: the plain-text one, which the general text format (`@kuraa/format-text`) is built on. In the
kernel it would be a format the core could not do without, and the contracts re-exporting the kernel would still be
giving it. So `createTextType`, `TextTypeOptions`, the schema of lines and their reading and writing, and the text
icons move from format-text into `@kuraa/text-type`; format-text keeps its list of text files and its one type, built
on it, and re-exports what its users read of it.

**Published, and shared by name as the contracts are.** A component's own files' type (a feature's annotations, a
codebook, a format of lines from elsewhere) was made with the kits' `createTextType`, which the host and the page give
a component's package by name. So that a package needs no copy of its own now either, `@kuraa/text-type` is built and
published as the kits are (its own version, 1.0; `pnpm build:contracts`), and given by name by the host
(`shared-modules.json`) and the page (`apps/web/shared-modules.ts`). It takes from the kernel alone, which is built
into it, and needs only ProseMirror's model, the page's and the host's (lint).

**What changes for a component written before.**

- **The feature contract is 3.0** (`FEATURE_API_VERSION` 3, minor 0; feature-kit 3.0.0): `createTextType` and
  `TextTypeOptions` are no longer exported by `@kuraa/feature-kit/host`.
- **The format contract is 2.0** (`FORMAT_API_VERSION` 2, minor 0; editor-kit 2.0.0): nor by `@kuraa/editor-kit`.
- **A feature or format built outside this repository against feature 2.x or format 1.x is refused**: a host and a
  page serve a component only on their own major, saying it *"was written for version 2.18 of the feature API; this
  host speaks version 3.0"* (or 1.4 of the format API, 2.0). A manifest naming `"feature": "2.n"` or `"format": "1.n"`
  is refused the same way. It has to be built again against the new kits, importing `createTextType` from
  `@kuraa/text-type` where it used it. Every feature and format in this repository is made with `defineFeature`,
  `defineClientFeature` or `defineFormat`, which stamp the kit's version, so each declares the new major with no change
  of its own; those that used `createTextType` (annotations, the example feature, the host's own settings file) take it
  from `@kuraa/text-type`. The test fixtures written out by hand, the component template (`"feature": "3.0"`,
  `^3.0.0`) and the test kit's peers (`@kuraa/editor-kit` ^2.0.0, `@kuraa/feature-kit` ^3.0.0, `@kuraa/run-kit` ^2.0.0,
  `@kuraa/text-type` ^1.0.0) say so.
- Members marked `@since 2.n` (feature) and `@since 1.n` (format) were added during those majors, and are all there.

The block renderer, theme and style contracts do not change.

### Release

Also a compatibility break for components from elsewhere, and the same next minor release (0.20.0) as run 2.0:
nothing a workspace keeps, or that devices say to each other, changes.
