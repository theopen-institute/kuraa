---
status: done
area: components
---
# 0426 · Every component sealed, reaching the app only through hooks

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0434](0434-feature-kit-split-by-part-old-majors-served.md) and [0523](0523-katex-scoped-as-the-page-is-built.md).
<!-- /made -->

**Status: decided (2026-12-06); built: every component sealed, the end step done ("The end, as built", last of the notes below).** The owner took every recommendation (the questions at the end); for the eleventh, references-file stayed the host test's fixture until a CSL JSON file on the computer was wanted as a library, which it was on 7 December: a component since ("references-file, a component", at the end of the notes). Built in the order of §4, from step 0.

It carries [0424](0424-the-sidebar-a-component-its-point-the-shells.md)'s seal from the sidebar to every other
component, by [0418](0418-the-core-the-shell-and-surfaces.md)'s model: the core holds the fundamentals, and a component
reaches the rest of the app only through hooks (points contributed to, services called, events listened to), each
versioned, declared once, named in the manifest and gated by `may`. The editor is its own track
([0423](0423-the-editor-a-component-its-contract-apart.md)), and the components that read it wait for its steps 1–3.
The rename the building waited for is done ([0425](0425-packages-named-kuraa-writer.md)): the names below are
`@kuraa-writer/*`.

The owner, 6 December: every other existing component refactored the way the sidebar was.

## What sealed means

0424 sealed the sidebar in four ways, and each is a test a component from elsewhere has to pass:

1. **Its imports.** Of Kuraa's, it imports only what the page or the host shares with every component
   (`packages/feature-kit/shared-modules.json`), and its own dependencies.
2. **Its look.** Every class it draws is styled by its own `styles`, with the theme's variables and feature-ui's
   classes. The client's stylesheet styles none of them, and it brings no stylesheet the page would never load.
3. **Its reach.** What it does to the app goes through its frame and `ctx` (file drags through `ctx.files`), never
   through a library's state shared by luck (its own copy of Pragmatic drag and drop).
4. **Its test.** It is built as a third party builds (`shared-modules.json`'s modules left out by exact name), its bundle
   imports nothing else, and `checkComponent` passes on it.

0424 left two rules unwritten: how a component's class names stay apart from everyone else's, and how its host half is
checked (the sidebar has none). §3 writes them.

## Where each component stands

Measured on `main` at 6fc81b65, 6 December, with a script over each package's `src` that reads imports the way
`checkSources` does, the client's `style.css` against each component's classes, and each Vue file's `<style>` blocks.
Lines are the component's source, both halves.

**Distance**, the closest first:

- **near**: only its look (§3) and its test stand between it and sealed;
- **kit**: it also needs the workspace's conventions from a kit, or another component's contract published (§2: H2, H3);
- **drags**: it also needs `ctx.drag` (H4);
- **host**: it also needs a new host hook (H6, H7);
- **editor**: it reads the editor and waits for 0423's steps 1–3;
- **format**: it waits for Format 4.0 (0418's "What follows", 2) and 0423's step 4.

"SFC" counts the Vue files whose `<style>` block would be lost when the component is built as a third party builds.
"Kernel" lists the values it imports from `@kuraa-writer/kernel`, which nothing shares.

### Features

| Component | Lines | Halves | Distance | What blocks it |
|---|---:|---|---|---|
| sidebar | 584 | page | **sealed** (0424) | its class names were not yet prefixed (`.connection-dot`): prefixed in step 0 |
| popup-menus | 16 | page | near | its test |
| haptics | 35 | page | near | its test |
| menu-bar | 98 | page | near | its test |
| notifications | 100 | page | near | the client's `.pref-hint`, `.pref-check` (H1) |
| publish | 219 | both | near | 1 SFC; the client's `button.primary`, `.danger`, `.modal-actions` (H1) |
| history | 260 | page | near | 1 SFC |
| quickopen | 333 | both | near | 1 SFC |
| feature-example | 665 | both | near | its test (the example authors copy, so it goes early) |
| theme-editor | 1239 | page | near | 1 SFC; `.menu-actions` (H1) |
| onetext | 399 | page | kit | `files/contract`'s order (`buildTree`, `shownName`: H2); 1 SFC; `editor.embed` unchanged |
| import-obsidian | 484 | both | kit | kernel `formerFieldName`, `slugify`; `import/contract`, `links/contract` (H3) |
| preview | 529 | both | kit | `devices/contract` (H3); 1 SFC; `.banner`, `.error-details` (H1) |
| templates | 770 | both | kit | kernel `pathForTitle`; `files/contract`'s `inOrder` (H2); 1 SFC |
| details | 814 | both | kit | `inspector/contract`, `sets/contract` (H3); 3 SFC |
| import-notion | 1233 | both | kit | kernel `slugify`, `fieldNames`, `kuraaField`, `KURAA_FIELD_PREFIX`; `import`, `links` contracts |
| compile | 1630 | both | kit | kernel `proseWords`; `devices`, `files` contracts; 1 SFC |
| import | 1638 | both | kit | kernel `filesFolderOf`, `folderName`, `pathForTitle`, `slugify`; `devices`, `compile`, `annotations` contracts; 1 SFC |
| search | 2932 | both | kit | kernel `KURAA_FIELD_PREFIX`, `pageOf`, `proseWords`; `sets/contract`; 2 SFC |
| corkboard | 627 | both | drags | Pragmatic (edges); kernel `proseWords`, `targetOf`; `files`, `details` contracts; 1 SFC |
| files | 1569 | page | drags | Pragmatic (a tree's instructions, files from the computer, scrolling, a monitor); kernel `createdAt`, `untitledName`; the client styles `.tree-file`, `.tree-dir-row`, `.tree-space`; 1 SFC |
| sets | 2590 | both | drags, editor | Pragmatic (edges); kernel `pathForTitle`; `inspector`, `files` contracts; `editor.underTitle`; the client styles `.set-row`; 3 SFC |
| outline | 201 | both | editor | reads the open document's view; 1 SFC |
| composition | 289 | page | editor | `editor.plugins`; kernel `liveWords`, `targetOf`; the client styles its three classes |
| find | 425 | page | editor | `editor.plugins`; 1 SFC; bundles `prosemirror-search` (only it uses it) |
| inspector | 602 | both | editor | reads the open document's view; kernel `filesFolderOf`; 3 SFC |
| words | 645 | both | editor | `editor.footer` (to `shell.menus`' `documentFoot` in 0423 step 3); kernel `liveWords`, `targetOf`, `wordChange`; `inspector/contract`; 2 SFC |
| subdocuments | 718 | both | editor | `editor.plugins`; kernel `pathForTitle`; `files`, `onetext` contracts |
| cover | 1026 | both | editor | `editor.overTitle` (its document's files to `ctx.files.of`, 0423 step 2); kernel's images (`IMAGE_MIME`, `MAX_IMAGE_BYTES`, `sniffImage`), `relativeTarget`, `workspacePath`; 2 SFC |
| annotations | 1390 | both | editor | `editor.plugins`, `shown.places`, the open document; kernel `mergeLines` |
| code | 1494 | both | editor | the runner (`kuraa.code` 1.1, 0423 step 2) and the chunks' controls the editor draws; the client styles `.chunk-button`, `.out-error`; 1 SFC |
| coding | 1767 | both | editor | `editor.plugins`; kernel `mergeLines`; `annotations`, `search` contracts |
| read-aloud | 1861 | both | editor | `editor.plugins`, `shown.places`, the open document; the client styles `.read-aloud-sentence`, `.read-aloud-word`; voices become its own point (H8) |
| links | 2460 | both | editor | `editor.plugins`, the open document; 11 kernel values (document ids, the link scheme, imports, paths); `inspector/contract`; 1 SFC |
| comments | 2563 | both | editor | `editor.plugins`; `annotations`, `devices`, `search` contracts |
| library | 4449 | both | editor | `editor.embed`, `shown.places`, `shown.view` (to feature-kit in 0423 step 3); 15 kernel values (linkers, fields, paths, bibliography); `devices/contract`; 9 SFC; the client styles `.citation`, `.note-body`; references become its point (H8) |
| devices | 4884 | both | editor | its document page imports format-pdf's `PdfView` (shared, not published) to draw over a PDF (H9, after 0423 step 3); 16 kernel values (quotes, linkers, `diff3`, `hunksBy`); 8 SFC |

### Formats and block renderers

| Component | Lines | Halves | Distance | What blocks it |
|---|---:|---|---|---|
| blocks-mermaid | 89 | page | near | its test |
| format-text | 145 | both | format | kernel types (reached through editor-kit, 0423 Q9) |
| format-rmarkdown | 152 | both | format | builds on format-pandoc's package (`createPandocType`, `createPandocEditor`: 0003), which is not published |
| format-image | 319 | both | format | kernel types; 1 SFC |
| format-pdf | 1727 | both | format | kernel types; 2 SFC; `PdfView` shared but unpublished; pdf.js's stylesheet is the one that styled `.sidebar` |
| office (now format-office) | 2558 | both | format | kernel types; 1 SFC; run-components imports `office/component` |
| format-pandoc | 8873 | both | format | 22 kernel values (merging, ids, links, words, widths); the client styles some 80 of its editor's classes (tasks, notes, citations, images, tables, columns, conflict blocks); its node views' look is the client's (`nodeviews.ts`); a format has no `styles` (H5) |

### Components with a host half alone

What the code still calls run components: each brings run-kit's kinds today (`kuraa.run.syncs`, `.voices`, …). By
0418 §9 a kind is no concept of its own: it is **a point of whoever uses it**, the core's or a feature's, and these are
components like any other, contributing to it (H8).


| Component | Lines | Distance | What blocks it |
|---|---:|---|---|
| tool-tinytex | 287 | near | its host test |
| sync-git | 294 | near | its host test; it contributes to the core's point for syncs once run-kit's goes (H8) |
| env-podman | 445 | near | its host test |
| voice-cloud | 650 | near | its host test; it contributes to read aloud's point for voices (H8) |
| voice-kokoro | 884 | near | its host test; as voice-cloud |
| engine-r | 2099 | kit | kernel `findQuote`, `readable` (H2) |
| device-remarkable | 2847 | kit | kernel `findQuote`, `readable` (H2); it contributes to the Devices feature's point (H8) |
| references-zotero | 1782 | host | imports format-pandoc (`pandocMarkdown` to parse and write a note, `readCitation`) (H6); it contributes to the Library's point for reference sources (H8) |
| render-pandoc | 2214 | host | kernel `findQuote`; **the host imports it** (`render-page.ts`, `hub.ts`: the render page's programs and wire) (H7) |
| references-file | 115 | — | no manifest, and nothing but a host test uses it: not a component today (Q11) |

Language packs, themes and styles are data, and are sealed by being data. `language-en` is passed to the host by
whoever starts it, as the formats' list is.

### What reaches in from the core

- **The client's stylesheet** styles some components' own classes: the file tree's rows, a set's row (both for a long
  press on a touch screen), composition's and read aloud's decorations, code's chunk buttons, citations and notes
  (the Library, the reference sources, format-pandoc's editor), and about 80 classes of format-pandoc's editor. And
  **about 25 components lean on the client's common classes**: `.muted`, `button.primary`, `.danger`, `.banner`, `.empty`,
  `.field`, `.pref-hint`, `.pref-check`, `.modal-actions`, `.error-details`, `.menu-actions`. feature-ui says a
  component may rely on two classes only (`.dot`, `.sr-only`).
- **Vue's `<style>` blocks**: 48 in 29 components. In the app they go into the app's one stylesheet. Built as a
  component from elsewhere is built, they would be a CSS file the page never loads.
- **The host imports one component**: render-pandoc (its page programs and their wire). The lint's `hostCore` refuses
  engines, environments, tools and syncs, but not renderers. It also imports the formats' list (`@kuraa-writer/formats`)
  in `host.ts`, `hub.ts` and `component-packages.ts`, as the lint allows (0207); language packs, by contrast, are
  passed in by whoever starts the host.
- **The client's `package.json`** still depends on format-pandoc, for two tests (`compare`, `restore`).
- **No core code names a component's id any more.** 0417 removed those names. What is left is in comments and in the
  shell's region name `inspector` (`PanelPlace`).
- **The lint lets any component import another's `/contract`** (0146). A component from elsewhere can do that only for
  the editor's, since no other contract is published or shared.

### What the survey corrects

- **Files dropped from the computer are the file tree's alone.** Sets and the corkboard import Pragmatic only to
  reorder rows by their edges.
- **Some contracts hold what is not their component's.** `files/contract` holds the workspace's order (`buildTree`,
  `arranged`, `draftNames`, `shownName`, `inOrder`, `byShownName`, `placeName`, `nudgeName`), which seven components
  read. A workspace's order is a fundamental (0418 §1), so it belongs to the core, not to the file tree that draws it.
  `annotations/contract` holds a small kit for drawing (`KIT_CSS`, `button`, `el`, `useStyle`), which is a comment
  kind's, and says so.

## 1. What stays the core's, and why

By 0418 §1's test (what two devices or two components must agree on), and 0423 §6:

- **The workspace's conventions**: how a title becomes a path (`pathForTitle`, `untitledName`), a relative link
  (`relativeTarget`, `workspacePath`), the header's field names (`fieldNames`, `kuraaField`, `formerFieldName`,
  `writingFields`), a document's id and the link scheme (`DOCUMENT_ID`, `DOC_SCHEME`, `documentIdOf`,
  `documentLinkOf`), imports (`isImportPath`, `importOf`), linkers (`linkerOf`, `whose`, `byView`), the order of
  files, how words are counted (`proseWords`, `liveWords`, `targetOf`), how a quoted passage is found (`findQuote`,
  `readable`), and how text is merged (`mergeLines`, `diff3`, `hunksBy`). Two components that disagree on any of these
  break a workspace. So they stay the core's code and are **given to components through a kit** (H2), never copied.
- **File drags, with the page's one copy of Pragmatic drag and drop** (H4). A drag starts in one component and ends
  in another (a set's row onto a pane, a tree's row onto the editor), and the phone's touch drags (0347) are made from
  the page's events. Both work only through one copy.
- **The shell's frame and its common look**: the navigation column, panes, the layer, Settings, the ⋯ menu, and the
  page's common classes, which move from the client to feature-ui (H1) so that components rely on a published package,
  not on the client.
- **Live editing, runs and renders, formats' registry, credentials, sync**: as 0418 and 0423 have them. What run-kit
  calls a kind is a point of whoever uses it (0418 §9, H8): the core's where its user is the core (syncs, engines,
  renderers), a feature's where its user is a feature (voices, devices, reference sources).
- **Which components are Kuraa's own** (`@kuraa-writer/features`, `run-components`, `formats`). They stay built into the
  app, as the sidebar is. The seal covers imports, look and test, not where a component is loaded from (Q1).

## 2. The new shared hooks, built before the components that use them

Each is a merge of its own, before any component that needs it. Where a version is given, it is the kit's next minor
when it merges. `kuraa.page`'s next minor is 5.1 if it merges before 0423's step 2, which then takes 5.2; while no
release has carried `kuraa.page` 5.0, an addition joins 5.0, as 0424's drags did.

| | Hook | Kind | Version | For |
|---|---|---|---|---|
| H1 | **The page's common classes**, in feature-ui | a published stylesheet (`COMMON_STYLES`, the list `COMMON_CLASSES`) | feature-ui's next minor | about 25 components |
| H2 | **The workspace's conventions**, `@kuraa-writer/feature-kit/workspace` | a shared module, host and page | feature-kit's next minor, as `/storage` and `/theme` | about 22 components |
| H3 | **Components' contracts published and shared** | contract modules | each at its component's points | about 18 components |
| H4 | **`ctx.drag`**: rows dragged and dropped, by edges or a tree's instructions, scrolling, files from the computer | page context (`kuraa.page`) | next minor | files, sets, corkboard |
| H5 | **A format's `styles`** | `kuraa.format` | 3.4, or with Format 4.0 | every format |
| H6 | **`kuraa.formats` on the host**: a document type by its id (`schema`, `parse`, `serialize`) | service | 1.0, one service with 0423's page half | references-zotero |
| H7 | **A renderer's page programs** | `kuraa.run.code` | 1.1 | render-pandoc |
| H8 | **run-kit's kinds become points of whoever uses them** (0418 §9) | points | 1.0 each | the components with a host half alone, read-aloud, the Library, Devices |
| H9 | **A layer over a shown file's pages** | `shown.view` | 1.1, after 0423 step 3 | devices |

**H1. The page's common classes.** feature-ui gets a closed list of classes, with their rules, that any component may
use: `muted`, `primary` and `danger` buttons, `banner` (with `warn` and `info`), `empty`, `field`, `pref-hint`,
`pref-check`, `modal-actions`, `error-details`, `menu-actions`, beside `dot` and `sr-only`. Their rules leave the
client's `style.css` for feature-ui's `COMMON_STYLES`, which the core puts on the page once. The client keeps using
them. A new common class is a feature-ui minor. The touch-screen rules for them (0294: what shows on hover shown, a
field's text at 16px) move with them.

*H1, as built (6 December).* `COMMON_CLASSES` and `COMMON_STYLES` are in `packages/feature-ui/src/common.ts`, which
imports nothing (so a check in Node reads the list as the page does), exported from `@kuraa-writer/feature-ui`'s main
entry; feature-ui is 0.2.0, and its comment says the rest of what a component may rely on. The client's `mountApp`
puts `COMMON_STYLES` on the page once (`putCommonStyles`, a `<style>` first in the head), before the client's
`style.css` and every component's `styles`, which come after and win where they say more. Checked against the code:

- **Added**: `pad`, `file-icon` (with `file-icon-dot`), which feature-ui 0.1 already said a component may rely on
  (preview draws `pad`; `file-icon` is what feature-ui's own icons draw, so their look is feature-ui's); `error-line`
  (sync-git), `menu-facts` (theme-editor), `pref-group` (theme-editor), `pref-note` and `pref-row` (code), of the same
  families as the list's; and the modifiers the moved rules name, `warn`, `info` (a banner's, a hint's, a note's) and
  `flag` (a hint's).
- **Kept though no component draws it**: `empty` and `dot`, which feature-ui 0.1 said a component may rely on; only the
  client draws them now. Dropping either would be a major, for nothing.
- **Left out**: classes of the client's that a few components draw but are no common vocabulary, each for its
  component's step: publish's `naming-hint` and `naming-error`, sync-git's `components-group`, `components-note`,
  `menu-devices`, `device-state`, `device-who` and `person-row`, code's `chunk-button`. The frame (`pane`,
  `pane-header`, …), which feature-ui 0.1 listed, stays the core's (§3): no component draws it.
- **What left `style.css`**: the rules of these classes alone (`button.primary`, `.muted`, `.banner…`, `.field…`,
  `.pref-…` and the rest); the rules that style one inside the client's own classes stay (`.settings .danger`,
  `.tab :is(.file-icon, .doc-icon)`). `.pref-status.no` is split from the hints' warning, and `.components-group h4`
  from `.pref-group h4`. A test (`packages/feature-ui/test/common.test.ts`) keeps the list and the rules the same, and
  `style.css` from styling a common class by itself; `scripts/theme-scale.mjs --check` reads `COMMON_STYLES` too.
- **The same look, by the cascade.** First on the page, a moved rule now loses a tie of specificity to a rule of
  `style.css` that came before it there. Two such ties were real, and are kept as they were: a danger button pointed
  at stays the warning's colour (`button.primary.danger:hover:not(:disabled)`, in `COMMON_STYLES`, against the page's
  `button:hover`), and Settings' fieldsets that are both a part and a group keep the group's spacing
  (`.settings-part.pref-group`, in `style.css`).
- **The touch-screen rules stay the page's**: those that reach these classes (a field's text at 16px, a finger's
  44px) are written for every input, select and button on the page, not for a class, and no rule showing what shows on
  hover names a common class. They are the page's look of an element, as `button {}` is, which the client gives every
  element, a component's too.

**H2. The workspace's conventions.** A new shared entry of feature-kit, given to both halves. It **re-exports by name**
the kernel's members listed in §1, as editor-kit re-exports the kernel's types, so the kernel keeps the code and stays
unpublished, and the kit says what is relied on. It also takes the workspace's order from `files/contract`, by moving
that code into the kernel, and the kernel's images (`IMAGE_MIME`, `MAX_IMAGE_BYTES`, `sniffImage`). A format's needs
(parsing, merging words, widths) stay with editor-kit, as 0423 Q9 has them.

*H2, as built (6 December).* `@kuraa-writer/feature-kit/workspace` is `packages/feature-kit/src/workspace.ts`: in
the shared table for the host and the page, exported and published as `/storage` and `/theme` are, in the reference.
It re-exports from the kernel by name, in groups, and nothing else. Checked against the code:

- **What it gives**: §1's members, and what components imported of the same families: names and paths (`slugify`,
  `pathForTitle`, `folderName`, `untitledName`, `filesFolderOf`, `isOwnFileName`, `relativeTarget`, `workspacePath`);
  the header's fields (`KURAA_FIELD_PREFIX`, `kuraaField`, `formerFieldName`, `fieldNames`, `fieldIn`,
  `writingFields`); ids and links (`DOC_SCHEME`, `DOCUMENT_ID`, `documentIdOf`, `documentLinkOf`); imports and linkers
  (`IMPORTED_FROM`, `isImportPath`, `importOf`, `Imported`, `linkerOf`, `linkerFields`, `UNLINKED`, `whose`, `byView`,
  `Linker`); the order (below); words (`proseWords`, `liveWords`, `targetOf`, `wordChange`); quotes (`findQuote`,
  `readable`, `readableOf`, `readableQuote`, `FoundQuote`); merging (`mergeLines`, `diff3`, `hunksBy`, `countMarkers`,
  `MergeChunk`, `MergeHunk`, `MergeKey`); images (`IMAGE_MIME`, `MAX_IMAGE_BYTES`, `sniffImage`, `ImageType`).
  `MergeResult` and `MergeSide` stay the main entry's, where they already were.
- **Left out**: what no component needs (`createdAt`, `spokenDate`: the order's own; `HEADING_ANCHOR`: format-pandoc's),
  what another entry gives (`WORKSPACE_BIBLIOGRAPHY`, `/client` and `/host`'s), and what is one component's: the
  Library's banner words (`othersLink`) and former library choice (`isFormerLibraryChoice`), and `pageOf` (a shown
  file's text, search's), for their components' steps.
- **`@since feature-kit 5.0`** on each member, written on its declaration in the kernel, as the kernel's types carry
  `@since 2.3 (the format contract)`: a comment on a re-export reaches neither the published declarations (they take
  the kernel's) nor, for a constant or a type, the reference. 5.0, as no release has carried feature-kit 5.0 yet.
- **The order moved** into the kernel (`packages/kernel/src/order.ts`), with its tests (`order.test.ts`), generic over
  the files given (`OrderedFile`: a path and a title), since the kernel cannot name feature-kit's `NavigationFile`;
  `buildTree` gives back the files it was given (`Folder<NavigationFile>`). `files/contract` keeps its drags
  (`DRAGGED`) and its rows' point (`ROWS`); `folderOf` went to the tree's own `tree.ts`. The images were the kernel's
  already, and are given as they are.
- **Built on its own** (feature-kit's `tsup.config.ts`, a second build): built with the other entries, the kernel code
  it carries (any-ascii's tables, 600 KB, for `slugify`) went into the chunk `host.js` and `client.js` share, as they
  reach the same kernel modules for a constant or two.
- **Components switched**: annotations, coding, compile, composition, corkboard, cover, devices, files, import,
  import-notion, import-obsidian, inspector, library, links, onetext, search, sets, subdocuments, templates, words, and
  the host halves alone engine-r, device-remarkable and render-pandoc (each naming feature-kit as a peer and a dev
  dependency, as run-kit does, so the lint's list of features is not asked). The kernel left their `dependencies`
  where nothing imports it, and stayed a dev dependency where a test does.
- **Kernel imports left in components**: types (`DocumentType` in details, devices, sets, subdocuments, templates;
  `FileIcon` in files; `ShownGlyphPage` in devices), which feature-kit's and editor-kit's main entries give already,
  for each component's own step; the Library's `othersLink`, `isFormerLibraryChoice`, `WORKSPACE_BIBLIOGRAPHY`, and
  search's `pageOf`, as above. The formats keep theirs: their lint lets them import the kernel and editor-kit alone, and
  they move in step 6, through editor-kit.
- **Faked or real**: real. No member reaches the host, so component-fakes gains nothing.

**H3. Contracts published and shared.** Each `/contract` that offers points or services a component from elsewhere may
use is published alone, as `@kuraa-writer/editor/contract` is (0417's reading: `publishConfig.exports`,
`files: ["dist"]`, its declarations by `contract-types.mjs`). It goes into the shared table, page or host by what it
holds, so there is one copy and it is the provider's: the contracts carry pure functions over their component's data
(`readSet`, `coerce`, `annotationsOf`, `findPassage`), which have to agree with the version that writes that data. That
means annotations, compile, details, devices, files (`files.rows`), import, inspector, library, links, onetext, search,
sets, subdocuments and templates. `check` learns where a component's point is declared from the point's id: a point
`inspector.sections` is declared in `@kuraa-writer/inspector/contract`, named among the peers. What a contract holds
that is the workspace's goes to H2 first.

*H3, as built (6 December).* Twelve contracts are published and shared, each as the editor's is: its package's
`publishConfig.exports` gives `./contract` alone from `dist/`, `files: ["dist"]`, its `build` is tsup and
`contract-types.mjs`, and it is in `tsconfig.contracts.json`, the reference's entries and `build:contracts` (both
written from the table by `shared-lists.mjs`). Each package's `tsup.config.ts` is `scripts/contract-build.mjs`, which
leaves out the table's modules by exact name and builds in the rest (the kernel's code; yaml, for compile's and sets'
files; zod, for annotations' route), so the published module imports nothing its peers do not give. Its declarations
may import zod (the schema of annotations' `SHOWN`), which annotations depends on. Checked against the code:

- **On the page alone**, as their points and services are the page's: devices (`devices.devices`,
  `devices.pdf-links`), files (`files.rows`; it imports the page's `FILE_DRAG`), inspector (`inspector.sections`),
  library (`library.references`), onetext (`onetext.seams`).
- **On the host alone**: search (`search.properties`, the host's point, 0218).
- **On both**, as both halves of other components read them: annotations (`annotations.kinds`, the files' format,
  `findPassage`, the kinds' drawing kit), compile (a folder's compile settings, which import's plans write), details
  (`detailsOfText`, the corkboard's two halves), import (`import.sources`, `import.plans`), links, sets (`readSet`,
  `coerce`, the history as columns: search's host half and details' page half).
- **Dropped**: subdocuments and templates. Neither offers a point or a service, and no other component imports either
  (their rows in the survey are their own imports of `files`, `onetext` and the order). Each stays its component's own
  until another wants it. format-pandoc's contract, which H6 reads `readCitation` from, is not here: there is no such
  module yet, and H6 makes it (with what references-zotero needs) and publishes it the same way.
- **Nothing 0427 moves**: run-kit's references, devices and voices stay run-kit's modules, unpublished as contracts.
  `devices/contract` gains `devices.kinds` there, and with it the host's side of the table.
- **Moved to `/workspace`**: a document's id, which the core's index (`workspace-index.ts`'s own `ID_FIELD`) and
  imports (`imports.ts`' own `idIn`) read too, each with a copy of Links'. Links' `ID_FIELD`, `idInHeader`,
  `idFields`, `newDocumentId` and `docHref` are the kernel's (`doc-links.ts`), given as `DOCUMENT_ID_FIELD`,
  `documentIdIn`, `documentIdFields`, `newDocumentId` and `documentHref`; the host's copies went, and import-notion no
  longer depends on Links. Links' contract keeps what is its own: how a link names a heading (`pandocIdentifier`) and
  the ids' lookup (`IdLookup`). engine-r's copy of `pandocIdentifier` waits for its step (Links' contract is now the
  host's to give it). Kept where they were, as their components' own: annotations' drawing kit (a comment kind's),
  the inspector's `notesOf`, sets' `historiesFrom`.
- **One copy.** The page's import map and the host's resolve hook give each by name. In the app's build a component's
  own import of its `contract.ts` is the shared module too (`apps/web/shared-modules.ts`, as for format-pdf's
  `PdfView`), and the shared modules are found from the features' list (`features/src/client.ts`), which depends on
  every component. A module a contract re-exports, imported by its own component directly (annotations' `./kinds.js`),
  is bundled with that component as well: tokens are compared by their ids, and the functions are pure, so the two
  agree.
- **`check` finds a point's contract by its id** (`declaredIn`, component-test): a point `<owner>.<name>` whose owner
  has a published contract in the table is declared there, and `@kuraa-writer/<owner>` is asked for among the peers
  (`inspector.sections`, `files.rows`, and the editor's `editor.*` by the same rule, which was a special case); else the
  kit whose `POINTS` describe it. One special case stays: `shown.*`, the views of shown files, in the editor's contract,
  whose id they do not start with. A point of a component from elsewhere asks nothing, as its id does not say its
  package.
- **The lint** holds a sealed component's `contract.ts` to the sides the table shares it on (a page-only contract may
  import `feature-kit/client`); one not in the table, to both. A sealed half may import the contracts its side shares,
  as it may the kits.
- **Left for the kits' release to npm**: a component's `package.json` lists what its halves need (Vue, the kernel at
  `workspace:*`), which a contract-only package would not; packing one to publish will need its dependencies pruned
  to its peers. Each is published at its package's version (0.1.0); its points keep their own versions in its manifest.

**H4. `ctx.drag`**, built on the page's one copy, as `fileDrags.ts` builds `dragFile` and `dropTarget`:

```ts
ctx.drag.item(element, { data, file?: path | (() => path | null) });  // a row dragged; `file` makes it a file's drag too, which panes take
ctx.drag.target(element, {
  accepts: (dragged) => boolean,                    // its own items (`data` is the component's, kept apart by its id), a file's, the computer's files
  hitbox?: 'vertical' | 'horizontal' | { tree: { indent: number; level: number; mode: 'standard' | 'expanded' | 'last-in-group' } },
  outside?: true,                                   // files and folders from the computer (0297, read as `droppedItems` reads them)
  over(where | null), drop(dragged, where),         // where: an edge, or a tree's instruction (reorder above, below, make child, reparent)
});
ctx.drag.scroll(element);                          // scrolled while something is dragged near its edges
ctx.drag.onDrag(fn);                               // told as a drag of the page starts, moves and ends (the tree's monitor)
```

The hitboxes are Pragmatic's own (`closest-edge`, `tree-item`), so the instructions a component is given are the ones
it reads today. Each subscription is tracked with the part's other subscriptions, undone as it stops, and faked in
`fakePageContext`. The lint's seal refuses `@atlaskit/pragmatic-drag-and-drop*` in every sealed component, as it does
in the sidebar.

*H4, as built (6 December).* `ctx.drag` is `PageDrag` in `packages/feature-kit/src/page.ts`, in `kuraa.page` 5.0 (no
release has carried 5.0: v0.23.2 has no `page.ts`), built by the client's `pageDrags.ts` on its one copy of Pragmatic
(the client now depends on its hitbox and auto-scroll packages too, at the versions files, sets and corkboard have).
Checked against the code:

- **What is dragged** (`Dragged`): `data`, only where the item is the component's own (an item's data is kept in the
  drag's data under the component's id, so another component's target sees `undefined`); `file`, where the item
  carries a file's drag (`{ kind: FILE_DRAG, path }`, as the tree's rows do, so panes, the editor's ⌥-drop and the
  tree take it); `outside`, for the computer's files; `items`, those files taken at the drop as `droppedItems` takes
  them (none before: a browser hides them until then); ⌥ and the pointer. A component keeps its own lists apart by
  what it puts in `data` (sets' rows today carry a symbol per list).
- **An item** (`item(element, { data?, file? })`): either may be a function, asked as the drag starts (as the tree's
  rows and sets' read their path then); nothing to drag while it carries neither (so `dragFile`'s null path still means
  no drag).
- **A target** says more than the record's sketch, as its users need: `accepts(dragged, where)` is given where it would
  land too, since the tree refuses a drop by where it lands (into what is dragged, its own folder); `hitbox` may be a
  function, asked as the pointer moves (a tree row's mode changes as it opens; the corkboard's edges change with its
  mode); `sticky` (Pragmatic's: sets' and the corkboard's rows keep the drop while the pointer is between two) and
  `effect`; `over(where | null, dragged)`. Where is `DropPlace`, `{ edge, instruction }`: a closest edge (`vertical`:
  top or bottom; `horizontal`: left or right), or the tree-item hitbox's instruction (`TreeInstruction`, Pragmatic's
  type written out in the kit, so its declarations import nothing of Pragmatic's); both null with no hitbox. Unsaid,
  `accepts` takes what the target can read: its own items, a file's drag, and with `outside` the computer's files.
- **Only the innermost target taking a drag is told of it** (`over`, `drop`). Pragmatic tells every target in the chain
  of a drop (`onDrop` on all of `location.current.dropTargets`); the tree, the panes and the editor each checked for
  themselves that they were innermost. `ctx.drag` does it for the component.
- **`scroll(element)`** scrolls for a drag of the page and for the computer's files (Pragmatic's auto-scroll for
  elements and for external drags). **`onDrag(fn)`** is told of a drag of the page (`start`, `move`, `end` with
  whether a target took it), not of the computer's files, which have no start in the page; a drag carrying nothing the
  component can read (another's item with no file) is not told.
- **`ctx.files.dragFile` and `dropTarget` are built on it** (`fileDrags.ts`): a handle is an item carrying a file alone,
  a target one taking file drags alone. That corrected what `FileDropTarget` promised and did not do: of nested targets
  (the editor's mount around Links' text, both taking an ⌥-dropped document), only the innermost is told now; both were.
- **Tracked** in `trackedContext` (item, target, scroll, onDrag), undone as the part stops, as the files' drags are.
- **Faked** in `component-fakes/src/drags.ts`, its own file beside the page's fake: items, targets, lists scrolled and
  listeners kept by element; `dragOnto(target, from, { where, altKey, x, y, cancel })` plays a drag from an item of its
  own, another component's file (`{ file }`) or the computer's files (`{ outside: files }`), where the test says it
  lands (a fake has no layout), checked against the target's hitbox; `carried(element)`, `scrolled`. Tested in
  component-test's `fakes.test.ts`.
- **The lint** already refused Pragmatic in every sealed component (step 0); its message now names `ctx.drag`.
- **One real use**: the theme editor's fonts dropped from the computer (a target with `outside`), in place of its own
  drag events. themes.spec's synthetic drop now sends `dragenter` first, as a browser does: Pragmatic's external adapter
  begins a drag there. Files, sets and the corkboard move to `ctx.drag` with their seals: the tree's rows as targets
  with a `tree` hitbox and its scroller with `outside` and `scroll`, sets' and the corkboard's rows as items with
  `data` and sticky `vertical` or `horizontal` targets, their monitors `onDrag`.

**H5. A format's look.** A format's editor module and its shown view give `styles`, put on the page while the format is
in use. The look of format-pandoc's editor (tasks, notes, tables, images, columns, conflict blocks) leaves
`style.css`. This lands with Format 4.0, since node views' look is split between the format and the editor (0418 §7:
meaning to the format, appearance to the editor).

**H6. A type by its id, on the host.** references-zotero turns a Zotero note into Pandoc Markdown and back with
format-pandoc's schema. It asks the core for the type instead (`ctx.service('kuraa.formats').type('pandoc-markdown')`)
and reads `readCitation` from format-pandoc's contract (published with H3).

**H7. A renderer's page programs.** The host's render page (0300: an iPhone's renders run in a page) takes
render-pandoc's programs and wire directly. A renderer gives them through `kuraa.run.code` 1.1 instead, so the host
imports no renderer, and `hostCore`'s lint refuses `@kuraa-writer/render-*` as it refuses engines.

**H8. run-kit's kinds become their users' points**, 0418 §9, decided there and left to a record of its own, which
decides their members. So "kind" goes as a word for a component's sort: a component is one that contributes to a point,
and the point is declared by its user: syncs the core's (places a workspace's history is copied to, with the personal backup, 0422), voices
read aloud's, devices the Devices feature's, reference sources the Library's. Code (engines, environments, tools,
renderers) and formats stay the core's, in run-kit, as the core's points like any other; 0418's "What follows", 5,
has this replace the separate run 5.0 and service-kit majors. Each feature's point moves in the merge that seals that feature.

**H9. A layer over a shown file.** Devices draws over a PDF's pages with format-pdf's `PdfView`, which is shared but not
published. `shown.view` 1.1 gives a layer over each page (its size, its scale, as the format's view lays them out).
`PdfView` then leaves the shared table, as 0417's reading foresaw.

*H9, as built (6 December).* The layer is format-kit's `PageLayer` (in format-kit 4.0, which no release has carried):
a format's view is given `layer(page)` in its `FormatViewContext` and calls it once for each page it draws, with
`page` (from 1), `element` (an empty element over the page, above its text, that takes no pointer itself: what the
component puts in it may), `size` (the page's size in the format's units, points for a PDF), `scale()` (pixels per
unit now, as zoom changes it) and `selection()` (the page's share of the text selected, its words and rectangles in the
page's units, or null). What it returns is called as the page goes. The editor's contract gives it to a component as
`SHOWN_VIEW`'s `mount(element, file, { layer })` (`ShownViewOptions`, `ShownPageLayer`), `shown.view` 1.1; the client's
`shownFiles.ts` passes it to the view. format-pdf's view gives it (`PdfView`'s `layer` prop, in place of `overlay`
and `overlayActive`: the layer is always above the text, so a layer that draws takes the pointer by its own CSS).
Devices' document page shows a PDF through `SHOWN_VIEW` and draws a tablet's ink in each page's layer (only where the
page is marked or being drawn on); its highlighter reads the page's selection from the layer, not the view's text
layer. `PdfView` has left the shared table and format-pdf's exports. Checked against the code: the 16 kernel values
the row in §1 lists for devices were already switched by H2 (`@kuraa-writer/feature-kit/workspace`); what was left of
`@kuraa-writer/kernel` there was types, which the Devices merge (0427, "Devices, as built") takes away.

## 3. How a seal is kept

0424's lint block and test, made general:

- **One mark, in each package.** A component not yet sealed says so in its own `package.json` (`"unsealed": "0426"`),
  and its merge removes the line. The lint and the test read every component package from it. So **a new component is
  sealed from its first commit**, two merges never edit the same list, and when the last mark goes, so does the field.
- **The lint**: `sealed` (0424's block) applies to every component package without the mark. It allows Kuraa's
  modules from the shared table (the page's in a page half, the host's in a host half) and the published contracts, and
  refuses Pragmatic drag and drop. Where a component is sealed, `contractOnly` and `CLIENT_EXTRA` have nothing more to
  say, and they go once every component is sealed.
- **The test** (`packages/component-test/test/sealed.test.ts`, 0424's `sidebar.test.ts` made general): for each
  sealed component, its page half built with Vite as the template builds (shared modules left out by exact name), its
  host half as the template builds it (and for Bare where its `runtimes` say so), both checked by `checkComponent`, and
  its sources by `checkSources`. Each component a `describe` of its own, so one can be run alone (`-t files`).
- **The template's build**, 0424's leftover: it gets Vue's plugin and builds `.vue` files, so what the test builds is
  what an author gets.
- **A component's look comes from its own CSS file**: `styles.css`, imported as a string (`import STYLES from
  './styles.css?inline'`, which Vite supports) and returned as the part's `styles`. There are no `<style>` blocks in
  its `.vue` files (Q6). The test checks the bundle brings no stylesheet, as the sidebar's does.
- **Class names are prefixed** (Q4). After the `.sidebar` collision with pdf.js, a shadow root was the other choice
  0424 named. It does not fit here: contributions nest across components (a details section inside the inspector, a
  comment's marks inside the editor's text, a file's marks on the tree's rows, a dialog in the shell's layer), so a
  surface's shadow root would keep each contribution's own styles out. Focus, the one keyboard map and Escape would
  also cross shadow boundaries. So:
  - every class a component draws or styles starts with its id and `-`: `sets-row`, `files-tree-dir`, and for a
    component from elsewhere `acme-wordcloud-…`;
  - **every selector in its `styles` names one of its own classes**, so a bare `button {}` or a `.ProseMirror-…` that is
    not under its own class is refused. The theme's variables and feature-ui's common classes are free to use;
  - **checked by `checkComponent`**: the part is started with the fakes (`fakePageContext`), its returned `styles`
    parsed with PostCSS's selector parser (an established library, already among Vite's), and the static class names in
    its bundle (Vue's compiled `class:` strings) read too. Dynamic names are left to review;
  - **and the other way**: a test in the client checks that `style.css` styles no class with a component's prefix.
- **What the core keeps styling** is the frame: the column a navigation surface is drawn in, a pane, a dialog's
  window, a panel's heading. These use the core's own classes.

## 4. The order

One component per merge, smallest first, each its own branch. Building waited for the rename, which is done (0425).
The editor's track runs alongside: 0423 step 1 is already being built (`worktree-423-rooms`).

0. **The seal kept for every component** (§3): the `unsealed` mark on every component but the sidebar, the general
   lint and test, the prefix check and the client's opposite check, the template's build with Vue, and the sidebar's
   classes prefixed (`.connection-dot` becomes `sidebar-connection-dot`). The test starts with the sidebar alone.
1. **The shared hooks**, each a merge: H1 (common classes), H2 (the workspace's conventions), H3 (contracts published
   and shared), H4 (`ctx.drag`). H8's record is written and decided alongside, since its points land in step 5.
2. **Near**, smallest first: popup-menus, haptics, blocks-mermaid, menu-bar, notifications, publish, history,
   tool-tinytex, sync-git, quickopen, env-podman, voice-cloud, feature-example, voice-kokoro, theme-editor.
3. **Kit**: onetext, import-obsidian, preview, templates, details, import-notion, compile, import, engine-r,
   device-remarkable, search. Then H6 and references-zotero, and H7 and render-pandoc.
4. **Drags**: corkboard, files. Sets waits for step 5, for its band under the title.
5. **After 0423's steps 1–3** (the editor's readers; a reader of the editor's points gives up nothing it had before,
   but it is sealed against the contract as it ends up, and away from the files those steps change): outline,
   composition, find, inspector, words, subdocuments, cover, annotations (before coding and comments, which use its
   contract), code, coding, read-aloud (with voices, H8), links, comments, sets, library (with reference sources, H8),
   then H9 and devices (with devices, H8). `editor.embed`'s callers do not wait: the service keeps its contract,
   and only its provider moves (onetext).
6. **The formats, after Format 4.0 and 0423's step 4**, with H5: format-text, format-rmarkdown (with format-pandoc's
   contract), format-image, format-pdf, office, format-pandoc.
7. **The end**: no `unsealed` mark left; `contractOnly`, `CLIENT_EXTRA` and the `FEATURES` list's exceptions go from
   the lint; the wiki's *Making components* says that Kuraa's own components pass the same check as anyone's.

## Step 0, as built

- **The mark.** `"unsealed": "0426"` is in 52 packages: each with a component's manifest that has code (a `host` or a
  `page`), but the sidebar's, and feature-example, which has no manifest yet. `language-en` is data, and
  references-file has no manifest (Q11), so neither has one.
- **The lint** (`eslint.config.js`, `SEALED`) reads `packages/*/package.json`: a package with a component's manifest and
  no mark is sealed. Its halves are told apart by what each reaches from its manifest's entry by relative imports (a
  `.vue` file by its scripts): a file only the page half reaches may import, of Kuraa's, the page's modules of the
  shared table; one only the host half reaches, the host's; one both reach, or neither, only what is in both. Its
  `contract.ts` is held to both, and to plain data. Modules the table marks `published: false` (`PdfView.vue`) are not
  allowed, as a component from elsewhere cannot have them. Pragmatic drag and drop is refused in every file of it.
  `contractOnly` and `CLIENT_EXTRA` are unchanged.
- **The test** (`packages/component-test/test/sealed.test.ts`, which replaces `sidebar.test.ts`) finds the sealed
  components the same way, and for each, in a `describe` of its own: builds its halves with the template's own
  `buildComponent` into a folder of its own, writes the package as it would be published (its halves built, its
  shared packages as peers), and checks that the build brings no stylesheet, that its page half imports only what the
  page shares, that `checkComponent` passes (its imports, Bare's modules where `runtimes` names bare, its class names,
  its kits, the host loading it), and that `checkSources` passes on its sources.
- **The template's build** (`templates/component/build.mjs`) is Vite's, with Vue's plugin, in place of esbuild: the page
  half a library build, the host half a server build (Node's modules left as imported, for Node or Bare), each one
  module (`codeSplitting: false`), what is shared left out by exact name. It takes where to build from and to
  (`outDir`, `host`, `page`), so Kuraa's own components, whose manifests point at their sources, are built by it too. A
  stylesheet imported `?inline` is Vite's own; `src/env.d.ts` gives TypeScript Vite's types (the sidebar, which does
  not depend on Vite, declares `*.css?inline` itself).
- **The prefix check** (`packages/component-test/src/classes.ts`, in `checkComponent`) reads the static class names of
  Vue's compiled templates in the page half (a `class` property's string; the strings, keys and branches given to
  `normalizeClass`; a template string's head, as a start that must be the prefix) and refuses one that is neither the
  component's (its id's prefix, or a feature's it brings) nor common. It then runs the page module in Node (transpiled
  to CommonJS by TypeScript and run with `vm`, given the check's own feature-kit, the fakes', each other shared module
  as Node finds it, and a stand-in for a `.vue` file or what Node cannot load), starts each part made with
  `definePage` with `fakePageContext`, and parses its `styles` with PostCSS and `postcss-selector-parser`: each
  selector must name one of its own classes outside a pseudo-class's argument. Keyframes' steps are not selectors.
  The common classes are feature-ui's `COMMON_CLASSES` (H1, merged before this step), built into the published
  component-test. Fixtures: `acme-styled` passes, `acme-unprefixed` fails six ways (`classes.test.ts`).
- **The other way** (`packages/client/test/component-classes.test.ts`): the client's `style.css` names no class with
  the prefix of any component's id (read from the manifests), but 14 still the client's, each listed with its
  component: code (`code-drawing`, `code-node`, `code-node-attr`, `code-node-header`, `code-node-tools`), composition
  (`composition-current`, `-fading`, `-typewriter`), files (`files-list`, `files-list-folder`), inspector
  (`inspector-open`, `inspector-panel`) and read-aloud (`read-aloud-sentence`, `read-aloud-word`). The test refuses an
  exception for a sealed component, and one style.css no longer has, so the list only shrinks.
- **The sidebar**: `styles.ts` became `styles.css`, imported `?inline`, and every class it draws starts `sidebar-`
  (`sidebar-connection-dot`, `sidebar-conn-…`, `sidebar-connection-light`, `sidebar-trouble`, `sidebar-workspace-name`,
  `sidebar-workspace-switcher`, `sidebar-new-split`, `-new-main`, `-new-more`, `sidebar-drop-target`). The client's
  touch rule named `.new-main`, a button its `button` already covers: the name went. No spec located these classes
  (they use test ids), so none changed.

What did not fit as written:

- **A page half is run in Node to read its styles.** One whose module or part's function touches the DOM as it starts,
  or uses top-level await, fails the check with what it threw, rather than being skipped: its styles could not be read.
  Kuraa's components start without the DOM today (they draw in `mount`), and the fakes run without a page, so this is
  the fakes' own bar.
- **Only Vue's compiled class names are read.** Names set by DOM code (`classList.add`, `className`) and those a bundled
  library draws (`prosemirror-search`'s matches in find) are left to review, as dynamic names are: reading every string
  in a bundle would refuse what a library draws under its own names.
- **A class inside `:is()` or `:where()` does not count** as naming the component's own, as one inside `:not()` or
  `:has()` cannot: `:is(.a-x, .other)` would reach others. Two selectors say it instead.

### Step 0's checks, corrected

Sealing the near components found four places where the checks read more than this record says
(`worktree-426-check-fixes`, merged before blocks-mermaid was sealed):

- **Imports are a module's real imports.** `importProblems`, the prefix check's walk and sealed.test read imports with
  TypeScript's `preProcessFile`, which takes any `require("…")`, `define([…])` or worker's file in a bundled
  dependency for an import. They now share `component-test/src/imports.ts`: a module's ES imports (static, `export …
  from`, and `import()` by a literal string), read with es-module-lexer, the lexer Vite reads modules with (a
  devDependency, built into the published kit). In a host half a `require` by a literal string (or the `__require` a
  bundler makes with `createRequire`) counts too, as Node resolves it from the component's folder; it is read from
  TypeScript's syntax tree. A module that cannot be read is said to be so. Tests: `bundled.test.ts` passes a page half
  carrying lodash's, elkjs's and cytoscape's guarded calls, and still refuses a page half's `import` and `import()` of
  what the page does not share, and a host half's `require` of a package not among its dependencies.
- **Class names are Vue's.** The prefix check read every `class:` property in the bundle. It now reads what is given
  to Vue's own functions, known by what the module imports from `vue` (shared, so always imported by name): the props
  of `createElementVNode`, `createElementBlock`, `createVNode`, `createBlock` and `h` (a hoisted `_hoisted_1` followed
  to its object, `mergeProps` and its kin opened), `normalizeClass`'s arguments, and the `class` attributes of a static
  tree given to `createStaticVNode`. A module that imports nothing from `vue` is not parsed. The bundle and not the
  component's `.vue` sources, compiled again: what is checked is what is published, which need not carry its sources,
  built by whatever the author builds with; and a module's boundaries in a bundle are only a bundler's comments, gone
  when it is minified. A bundled Vue library's classes would be read as the component's: none is bundled today.
  Tests: `bundled.test.ts` (a library's `{ class: "actor" }` passes, a class `createElementVNode` draws that is not its
  own is refused), with `acme-unprefixed` still failing six ways.
- **A type's import reaches nothing, in the lint.** The walk from each manifest entry (now `scripts/sealed-reach.mjs`,
  used by `eslint.config.js`) followed `import type`. It no longer follows `import type …` or `export type … from`, nor,
  in a `.vue` file, an import whose every member is a type written inline (`import { type X }`), which Vue's compiler
  drops. In a `.ts` file that one still reaches: the repository's `verbatimModuleSyntax` keeps it as `import {} from`,
  and a build carries the module and runs it (tried with the template's build). feature-example's moved `RoomMark`
  stays where step 2 put it. Test: `sealed-reach.test.ts`, on the fixture `acme-type-import`, whose page half takes a
  type from its host module and is not held to it, and whose inline type import in a `.ts` file still reaches.
- **The client drew a component's class.** `ThemeEditorMount.vue` drew `theme-editor-mount`, in theme-editor's prefix:
  it is the core's `theme-panel-mount` (nothing styled it). `component-classes.test.ts` now also reads the static
  classes of the client's `.vue` templates, with Vue's compiler: none has a component's prefix but the files list's
  (`files-list`, `files-list-folder`, `files-list-name`, FilesList.vue), listed as style.css's exceptions are, for a
  component not yet sealed, and refused once files is sealed.

## Step 2 (near), as built

Each component a branch of its own (`worktree-seal-<component>`), made from `main` and merged alone, with one branch
before them for the test (`worktree-seal-host-halves`) and this note after. What each needed:

- **popup-menus, haptics, menu-bar, notifications**: the mark alone. They import only the page's kit and their own
  files, and draw nothing of their own but notifications' settings, whose classes are its own (`notifications-…`) or
  common (`pref-check`, `pref-hint`, H1). None brings styles.
- **tool-tinytex, env-podman**: the mark, and a `label` in the manifest (`TinyTeX`, `Podman`), which `checkComponent`
  asks of every component. A `description` it refuses where a component brings no feature, so they have none. Their
  host halves import only run-kit (and `run-kit/node`), which the host shares, and Node's own modules.
- **publish**: its dialog's scoped `<style>` became `styles.css`; the root `publish` became `publish-dialog` (a class
  that is the id alone is not prefixed), and the client's `naming-hint` and `naming-error`, which it borrowed (H1 left
  them out), became its own `publish-hint` and `publish-error`, with the client's rules (the client keeps its own for
  its dialogs). `primary`, `danger`, `modal-actions` and `warn` are common.
- **history**: its `<style>` became `styles.css`; the list `history` became `history-list`, and `selected`
  `history-selected`.
- **quickopen**: its `<style>` became `styles.css`. Its classes were `quick-open-…` though its id is `quickopen`, so all
  are renamed (`quickopen-dialog`, `-list`, `-shown`, `-where`, `-keys`, `-empty`, `-commands`, and `chosen`
  `quickopen-chosen`). Its test ids (`quick-open…`) and its list's element id stay: specs and `aria-controls` read them.
- **sync-git**: its point, syncs, is the core's `kuraa.backups` since 0422, so it was near. It drew the client's Settings
  classes (`components-group`, `components-note`, `menu-devices`, `device-dot` with `online`, `device-who`,
  `device-state`, `person-row`) and had no styles of its own. They became its own (`sync-git-group`, `-note`, `-list`,
  `-dot`, `-online`, `-who`, `-state`, `-add`), in a new `styles.css` with the rules as Settings applied them where its
  panel is drawn (`.settings-content .components-group`'s padding and `.settings-components .components-note`'s grid
  folded in). `muted` and `error-line` are common.
- **feature-example**: it got the manifest it lacked, as the host's tests had written one for it (id `marks`, bringing
  the features `marks` and `mark-lengths` and the format `marks`, `runtimes` node and bare, the points it requires,
  `uses` `kuraa.commit-line`, `provides` `marks.notes`, `may` `workspace.delete` and `notify`), with a label and a
  description, and a host module of its own, `src/host.ts`, giving both features, as the template's is
  (outside-component.test wrote that file itself; it now copies it with the rest). Its page part became `client.ts`'s
  default export. Its classes became `marks-…` (`marks-mark`, `marks-mark-mine`, `marks-list`, for `example-…`),
  renamed in features.spec and feature-hooks.spec, which locate the decoration by it. `RoomMark` moved from `index.ts`
  to `marks.ts`, which both halves share: the page half imported the type from the host's module, and the lint counts
  a type's import as reaching the file, so it held `index.ts` to the page's modules.
- **theme-editor**: its scoped `<style>` became `styles.css`; `te-…` became `theme-editor-…`, the root
  `theme-editor-panel`, and `over`, `given`, `bad` and `check` prefixed. The scheme's pressed button, which the client's
  `button.active` drew, is `theme-editor-active`, with that rule written `button.theme-editor-active` so that the page's
  hover still wins over it as before. Without `scoped` its selectors lost an attribute's specificity; where they meet
  the page's rules (`.menu-facts`' margin, `.pref-group`'s gap) they still win, later on the page at equal specificity.
- **blocks-mermaid**, after step 0's checks were corrected (above), which it waited for: the mark, and a `label`
  (`Mermaid`). It draws nothing with Vue and has no look of its own (Mermaid's SVG is styled by its theme variables),
  so no `styles.css`. Mermaid stays bundled into its page half, as nothing else shares it: built as one module, the
  page half imports only editor-kit, which the page shares.

What did not fit:

- **sealed.test could not load a host half** (`worktree-seal-host-halves`, merged first). It builds a component into a
  folder of the temporary directory, with no node_modules, and the host gives a host half what it shares through Node's
  resolve hook (`host-shared.ts`), which vitest's module runner does not take: every host half failed with "Cannot find
  package '@kuraa-writer/feature-kit/host'" (or `run-kit`). Step 0 sealed only the sidebar, which has none. The
  component's own `node_modules` is now linked beside its build when it has a host half: the workspace's copies, the
  ones the host runs with. The other branches' sealed tests pass with it, and fail without it.
- **blocks-mermaid was not sealed with the others** (sealed since, above): the check refused what Mermaid bundles, not anything of the renderer's. Built as
  one module, its page half carries Mermaid and its dependencies, and (a) `importProblems` and sealed.test read imports
  with TypeScript's `preProcessFile` in its JavaScript mode, which takes guarded CommonJS and AMD calls in bundled code
  (`require("util")` in lodash's Node check, `require("web-worker")` and `./elk-worker.min.js` in elkjs's fallback,
  `define(["layout-base"])` in cytoscape's UMD wrappers) for imports the page does not share; (b) the prefix check reads
  every `class:` property in the bundle as a Vue template's, so Mermaid's own objects (`{ class: "actor" }`, `task`,
  `rect`, …) are refused as unprefixed classes, though the record means to leave a bundled library's names to review.
  Its manifest also lacked a `label`. Sealing it waited for the check to read only real imports (ES `import`,
  `import()`, and `require` only in a host half) and only Vue's compiled names (the calls Vue's compiler makes, or
  none from bundled dependencies).
- **voice-cloud and voice-kokoro** wait for read aloud's point (H8, 0427), as the brief had it.

## Step 5 (first batch), as built

The editor's readers, sealed against its contract as 0423's steps 1–3 left it: each a branch of its own
(`worktree-seal-<component>`), made from `main` and merged alone, with this note after. Where a reader reads the
document, it reads `OpenDocument`'s common reads (path, type, header, text), and ProseMirror's view only where it needs
it. What each needed:

- **composition**: the mark, and its part of the editor's look (room below the end for typewriter scrolling, the other
  paragraphs faded) from the client's `style.css` to its `styles.css`; its exception in `component-classes.test.ts`
  went. The count at the page's foot reads `SurfaceDocument.opened()`: its header, and its words from ProseMirror's
  document where the surface has a view (counted as it is typed, without writing the text out at each change), else from
  its text as its type counts it (`proseWords`), for another engine's surface. Its plugins are ProseMirror's by nature
  (`editor.plugins`). Typewriter scrolling found its scroller by the core's class (`.editor-scroll`); it now takes the
  editor's nearest ancestor that scrolls, so it names no class of the core's.
- **cover**: its two `<style>` blocks became `styles.css`; the band's `repositioning` became `cover-repositioning`, and
  the picker's `link`, which nothing styled there (the client styles `.link` only inside its own panels), went. It reads
  its document through `editor.overTitle`'s band (path, header, files, who may change it), never the view. Its host half
  (Node's `crypto`, `fs`, `path`; zod built in) loads under Node and Bare as before.
- **words**: its two `<style>` blocks became `styles.css`. Its inspector section drew the inspector's classes for what
  sections share (`inspector-field`, `inspector-quiet`, `inspector-link`), which a sealed component may not: they are its
  own now (`words-section-field`, `-quiet`, `-link`), with the inspector's rules. The Words panel reads `opened()` as
  composition does (`count.ts`: `wordsOf`, `viewWords`); the ⋯ menu's foot (`editor.footer`'s `FooterDocument`) and the inspector's section
  (`InspectorHere`) give only the view, so there it counts from the view.
- **inspector**: its three `<style>` blocks became `styles.css`; the root `inspector` became `inspector-column`, and
  `shut` `inspector-shut`. The client's frame drew two classes in its prefix, the column at the right edge
  (`inspector-open` on the panes, `inspector-panel` on the panel): they are the core's, and are now `edge-open` and
  `edge-panel`; the exception went. It reads the open document as its surface is given it (`SurfaceDocument`: path,
  header, when it was saved) and hands its sections the view (`InspectorHere.view`) for those that count in it; it reads
  no view itself. Its sections' shared classes stay its own sections': sets' and links' sections draw them too, and take
  their own as each is sealed.

What did not fit:

- **Reading `OpenDocument` asks for `shell.tabs`.** `checkSources` reads the `@since` of each type a component names, and
  `OpenDocument` is `shell.tabs` 1.0's, so composition and words (which reach it through `shell.surfaces`'
  `SurfaceDocument.opened()`) now require `shell.tabs`, which they contribute nothing to.
- **inspector.spec runs in no project, and fails.** The browser projects' list (`playwright.config.ts`' `WEB`) does
  not name it, so it has not run, here or on CI, since the inspector was built (0210). Named and run, it fails on `main`
  as on these branches, past the sections and the words (line 49), at the notes (line 60): the embedded editor refuses
  the notes file the inspector has just made ("… is not a document that opens here", most likely as `embedEditor.ts`
  asks the file list for its type before the list has it: not looked into). It stays out of the list until that is fixed, apart from these seals.
- **Left for a later batch**: subdocuments, outline and find, which read the format's nodes, for Format 4.0's
  `semantics` and `lines` (0428 step 1, merged while this batch was built; its step 2 switches the readers):
  - *subdocuments*: its split and merge read Pandoc's node names (`footnote_ref`, `footnote_def`, `front_matter`,
    `heading`), which `semantics` gives as `note`, `heading`, `header.block` and `make.heading`.
  - *outline*: it finds headings by the node name `heading` (`semantics.heading`), and offers itself by
    `type.editor?.layout` (0428's `lines`).
  - *find*: it leaves a document of lines alone by `type.editor?.layout` (`lines`). Its seal also styles
    prosemirror-search's own classes (`.ProseMirror-search-match`), which are under no class of its own: the editor
    marked by its plugin (a `find-…` class on the view, as composition marks it) would put them under one.
- **0428 step 2 switches readers in composition and words too** (their counts' `liveWords`, the kernel's): it is built
  apart, against these seals.

## Step 5 (drags), as built

The corkboard, files and sets, sealed on `ctx.drag` (H4): each a branch of its own (`worktree-seal-<component>`), made
from `main` and merged alone, with this note after. The corkboard and files are §4's step 4; sets waited for step 5,
for its band under the title (`editor.underTitle`), which 0423's steps 1–3 left in the editor's contract, shared, so it
was sealed with them.
Each lost its own Pragmatic drag and drop (its three `@atlaskit/pragmatic-drag-and-drop*` dependencies), and with it
the last copies of Pragmatic outside the client. What each needed:

- **corkboard**: its `<style>` became `styles.css`; `cork-…` became `corkboard-…`, the root `corkboard-view`, and
  `dragging`, `drop-before`, `drop-after` and `num` prefixed (its test ids, `cork-…`, and its lists' element ids stay).
  Each card or row is an item carrying the board's own data (a symbol per board, so the other view of the folder, in
  another tab, takes none of it) and a sticky target whose hitbox is `horizontal` for cards and `vertical` for rows,
  asked as the mode changes; the cards or rows together a target holding them, so a card keeps the drop while the
  pointer is between two; `onDrag` fades the card dragged. Where a drop lands is the target's own `drop(dragged,
  where)`, in place of a monitor reading the innermost target's edge. Its host half reads a document's details and
  target by its type's header (`header.read`, through details' contract) and counts by its type (`proseWords`); it never
  read a format's nodes. Its `files` dependency went, which nothing had imported since H2.
- **files**: its `<style>` became `styles.css`; `tree-…` became `files-tree-…`, the root `files-tree`, and the rows'
  states (`selected`, `chosen`, `with-text`, `untitled`, `whole`, `shown`, `untyped`, `drop-onto`, `drop-target`,
  `dragging`, `drop-before`, `drop-after`) prefixed; `muted` stays the common class, whose colour the faded rows had.
  The client's touch rule for its rows (`.tree-file`, `.tree-dir-row`, `.tree-space`) moved into its styles. The
  files list (the core's dialog, `FilesList.vue`) drew `files-list…`, in the tree's prefix: it is the core's `file-list…`
  now, and both its exceptions in `component-classes.test.ts` went. Its kernel dependency went too (`FileIcon`'s type
  from feature-kit). Drags:
  - each row an item carrying its file's drag (`file`, the folder's path as before, with no `/`), so the panes, the
    editor's ⌥-drop and the sidebar's header take it as they took `{ kind: FILE_DRAG, path }`; and a
    target with a `tree` hitbox, asked as the pointer moves (a folder's mode changes as it opens, a row's as it becomes
    the last); a folder's open contents and the space below the rows targets with no hitbox (into that folder, the
    top level);
  - **the computer's files** are taken by every one of those targets (`outside`), into the folder it is (a folder's
    row: itself; a file's: its folder). The tree had one external target, its scroller, and found the folder under the
    pointer by `elementFromPoint` and the row's class; the innermost target taking the drag now says it;
  - **where a drop lands is worked out again as the pointer moves within a row.** `over` is told as the hitbox's place
    changes, but a document's middle (`make-child`, where no component takes the drop, `files.rows`) lands above or
    below it by halves, which the hitbox does not tell apart: the tree keeps the target it was last told of and asks
    again on `onDrag`'s `move`, with the pointer it gives (`dragged.y`);
  - `scroll` on its list, which now scrolls for any drag of the page and the computer's files (it scrolled for its own
    rows' alone); `onDrag` fades the row dragged and ends the drag (`end`), as its monitor did.
  Specs that located it by class renamed (newfile, sets, touch, corkboard, subdocuments).
- **sets**: its three `<style>` blocks (the list's, shared by its filters, sort and columns; the band under the title's;
  the inspector section's) became one `styles.css`; `set-…` became `sets-…` (its test ids, `set-…`, stay), the root
  `sets-view`, and its states prefixed, two of them renamed where a class already had the name: a finished row is
  `sets-row-finished` (the count below is `sets-finished`), and the band unfolded `sets-page-open` (a row's ↗ is
  `sets-open`). Its inspector section drew the inspector's `inspector-field`, `-quiet` and `-link`, which a sealed
  component may not: its own `sets-section-field`, `-quiet` and `-link` now, with the inspector's rules, as words' are.
  The client's touch rule for `.set-row` moved into its styles. Its kernel dependency went (`DocumentType` from
  feature-kit), and its `files` one, which nothing imported. Each row is an item carrying the list's own data and its
  file's drag (`file`), so the tree and the panes take a row dragged out of the set as before, and a sticky `vertical`
  target taking only its own list's rows while no sort is chosen; the rows together a target; `onDrag` fades the row
  dragged wherever it is taken. A document's start (the line under a row) is read by its type's meaning (`semantics`,
  `header.body`, switched in 0428 step 2), never Pandoc's node names.

What did not fit:

- **A target is told where on it, not where the pointer is, as the pointer moves.** `over` is told again only when the
  place its hitbox gives changes. That is enough for an edge, but not where a component divides a place further (the
  tree's halves of a document's middle). The tree asks again on `onDrag`'s `move`, keeping the target it was last told
  of; a target told of every move (or `over` given the pointer each time) would save that, if a second component needs it.
- **The computer's files are told only to targets.** `onDrag` hears no drag from outside the page, so the tree's rows
  take the computer's files as targets themselves, and the folder shown follows the innermost one, not the pointer
  between rows, which no target holds (the folder's space between two rows is its contents', so it lands in it).

Tests: for each, `sealed.test.ts -t <component>`, `component-classes.test.ts`, `vitest related` on its files, and the specs
`pnpm e2e-for` names with the drag specs (corkboard, files-added, image-files, panes, newfile, sets), in Chromium and
then WebKit; and touch.spec in the phone project once, on the three merged together on a branch thrown away after (its
row dragged by a finger, :798, passes). A component's own code read its renamed classes too, and a first run caught
sets' (its band's fields measured by `.set-page-field`, the ↑ from the new row's field by `.set-rows`):
a seal's renames reach `querySelector`, `closest` and `classList` too. Failing apart from these seals: touch.spec:268
(known on main); touch.spec:577 failed once with the three together (a folder's text in one text found two
`.editor-mount`s, its preview's and the live one's, as the editor swapped them) and passed alone; sets.spec:41 failed
once (who last changed a row, the shared host's name for the writer's) and passed alone, as it is known to.

## The kit components (engine-r, render-pandoc) and H7, as built

Of run-kit's code kinds (engines, environments, tools, renderers), env-podman and tool-tinytex were sealed in step 2;
engine-r and render-pandoc are sealed here, each a branch of its own (`worktree-seal-engine-r`,
`worktree-seal-render-pandoc`), made from `main` and merged alone, with this note after. Both stay run components:
they become features contributing to run-kit 5.0's points in 0427's "end of run components" merge, which comes after
H7 (0427 §7), with env-podman and tool-tinytex. What each needed:

- **engine-r**: the mark, and a `label` (`R`). Its host half imported only run-kit (and `run-kit/node`), feature-kit's
  `/workspace` (`findQuote`, `readable`, since H2) and Node's own modules already. Its own copy of pandoc's
  auto_identifiers, which H3 left for this step, went for Links' contract's `pandocIdentifier`, shared on the host;
  engine-r depends on Links for it. The two were not the same: Links' read by UTF-16 unit (`split('')`), so a letter
  beyond the Basic Multilingual Plane was dropped from a heading's identifier, where pandoc and engine-r's copy kept
  it. Links' now reads by code point.
- **render-pandoc, with H7**: a renderer gives what a host's render page runs for it (0300) as its **`page`**
  (`kuraa.run.code` 1.1, which no release has carried, so it joins 1.1 with `reads`): `RendererPage`, its
  `programs()` and `file(name)`, a `RenderPageFile` (a path of this computer's, or the bytes made for it, and its
  type). The hub keeps the loaded renderers' pages, in the order they were loaded, says their programs to the page
  (each once), and serves a render tool from the first that gives its name. So the host imports no renderer: hostCore's
  lint refuses `@kuraa-writer/render-*` as it refuses engines, and the host depends on render-pandoc only for its
  tests. render-pandoc's mark went, and it has a `label` (`Pandoc`); its host half imports only run-kit, `/workspace`
  (`findQuote`), its own dependencies (fflate, yaml, the WASI shim, typst.ts) and Node's own modules, and passes
  sealed.test under Node and Bare.

What did not fit as written:

- **The render page's wire was never render-pandoc's.** H7 has the host take "render-pandoc's programs and wire". Its
  programs (what this host has of pandoc.wasm, typst.ts and the fonts) are the renderer's, and are now its `page`. Its
  wire (`RENDER_PAGE_PATH`, `RENDER_TOOLS_PATH`, the messages' heads, `pack` and `unpack`) was only in its package:
  render-pandoc never imported it, and only the hub, the host's `RenderPage` and the app's render page speak it. It is
  the core's protocol between a host and its page, and moved to `@kuraa-writer/kernel/render-wire`.
- **The app's render worker still imports render-pandoc's jobs** (`pandocJob`, `typstJob`: pandoc.wasm under WASI and
  Typst, in the page's worker). The page is the app's, built with it, and H7 is about the host; a renderer whose page
  programs need other code in the worker would need the worker's code served too. Left until a second renderer wants
  the page.
- **sealed.test named as peers only a package's `dependencies`.** The host halves alone name feature-kit as a peer and a
  dev dependency (H2, as run-kit does), so both failed `checkComponent` ("imports `@kuraa-writer/feature-kit/workspace`,
  but its peerDependencies do not name it"). It now names what the package names among its `peerDependencies` too
  (both branches carry the same change).
- **Engine tests here**: engine-r's own unit tests ran whole (none needs R or Podman); the specs through it that run R
  in Podman (render.spec, run.spec) were skipped on this computer, which has neither.

## Step 5 (second batch), as built

The editor's readers that waited for Format 4.0 (0428 steps 2 and 3, merged at 3cbfb0a9), and two kit components
(details, preview) whose contracts H3 had published: each a branch of its own (`worktree-seal-<component>`), made from
`main` and merged alone, with this note after. Where a reader reads the document, it reads the format's meaning
(`semantics`, the one `header`, `lines`) or `OpenDocument`'s common reads, never format-pandoc's node names;
ProseMirror's view only where it works in it. What each needed:

- **subdocuments**: the mark, and its kernel dependency (`DocumentType` from feature-kit). It draws nothing of its own,
  so it has no `styles.css`. 0428 step 2 had already switched its split and merge to `semantics.note`, `heading`,
  `make.heading` and `header.block`; its plugin works in the view it is given (`editor.plugins`), as a split and a merge
  are changes made there. Its host half imports only the kit (and zod, built in) and loads under Node and Bare.
- **outline**: its `<style>` became `styles.css`; `current` became `outline-current`. It reads the headings by
  `semantics.heading` over the surface's view (`SurfaceDocument.view()`), as `semantics` reads ProseMirror's nodes and
  going to a heading is a selection made there; its menu is offered by the type's `lines`.
- **find**: its `<style>` became `styles.css`; its pressed buttons' `active` became `find-active`, with the border the
  client's `button.active` gave them. prosemirror-search's own classes (`ProseMirror-search-match`,
  `ProseMirror-active-search-match`), which it styled under no class of its own, are styled under `find-editor`, which
  its plugin gives each editor find is in (as composition marks its editor). What is code, where it never looks, is the
  type's `semantics.code` (kept in the editor's state by a plugin of its own, `codeIn`, before prosemirror-search's,
  which reads it as its state is made), else ProseMirror's `spec.code`, where 0428 step 2 had left the schema's flag.
  prosemirror-model became a dependency, not only a dev one: the prosemirror-search it bundles imports it, and the check
  asks a page half's imports among its peers.
- **details**: its three `<style>` blocks became one `styles.css`; its sections drew the inspector's `inspector-field`,
  `-quiet` and `-link`, which are now its own `details-section-field`, `-quiet` and `-link`, with the inspector's rules,
  as words' and sets' are. Its kernel dependency went (`DocumentType` from feature-kit). It reads a document's details
  from its header (`header.read`), never its nodes.
- **preview**: its `<style>` became `styles.css`; its `render-…` classes became `preview-…` (`preview-panel`,
  `-actions`, `-exporting`, `-on-save`, `-status`, `-needs`, `-made-from`, `-log`, `-frame`), and a render's state on
  its status line `preview-rendering`, `-done` or `-failed`. Its test ids (`render-…`) stay: specs and the Tauri spec
  read them. It reads no document's text: the host renders the file, and the panel follows where it is written
  (`SurfaceDocument.sync()`).

What did not fit:

- **links waits** for `semantics` to say three things it reads of Pandoc's schema: a link's mark and its extent (its
  decorations over `[words](doc:…)`, and what Open beside the cursor follows, read by the mark's name `link` and its
  `href`), a link by path made with the schema's `link` mark where a document has no id (`[[`, the chooser, a dropped
  file: `make.docLink` makes only a link by id), and a heading's own identifier (Pandoc's `{#harbour}` in the heading's
  `attrs`). 0428 step 2 named the first two as staying Pandoc's. Each is a member of `semantics` (a reader of links by
  their range, `make.link`, a heading's identifier) and so a format-kit minor, with format-pandoc's and R Markdown's
  answers: more than a reader's seal, and a change to the formats while 0423 step 4 moves the editor. Its seal is
  otherwise near: its imports are already shared modules, and its classes (`kuraa-doc-link…`, `kuraa-link-…`,
  `kuraa-linked-…`, `bookmarks-…`, and the inspector's `inspector-quiet`) and its look (a string in client.ts and one
  `<style>`) move as the others' did.
- **subdocuments.spec:75 (Split at cursor), failing on `main`, was the spec's race, not the split.** ProseMirror reads
  the page's selection a moment after it moves, as the browser says it moved: the keys, pressed as soon as the page's
  caret was at the heading's start, found the editor's selection still where the document had opened (the start of its
  text), and the split was refused ("Put the cursor in the text…"), in two runs of five. Logged in the page: the
  plugin's view saw the selection move from 42 to 59 some 20 ms after the keys. The spec now puts the caret with one
  click at the heading's left edge (no line-start key after it) and waits for the formatting bar's style, which is drawn
  from ProseMirror's selection, to say Heading 2; eight runs of eight passed.
- **Specs stale since the file tree's seal.** Four specs still named the tree by its old classes (`.tree`, `.chosen`):
  onetext.spec's chosen rows (fixed on subdocuments' branch), compile.spec's order of a folder's rows (four tests; fixed
  on details' branch), motion.spec's (fixed on preview's branch) and import.spec's (fixed on this note's). Each failed
  on `main`, finding no rows.

Tests: for each, `sealed.test.ts -t <component>`, `component-classes.test.ts`, `vitest related` on its files, and the
specs `pnpm e2e-for` names with its own, in Chromium and then, where its look moved, WebKit: subdocuments with
onetext.spec (web); outline and find with find.spec (and pdf.spec for find; web and WebKit); details with compile, sets,
templates and words (web and WebKit); preview with block-renderers, export, links, paired-devices, render-builtin,
render, tools, touch and motion (web), and export, render-builtin, block-renderers and motion (WebKit); render.spec's
tests that run R in Podman were skipped on this computer. inspector.spec, which would show details' sections, is still
in no project (the first batch's note).

## Step 5 (third batch), as built

Six kit components whose hooks H2 and H3 had given (step 3's list, sealed after the editor's readers), each a branch
of its own (`worktree-seal-<component>`), made from `main` and merged alone, with this note after. None reads the open
document: where one reads a document's text, it reads the format's meaning as format-kit 4.0 gives it (`header.read`,
`header.title`, `toPandoc`), never format-pandoc's node names. What each needed:

- **search**: its two `<style>` blocks became one `styles.css`. Its panel's classes were `search-…` already; the saved
  search's page drew `saved-…`, now `search-saved-page`, `-head`, `-query`, `-count`, `-refresh`, `-list` and `-open`,
  and its folder column `saved-muted`, which said what feature-ui's common `muted` says, now `muted`. Its test ids
  (`saved-…`) stay. Its kernel dependency went: `pageOf` (the page a place in a shown file's text is on, by
  `ShownText.pages`), which H2 left as search's, is its own (`search.ts`) and left the kernel; format-pdf's test, its one
  other reader, counts the pages started before a place itself. Its host half imports the kit and sets' contract (a
  set's columns), and reads a document's fields by `header.read`.
- **templates**: its dialog's `<style>` became `styles.css` (its classes were `templates-…` already). Its kernel
  dependency went (`DocumentType` from feature-kit), and so did its dependency on the file tree, which nothing in it
  imported since the order went to `/workspace` (H2). A template's title is written by the type's `header.title`.
- **compile**: its surface's `<style>` became `styles.css`. A row drew its kind and its being left out as bare
  classes (`folder`, `document`, `out`): they are `compile-row-folder`, `compile-row-document` and `compile-row-out`,
  and compile.spec reads the last. Its dependency on the file tree went, as templates'. A book's documents are those
  whose type gives `toPandoc`, each joined through it (0428 step 2 had switched it).
- **import**: its dialog's `<style>` became `styles.css`; the drop zone's `over` is `import-drop-over`, and its two
  link buttons' `link` (which the client styles only inside its own panels) `import-link`. Its imports were shared
  modules already: Devices' contract on the page, compile's and annotations' contracts on the host (H3).
- **import-notion** and **import-obsidian**: the mark alone. Both halves imported only shared modules already (the
  kit, `/workspace`, Import's contract, and Links' `pandocIdentifier` for Obsidian's links to headings) and their own
  libraries, built in; their host halves load under Bare (notion's linkedom and papaparse among them). Neither
  draws anything, so neither has a `styles.css`.

Where the code said otherwise than the survey: its rows for these six were measured before H2 and H3. Their kernel
values (`slugify`, `pathForTitle`, `KURAA_FIELD_PREFIX`, `proseWords`, the field names) had all gone to `/workspace`
by H2, and their contracts (`sets`, `devices`, `compile`, `annotations`, `import`, `links`) were shared by H3, so what
was left was the mark, `pageOf` and the types, the look, and the classes.

Nothing was skipped, and no stale spec was met.

Tests: for each, `sealed.test.ts -t <component>`, `component-classes.test.ts` and `vitest related` on its changed
files, and the specs `pnpm e2e-for` names, in Chromium and, where its look moved, WebKit: search with search,
search-pdf and feature-contexts (web and WebKit); templates and compile each with compile, sets, templates and words
(web), and their own spec in WebKit; import with import and paired-devices (web), and import in WebKit. compile.spec's
EPUB of a single document, which runs R Markdown in Podman, was skipped on this computer. import-notion and
import-obsidian ran no spec: the mark is read only by the lint and the two tests, so no spec could tell their
branches from `main`; import.spec, which imports a Notion export both ways and an Obsidian vault, passed on import's
branch in both engines.

## Step 5 (fourth batch), as built

Four of the editor's readers, against its contract as 0423 step 4 left it (the editor `@kuraa-writer/text-editor`, its
points versioned in `@kuraa-writer/editor/contract`) and Format 4.0: one text, the annotations, comments and coding,
each a branch of its own (`worktree-seal-<component>`), with this note after. One text and the annotations were made
from `main`; comments was made from the annotations' branch, and coding from comments', as both draw the annotations'
kit, whose classes the annotations' branch renames: they merge in that order. Where a reader reads the document, it
reads the format's meaning (`header.block`) or ProseMirror's view it is given, never format-pandoc's node names. What
each needed:

- **onetext**: its `<style>` became `styles.css`; the root `onetext` became `onetext-view` (a class that is the id alone
  is not prefixed; its other classes were `onetext-…` already). Its embedded editors were made as they came near the
  core's `.folder-view`, found by its class: now near the view's nearest ancestor that scrolls, found by its look, as
  composition finds its scroller. Its dependency on the file tree went, which nothing imported since H2 (the order is
  `/workspace`'s). It reads a document's header by `header.block`, and each embedded editor's view (`EmbeddedEditor.view()`)
  only for the arrow keys that go on into the next document, where the text ends being the view's question. It still
  finds the title the editor draws by the editor's class (`.doc-title`, `closest` and `querySelector`), a read the checks
  do not see: the editor's contract says nothing of where its title is.
- **annotations**: its look became `styles.css`: the band under the title, and the kit the types draw with (their
  contract's `el`, `button`, `viewLink`, `topAction`, `lineIcon` and the classes the types put on their panels), which
  the types also put on the page themselves with the contract's `useStyle('annotations', KIT_CSS)`. The kit's classes
  were `kuraa-…`: they are the annotations' own now, `annotations-…`, the panel `annotations-panel` (was
  `kuraa-comments`) and the box at the text `annotations-box` (was `kuraa-codebox`), renamed where comments and coding
  draw them and in two specs (comments, pdf-reading). A line icon gets its strokes from the kit's `annotations-icon`,
  which `lineIcon` adds beside the type's class for its size, so `LINE_ICON_CSS` and `KIT_CSS` left the contract. Its
  point's two halves were one module (`kinds.ts`), reached by both halves, whose type imports of the page's and the
  host's kits the lint refused there: the host's half is `host-kinds.ts` (`HostKind`, `HOST_KINDS`, `annotationsDocOf`,
  `annotationsOf`), the contract giving both as before, and the host's module no longer re-exports the page's `KINDS`.
  It reads the header by `header.block` and works in the view `editor.plugins` gives it (anchors and decorations are
  the view's).
- **comments**: its three strings of CSS (its own, the inline threads', a shown file's), which it put on the page with
  `useStyle` as it first drew, became one `styles.css`; its classes `kuraa-…` became `comments-…` (cards, threads,
  inline threads, the marks in the text, a shown file's list and chip), renamed in comments, inline-comments and
  paired-devices specs (block-renderers' `img.kuraa-drawing` is a rendered document's, render-pandoc's, and stays).
  A thread is drawn after the table its passage is in by prosemirror-tables' `tableRole`, no longer also by the node's
  name `table` (format-pandoc's table has the role). What is code it still asks of ProseMirror's `spec.code`, the
  schema's own flag (0428 step 2's note).
- **coding**: its CSS likewise became `styles.css`, its classes `coding-…`, and the code box's bare row states
  `coding-selected` and `coding-codebox-new`; coding.spec renamed. With no type left using it, `useStyle` left the
  annotations' contract on this branch.

The annotations' kit is drawn by other components (comments, coding, and a kind from elsewhere) under the annotations'
prefix, not theirs: it is the annotations' contract's, as H3 kept it ("a comment kind's"), styled by the base, which
each type requires (`annotations.kinds`), so it is on the page wherever a type draws it. The check reads only Vue's
compiled classes, and these three draw with the DOM, so the prefix is kept by review here, as for any DOM code; each
type's `styles` passes the selector check (every selector names one of its own classes).

What did not fit:

- **code waits for the editor's seal** (0423 step 5, `worktree-423-seal`). Its prefix's exceptions in
  `component-classes.test.ts` (`code-node`, `code-node-attr`, `-header`, `-tools`, `code-drawing`) are not code's: they
  are the editor's node views' (text-editor's `nodeviews.ts`), styled by the client's style.css, which that branch is
  moving to the editor's own styles. Sealing code means renaming those, under the editor's seal, in the files it moves.
  Once the editor's classes are its own, code's seal is near: its chunk controls' classes (`chunk-…`, `out-…`) prefixed,
  the client's `.chunk-button` and `.out-error` rules moved, and its own style put in with `useStyle` (`data-kuraa-code`)
  returned as `styles`. It also toggles `pending` and `stale` on the output element the editor's node view gives it.
- **library is a batch of its own**, as §4 has it among the large ones: 4,400 lines and eight `<style>` blocks; kernel
  values H2 left out for its step (`othersLink`, `isFormerLibraryChoice`, `WORKSPACE_BIBLIOGRAPHY` from the kernel in
  `cite.ts` and `links.ts`, `DocumentType`'s type); and the client's `.citation…` and `.note-body` rules to sort between
  it, the editor and format-pandoc.
- **The brief had onetext provide `editor.embed`**: it uses it (its manifest's `uses`); the editor provides it since 0423
  step 4. Nothing to move.

Tests: for each, `sealed.test.ts -t <component>`, `component-classes.test.ts`, `vitest related` on its changed files,
and the specs `pnpm e2e-for` names, in Chromium and then WebKit: onetext with onetext.spec (both) and touch.spec's
one-text tests (:422, :577, phone); annotations with coding, comments, inline-comments, paired-devices, pdf-annotations,
pdf-reading, pdf and rules (web), and coding, comments, inline-comments and pdf-annotations (WebKit); comments with the
same less coding (web; WebKit with pdf-reading) and touch.spec:577 (phone); coding with coding.spec (both). All passed.
In the annotations' `vitest related` run (36 files, the host's among them), peers.test:646 (a chunk run on another
device) and server.test:237 (a server's port taken from its first workspace) timed out under the machine's load and
passed run alone. No stale spec was met.

## Step 5 (fifth batch), as built

The two the fourth batch left: the Library, a batch of its own, and code, which waited for the editor's seal (0423 step
5, merged at 4b6a90bf). Each a branch of its own (`worktree-seal-library`, `worktree-seal-code`), made from `main` and
merged alone, with this note after. Neither needed splitting by halves. What each needed:

- **library**: its eight `<style>` blocks became one `styles.css`. Its classes were mostly `library-…` already; the rest
  are prefixed: the root `library` is `library-view`, an item's page `item-…` is `library-item-…` (the line naming its
  library `library-item-source`), a file's tab `file-…` `library-file-…` (its image `library-item-image`), Quote's
  chooser `choose-reference…` `library-choose-reference…`, the note's window `note-…` `library-note-…` and the link's
  `link-…` `library-link-…`; its bare states `open` and `active` are `library-caret-open`, `library-tree-row-active` and
  `library-item-open`. Its test ids stay; no spec read its classes. Four rules styled what nothing drew since an item
  became a page of its own (0179: `library-details`, `-detail-title`, `-abstract`, `-actions`) and went. What it styles
  of others' it styles under its own: the editor's title and text in the note's window (`.library-note-body
  .editor-title-block`), the shown file's view in a file's tab. Its kernel and feature-ui dependencies went (nothing
  imported feature-ui). The kernel values H2 left for this step:
  - **`isFormerLibraryChoice` is the workspace's**, so `/workspace` gives it (`@since feature-kit 5.0`, as no release has
    carried 5.0): what `.kuraa/references.json` held before it was the bibliography (0177's library chosen) is read as no
    bibliography yet by the core's renders and publications and by the Library's citing alike, and the three disagreeing
    would break a workspace. `WORKSPACE_BIBLIOGRAPHY`, its path, stays where H2 found it, in `/host` and `/client`, which
    the Library's host half imports it from.
  - **`othersLink` is the Library's own**: the banner's words for a note's link kept in step by another person's Kuraa,
    which no one else used (Devices words its notebooks' its own way, the host only re-exported it). It is in `links.ts`,
    beside the Library's other words for a link kept elsewhere, and left the kernel and the host's re-export.
  - **`DocumentType`'s type** from the kit's main entry, as sets' and details' are.
- **code**: its look was two strings, the chunks' CSS it put on the page itself as it first drew one (`useStyle`, a
  `<style data-kuraa-code>`), and the Packages dialog's `<style>` block; both are one `styles.css`, returned as its part's
  `styles`. Every class it draws is `code-…` or common: a chunk's controls and output `code-chunk-…` and `code-out-…`
  (the buttons' `run`, `stop`, `rebuild` and `clear` `code-chunk-run`, `-stop`, `-rebuild`, `-clear`; the output's
  `pending` and `stale` `code-chunk-pending` and `code-chunk-out-of-date`, as `code-chunk-stale` is the line saying the
  code changed; a table's `rowname` and `na` `code-out-rowname` and `-na`), the dialog's `packages…` and `pkg-…`
  `code-packages…` and `code-pkg-…`, and the session's line it gives the document's menu (`r-state`, `r-<state>`,
  `unsandboxed`, `unavailable`, `run-unavailable`) `code-state`, `code-state-<state>`, `code-unsandboxed`,
  `code-unavailable` and `code-run-unavailable`. run.spec and feature-hooks.spec read the new names; the test ids stay.

Where the code said otherwise than the brief:

- **The client's `.citation…` and `.note-body` rules are none of the Library's.** The chip (`.atom.citation`,
  `.citation-unknown`), the picker @ opens (`.citation-picker`, `.citation-option…`) and a note's body (`.note-body >
  :last-child`) are drawn by format-pandoc's editor module (`citations.ts`, `notes.ts`); the Library only gives them
  citing (`library.citing`). By 0418 §7 a format's node views and its plugins' drawing are its own look (format-kit's
  `styles`, H5), so they are format-pandoc's, and are left in `style.css` for the formats' merge (H5), as 0423 step 5
  left `.atom` and `.footnote-ref`. Nothing of them is the editor's: it styles its own chips (`.editor-atom.citation`).
  What the Library did share was a name: its note window's box was `note-body` too, so the client's rule for Pandoc's
  notes reached it; it is `library-note-body` now.
- **The client's `.chunk-button` and `.out-error` rules were gone already**: 0423 step 5 moved the editor's look and gave
  its own buttons `editor-chunk-button`. The chunks' look was all code's own, in its `useStyle` string.
- **No `code-node*` or `code-drawing` exception was left**: step 5 renamed them `editor-code-node…` and
  `editor-code-drawing`, in the editor's look, and `component-classes.test.ts` has no exception.
- **format-rmarkdown draws `code-chunk`** (its schema's `toDOM`, `pre.code-chunk`), in code's prefix. Nothing styles it,
  and none of code's classes is that name; it goes with format-rmarkdown's own seal (step 6), as a format's class
  `format-rmarkdown-…`.

What did not fit:

- **The styles check started a part with no services.** `checkComponent` starts each page part with the fakes to read
  its `styles`, and gave it none: code asks for `kuraa.code` as it starts (to draw the chunks), and the fake threw ("uses
  the service kuraa.code without its manifest saying so"), so its styles could not be read. The check now gives the
  part the services its manifest names (`requires`, `uses`): the core's faked as component-fakes fakes them
  (`kuraa.code`, `kuraa.blocks`, `kuraa.formats`), any other none here now (null), as a part using what may be absent
  has to take (`component-test/src/classes.ts`, on code's branch).

Tests: `sealed.test.ts -t <component>`, `component-classes.test.ts`, and for each, its own suite and `vitest related`
on its changed files; the specs `pnpm e2e-for` names, in Chromium and then WebKit. library: `vitest related` on its
files with the host's `references.test.ts` (89 files; host-bare's bare.test failed, as it does in a fresh worktree),
navigation, pdf-links, pdf-quote and references (web, 23 passed), and pdf-links, pdf-quote and references (WebKit, 15
passed). code: its suite, component-test's classes and bundled tests (for the check), feature-hooks and run (web: 5
passed; run.spec's two skipped, as this computer has no Podman, and the Packages panel needs the network), and
feature-hooks' Running code test in WebKit. No stale spec was met.

## H5, as built

A format's look its own (0428 §5): `FormatPage.styles`, one stylesheet for everything a format draws, on the page while
the format is in use. The member was in `kuraa.format` 4.0 already (0428 step 3 made it, with the page half's other
neutral members), so H5 needed no minor: what was left was format-pandoc's look, about 80 rules in the client's
`style.css` and some in the editor's `styles.css`, each moved by 0418 §7 to the format that draws it. On its own
branch (`worktree-formats-h5`), from `main`:

- **Every class format-pandoc draws is `format-pandoc-…`**: its editor module's node views and plugins (notes,
  citations and the picker `[@` opens, images and their bar, columns, conflict blocks, a task's box, the table's menu),
  its schema's `toDOM` (a task's item, a footnote, a fenced div, front matter, raw and math blocks, bracketed spans, its
  atoms; `parseDOM` in step, so the clipboard's HTML reads back) and the Source view's marks (`format-pandoc-tok-mark`,
  `-tok-url`, `-tok-code`, `-hung`). The bare ones are prefixed too: `atom` `format-pandoc-atom`, a note's block
  `format-pandoc-note` (its unused label `format-pandoc-note-unused`), the picker's active option
  `format-pandoc-citation-active`; the table's menu is no longer the client's `context-menu`, it is
  `format-pandoc-table-menu` with its own divider and its own look, the coarse pointer's sizes included.
- **Its rules are its `styles.css`**, returned as its page half's `styles`. Where a rule was the document's as a whole
  under the editor's `editor-prose` (cells selected together, a task's item, a note's block, an image alone on its
  line), it is under `format-pandoc-doc`, a class a plugin of the editor module puts on the editor's view of a Pandoc
  document, at the specificity it had. The editor's bullet marker no longer names a task (`li:not(.task)`): the format's
  marker rule wins for its own items.
- **R Markdown's documents take the same look**: they are drawn by the same editor module (`createPandocEditor`), so by
  the same classes, styled by format-pandoc's `styles` (the annotations' kit is the precedent: the provider's classes,
  drawn by a contract's code).
- Specs read the new names (notes, click, cues, images, image-layout, polish, typography); test ids stay.

Tests: `vitest related` on its files with `component-classes.test.ts` (host-bare's bare.test failed, as in a fresh
worktree); citations, click, conflicts, cues, image-layout, images, notes, polish, references, source, tables and
typography (web, 52 passed), the eight whose look moved in WebKit (29 passed).

## Step 6 (formats), as built

Each format a branch, made from `main` (format-pandoc's on H5's, links' on format-pandoc's, as each needs the one
before): `worktree-seal-format-text`, `-format-image`, `-format-pdf`, `-format-office`, `-format-pandoc`, and
`worktree-seal-links`. What each needed:

- **format-text**: the mark gone, a label (Text files), its type's `DocumentType` from format-kit, the kernel a dev
  dependency (its tests').
- **format-image**: its `<style>` blocks one `styles.css`, given as its page half's `styles`; its classes
  `format-image-…` (the file's view, its bar, title and zoom, the fitted and unsized states); image-files.spec reads
  the title's class.
- **format-pdf**: its classes `format-pdf-…` (the view, its bar, find's row, the pages, a page, its marks and the
  caller's layer; the file's view; `active` `format-pdf-active`); test ids stay, the dynamic `pdf-page:` and `pdf-mark:`
  ones too. **pdf.js's viewer stylesheet is scoped to the view**: it was imported whole (`pdfjs-dist/web/pdf_viewer.css`,
  every selector bare, `:root` variables among them). `scripts/viewer-css.mjs` writes it again from the pdfjs-dist
  installed with every top-level selector under `.format-pdf-view` (`:root` the class itself; a nested rule, CSS
  nesting, left as it is, since its selector is relative to its parent's), as `src/view/pdf-viewer.css`, given with the
  format's own look as its `styles`; a test keeps the file equal to what the script writes, so a pdfjs-dist update
  says to run it. `pdfViewer`, pdf.js's own class for the box its pages go in, is set by the code. Its own rules over
  pdf.js's elements are under `.format-pdf-view` too, keeping the cascade they had. Devices' document page and the
  specs (paired-devices, pdf, pdf-reading, touch) read the new names. H9 (merged meanwhile) and the seal met in
  PdfView: the layer's rule is the format's, over the text.
- **office becomes format-office**: the package `@kuraa-writer/format-office` in `packages/format-office`, its component
  id `format-office`, its label Office documents; **the type id stays `office`**. Renamed in the formats list, the
  LibreOffice build and its workflow, `.gitignore`, the lint's blocks, own-components.test, office.spec and the wiki's
  package table. **A person's settings need nothing moved**: what names an office format names the type (`editorsOff`,
  a workspace's types, the services' routes `/api/formats/office/…`), not the component, and no setting is keyed by a
  format component's id. Its classes `format-office-…` (its bare `current`, `sheet` and the document's kind prefixed),
  its `<style>` blocks its `styles.css`.
- **format-pandoc** (after H5): the mark gone, a label (Pandoc Markdown). Its kernel imports are format-kit's: the kit's
  main entry gives `relativeTarget` and `workspacePath` too (`@since` 4.0, as no release carries it), and format-pandoc's
  re-export of `DOCUMENT_ID` and `HEADING_ANCHOR`, which nothing read from it, went. The header's form draws
  `format-pandoc-header-…` (its mode switch `-segmented` with `-mode-active`, its spacer `-spacer`), and its rules,
  a narrow screen's too, moved from the client's `style.css` into its `styles.css`; the client keeps `.segmented` for
  Add workspace and Invite. Its Source view's look takes CodeMirror as the page shares it, as the editor's Source view
  does (a lint block of its own). `@lezer/common`, `@lezer/lr` and `prosemirror-transform`, which its page half
  imports as the page shares them, are its dependencies; the kernel a dev dependency.
- **links**, with the semantics members it read Pandoc's names for (`kuraa.format` 4.0, which no release carries, so
  not a minor): `link(mark)`, a link written over words, its address (its extent the words the mark is on);
  `headingId(node)`, a heading's own identifier; `make.link(href, text)`, words linked by a path or an address; and
  `make.linkMark(href)`, to put over words already there. format-pandoc answers them, R Markdown through it. links reads
  only those: `[words](doc:…)`'s decorations and the bubble's link by `link`, a heading's anchor by `headingId`, a link
  by path by `make.link` (`[[`, Link to document…, a document dropped) and over selected words by `make.linkMark`. Its
  classes `links-…` (the link drawn `links-doc-link…`, the picker's and chooser's `links-…`, Linked from's
  `links-linked-…`, the bookmarks' `links-bookmarks-…`, its quiet line `links-quiet`, the inspector's own no longer),
  its STYLES string and the bookmarks' `<style>` one `styles.css`.

Where the checks were corrected:

- **A host half's optional dependency**: pdf.js's legacy build, which format-pdf's host half carries, requires
  `@napi-rs/canvas` in Node where it is there. `importProblems` takes `optionalDependencies` as it takes
  `dependencies`, and format-pdf names it there.
- **CSS nesting**: the styles check reads a nested rule as under its parent's selector (pdf.js's stylesheet nests).
- **A page module that asks for the document as it loads**: the Markdown parser format-pandoc's page half carries
  (decode-named-character-reference's build for the browser) makes an element as it loads. The check runs a page
  half's modules with a stand-in `document` where Node has none, so its `styles` are read.

What did not fit:

- **format-rmarkdown is not sealed.** Its page half takes the header's form and the Source view's look from
  format-pandoc's `/page` (a Vue component and CodeMirror's), which the page does not share; bundled into R Markdown it
  would draw `format-pandoc-header-…` classes outside its prefix, which the check refuses, and its own copy of the form.
  Sealing it wants those through format-pandoc's contract: a page service of format-pandoc's that mounts the form for a
  type's fields and gives the Source view's look, or format-kit letting a format's page half name another format's
  page members. Either is a decision of its own. Its `code-chunk` class (in code's prefix, styled by no one) goes to
  `format-rmarkdown-…` with that seal. (Built: "format-rmarkdown, as built", below.)

Tests: for each, `sealed.test.ts -t <component>`, `component-classes.test.ts`, its own suite, and the specs `pnpm
e2e-for` names in Chromium, then WebKit for each look that moved. format-text: sealed. format-image: sealed;
image-files (web and WebKit, 10 passed). format-pdf: sealed and the checks' tests; its suite (20); pdf, pdf-reading,
pdf-annotations, pdf-links, paired-devices, search-pdf, references and read-aloud (web, 39 passed), pdf, pdf-reading
and paired-devices (WebKit, 20 passed); after H9's merge, paired-devices, pdf-links and pdf (web, 19) and
paired-devices (WebKit, 14). format-office: sealed, its suite and own-components (17); office (web and WebKit, 6
passed, 2 skipped). format-pandoc: sealed; component-test's bundled and classes tests, format-pandoc's and
format-rmarkdown's suites (445); header, find, links, app, components, image-files, navigation, panes and preferences
(web, 45 passed), header (WebKit, 5). links: sealed; `vitest related` (host-bare's bare.test failed, as in a fresh
worktree); inspector, links and header (web, 13 passed), the same in WebKit (8). At the end, on links' branch (H5, format-pandoc and links together), touch in the phone project: 14 passed, and a finger's targets failed in Settings › Components (`.component-check` hidden), as it does on `main`.

## format-rmarkdown, as built

The owner's choice of the two step 6 left open: **a page service in format-pandoc's published contract**, which R
Markdown asks for as any component asks for another's service. On its own branch (`worktree-seal-format-rmarkdown`),
from `main`:

- **format-pandoc's page service, `format-pandoc.page` 1.0.** Its name and type are in its `/editor-contract` (the
  page's, already shared): `PANDOC_PAGE`, and `PandocPage`, whose `headerForm(type, element, ctx)` mounts the header's
  form for a type's fields (Pandoc's, then the type's own) into an element, and whose `source()` gives the Source view's
  look. Both are tagged `@since format-pandoc.page 1.0`, so a component using them has to name the point. Its page half
  offers it (`services`), drawn by its own code (`page.ts`, the Vue form and the CodeMirror look), and its manifest
  provides it. The form keeps drawing `format-pandoc-header-…` inside the element, styled by format-pandoc's `styles`;
  the `/page` entry R Markdown imported is gone from its exports.
- **What a format's page half is given (format-kit 4.0, which no release carries, so no minor).** A format's page half
  had no context: `defineFormat` is a value, and `source()` took nothing. Now `FormatPageContext` has `service(name)`,
  as an editor module's `EditorContext` does; a header form's context extends it, and `source(ctx)` is given it.
  `FormatPage.services` are the services a format's page half offers other formats, each under its component's id.
  The client's formats (`formats.ts`) resolve a name among the formats' page halves, the app's own first; the feature
  host keeps of a component's format only the services under its id, as it does for a feature's. Settings › Document
  gives the form the service (its header's `service`); `kuraa.formats` (1.1, unreleased) gains `source(type)`, the
  type's look given the page's context, which the editor's Source view and past versions read in place of calling the
  page half's `source()` themselves.
- **R Markdown's page half** gives `headerForm` and `source` that ask `ctx.service(PANDOC_PAGE)` and pass its own type.
  Where nothing offers it, the form draws nothing and keeps nothing and the source is plain. Its manifest names
  `format-pandoc.page` in **`uses`**, not `requires` as the brief said: it does without (Document settings with an
  empty form, the source plain), and `requires` of another component's point only switches features off, which a
  format is not. It names `library.citing` as before (its editor module, Pandoc's extended, asks for it), and so now
  depends on `@kuraa-writer/library`, which the check asks of a component naming one of the Library's points.
- **The rest of the seal**: the mark gone, a label (R Markdown), its types from format-kit (the kernel a dev
  dependency), and its chunk's class `format-rmarkdown-chunk` (was `code-chunk`, in code's prefix; drawn by the editor's
  code view, so styled by no one, `parseDOM` in step).
- **The check reads a format's asking too**: `checkSources`' `asks` counted only the host's and the page's contexts'
  `service`; it now counts format-kit's (a page member's) and prosemirror-kit's (an editor module's, since the kits'
  split, 0434), so a service a format asks for by a known name must be in its manifest.
- **After the kits' split (0434, merged meanwhile)**: R Markdown's page half and format-pandoc's take `defineFormat` from
  `@kuraa-writer/prosemirror-kit`, R Markdown's manifest requires `kuraa.prosemirror` as main gave it, and `FormatsService`
  is page-kit's.

**Why a service, and not format-kit letting one format use another's page members.** A member named by type
(`headerFormOf('pandoc-markdown')`) would draw Pandoc's own fields, not R Markdown's: the form needs the type it is for,
which a service's method takes. It would also make every format's page members a public surface of the kit, versioned
with `kuraa.format`, where a service is format-pandoc's own point, provided at its own version, named in the manifest of
whoever uses it and checked like every other service. And it is the model's way (0418 §9): a provider offers, a
consumer asks by name, nothing is reached into.

Tests: `sealed.test.ts -t "format-rmarkdown|format-pandoc"` (sealed; first refused for the Library's peer, above),
format-rmarkdown's and format-pandoc's suites, component-test's and component-fakes' own tests and
`component-classes.test.ts` (36 files, 605 passed); header (a new test: an R Markdown document's form, with its own field
added and written, and its Source view's look) and source (web, 8 passed), header (WebKit, 6 passed). run.spec, which
`e2e-for` also names, runs R in Podman, which this computer has not.

## The end, as built

§4's step 7, on its own branch (`worktree-426-end`), after format-rmarkdown's seal (the last mark) and the kits' split
(0434), both merged into it:

- **No `unsealed` mark is left**, and nothing reads one. The lint's components are every package with a component's
  manifest that has code (`COMPONENTS`, from the packages), each held by its sealed blocks; sealed.test checks every one
  (its first test now asks for the sidebar, the editor and both Pandoc formats among them); `component-classes.test.ts`
  lost its two exception lists and the test that kept them to unsealed components: the client styles and draws no
  component's class, with nothing excepted.
- **From the lint**: `contractOnly` (a component reaching another's package but its contract), which `sealedTo` says
  for every component, as the table shares only contracts; `CLIENT_EXTRA` (files run in the browser beside a client
  half), which the halves' reach says; the `FEATURES` list's ten names and the throw that kept it complete, and with them
  the three per-feature blocks (a feature's files, its client files, its contract), which the sealed blocks replaced for
  every component. `FEATURES` is now read from the manifests (a component bringing features), for the core's rule that
  it imports no feature. What depends on a component kit and is neither a component nor the core (references-file, the
  host test's provider, Q11) is found the same way, held to a feature's rules and kept from the core, without its name.
- **The manifest schema had no field for the mark**: the mark was a `package.json` field beside `kuraa`, read only by
  the lint and the two tests, so nothing in the host or its schema changed. Nothing else of the core kept anything for
  unsealed components.
- **The wiki's *Making components*** says that Kuraa's own components pass the same check as anyone's, every one, with
  nothing to list for a new one.
- **touch.spec's "a finger's targets"** (failing on `main` since 0417 step 5a, a0de1794, not since the seals): the
  test, not the page. Settings › This device draws the device's features with Components' `.component-check`, earlier
  in the window and hidden while another section shows, so `.first()` found a hidden box while Components' were seen
  and 44px. It takes the box seen now, and checks This device's targets in their own section
  (`worktree-fix-touch-targets`).

`unsealed` is now in the records alone, but for apps/web's identity code, whose `Unsealed` is a person's keys opened
from their sealed box, another sense of the word, left as it is.

**What is left**: nothing of the seal. **What the batches deferred**, from their notes, for later work:

- **Class names a component's DOM code sets** (`classList`, `className`, a bundled library's own) are not read by the
  prefix check, only Vue's compiled names; they are left to review (step 0).
- **A page half that touches the DOM as it starts**, or uses top-level await, fails the styles check rather than being
  skipped (step 0): the fakes' own bar.
- **`ctx.drag`'s `over` is told only as the hitbox's place changes**: the file tree works out a document's halves again on
  `onDrag`'s `move`; a target told of every move would save that, if a second component needs it. And the computer's
  files are told only to targets, so the folder shown follows the innermost target, not the pointer between rows (drags).
- **The app's render worker still imports render-pandoc's jobs** (`pandocJob`, `typstJob`); a renderer whose page
  programs need other code in the worker would need the worker's code served too: left until a second renderer wants the
  page (H7).
- **Reading `OpenDocument` asks for `shell.tabs`** (now page-kit's), so composition and words name a point they contribute
  nothing to (first batch).
- **A format's page half is not asked for by its manifest in the page**: `FormatPageContext.service`, like
  `EditorContext.service`, gives any service a format offers by name, and the manifest's `uses` is checked by
  `checkSources` (a known name) and by the host's manifest checks, not as the page answers (format-rmarkdown's seal).
- **Two libraries are bundled by one component each** (`prosemirror-search` by find, `prosemirror-tables` by
  format-pandoc): a second user of either makes it a shared module (Risks).

Tests: `sealed.test.ts` whole, component-test's own tests and `component-classes.test.ts` (9 files, 176 passed); the
lint, with a component's import of another's page half, the core's of a feature and references-file's of the host each
still refused; touch in the phone project on its branch (15 passed).

## references-file, a component (Q11's condition met), as built

On 7 December the owner asked for the last loose ends of the seal to be fixed, this among them: a CSL JSON file on the
computer is wanted as a library, the condition Q11's recommendation named. So references-file is a component, sealed as
every other, and ships.

- **Its manifest** is `package.json`'s `kuraa` (it was a `MANIFEST` constant only the host test read): a person's
  feature, on by default, `runtimes: ["node"]`, requiring `kuraa.host` 6.0, `kuraa.host.person`,
  `kuraa.host.credentials` and `references.sources` 1.0, as Zotero's does. Having a manifest and a host half, it is found
  by `sealed.test` and the lint as a component, with nothing to list.
- **Shipped beside Zotero**, in `@kuraa-writer/run-components`' `nodeFeatures`: the desktop app, the host's command
  line, the server and `pnpm dev` pass it. Not the phone's host: it reads a path with `node:fs`, and a path on a phone
  names nothing a person keeps their library in.
- **Its credential, the file's path, stays on the computer it was given to**: no `travels` (a path means nothing on
  another computer) and no `seat` (a server's seats never name a file on the server, which would let a person there
  read the server's files). Unchanged from the fixture.
- **Words**: References' line for no source reachable, and its and the Library's descriptions, name a CSL JSON file
  beside Zotero; the wiki's *Using Kuraa* says how to add one.
- **Not built**: a file chooser for the path. The row takes the path typed or pasted, as the fixture's did; the core's
  credential rows have no file field.
- **The host test** reads its manifest from `package.json`.

## What it costs

- **About 60 merges**: 4 shared hooks, 2 host hooks, H9's minor, one per component, a first and a last; and H8's
  record.
  Most are small. The large ones are devices, library, search and format-pandoc.
- **`style.css` loses its components' rules** (well over a hundred with format-pandoc's editor), and 48 `<style>` blocks
  become 29 `styles.css` files.
- **Browser specs change with their components' classes**: 49 of the 80 specs locate something by a class (136 classes
  in all, `.devices-tree-row`, `.code-node`, `.pdf-overlay` the most read). Each merge renames its component's classes
  in its specs, and gives a test id where a spec reads a class for something other than its look.
- **feature-kit gains `/workspace` and `ctx.drag`; feature-ui its common classes; 15 contracts are published** (format-pandoc's among them). They
  are added before any release carries them, so as additions, not majors.
- **No person's data changes.** Class names, contracts' homes and imports are code. Manifests change only for H8.

## Risks

- **Performance.** Each running part puts its `styles` on the page, so about 45 `<style>` elements in place of one
  sheet. That costs little to parse, but a part's look exists only while it runs. A contribution drawn inside another
  surface (a details section in the inspector) loses its look with its part, which is right, as it is then not drawn.
  `ctx.drag` adds one call per row registered and nothing per move. The seal test builds every component with Vite,
  roughly 2–4 seconds each, about three minutes in all on CI. Locally only the component's own `describe` is run.
- **The phone.** Touch drags (0347) are made from browser events that the page's Pragmatic takes. `ctx.drag` keeps
  that copy, so the tree and sets still drag on a phone. A component's touch rules (a long press's callout, sizes for
  a finger) move into its `styles` with the rest, so each component with touch rules (files, sets, the formatting
  bar's neighbours) is tried in WebKit at a phone's width before it merges. Host halves on Bare (iOS) are checked
  against Bare's module table by the same test.
- **One copy of each library.** Yjs stays the session's (the lint's `noYjs`). ProseMirror's packages, Vue and
  CodeMirror's core are shared. Pragmatic becomes the page's alone (H4). pdf.js stays format-pdf's alone once `PdfView`
  leaves the table (H9). Two libraries are bundled by one component each, `prosemirror-search` (find) and
  `prosemirror-tables` (format-pandoc); a second user of either makes it a shared module. The seal test fails a
  component that bundles a shared module.
- **Other chats in the same files.** `style.css` loses rules in nearly every merge, and so does the editor's track (its
  260 lines). The hunks are apart, but they do have to take turns. `feature-kit/src/client.ts` gains `ctx.drag` while
  0423's step 2 adds to `kuraa.page`, so the minors are numbered as they merge. `eslint.config.js` and the test read the
  packages' marks, so no list is edited per component. The rooms (0423 step 1) are being built now. The personal
  backup (0422) merged as this was written, on the core's copying: H8's syncs point builds on it.
- **Prefixes in specs.** A class renamed breaks the specs that locate by it (49 of 80 do, for some class). `pnpm
  e2e-for` names the specs a component's files reach, and those are run in the merge that renames them.

## Questions for the owner

1. **The scope.** Every component, Kuraa's own included, sealed to the bar a component from elsewhere meets (imports,
   look, test), and still built into the app. Or Kuraa's own also loaded as components from elsewhere are.
   *Recommended: sealed, still built in. Loading from elsewhere changes nothing that sealing tests, and it can come
   later on its own.* *Settled by [0426](0426-every-component-sealed.md).*
2. **The workspace's conventions** (H2): a shared kit module re-exporting the kernel's members by name. Or the kernel
   published and shared whole, or each component its own copy. *Recommended: the kit module. The kit then says what is
   relied on, the kernel stays the core's to change, and copies would disagree.* *Settled by [0426](0426-every-component-sealed.md).*
3. **Components' contracts** (H3): published and shared, one copy, the provider's. Or published and bundled into each
   user. *Recommended: shared. Their functions read their component's data and have to agree with the version that
   writes it.* *Settled by [0426](0426-every-component-sealed.md).*
4. **Class names** (§3): a prefix (the component's id), every selector under one of its own classes, checked on the
   parsed `styles`. Or a shadow root per surface. *Recommended: the prefix. Contributions nest across components, and a
   shadow root would keep their styles out.* *Settled by [0426](0426-every-component-sealed.md).*
5. **The common classes** (H1): a closed list in feature-ui, moved out of the client. Or every component styles its own
   buttons, banners and fields. *Recommended: feature-ui's list. Components look alike, and the theme reaches them in
   one place.* *Settled by [0426](0426-every-component-sealed.md).*
6. **A component's look** (§3): a `styles.css` imported `?inline`, no `<style>` blocks in its `.vue` files. Or strings
   in TypeScript, as the sidebar's `styles.ts`. *Recommended: the CSS file. An editor reads it as CSS, and Vite makes
   the string.* *Settled by [0426](0426-every-component-sealed.md).*
7. **Drags** (H4): `ctx.drag` in the page's context, with Pragmatic's hitboxes, scrolling and the computer's files. Or
   Pragmatic made a shared module that components import. *Recommended: `ctx.drag`. Drags between components and the
   phone's drags work only with one copy, and a library's API would become Kuraa's contract by accident.* *Settled by [0426](0426-every-component-sealed.md).*
8. **The mark** (§3): `"unsealed"` in each package until its merge, new packages sealed from their first commit. Or
   one list of sealed components. *Recommended: the mark. No two merges edit the same line, and nothing new starts
   unsealed.* *Settled by [0426](0426-every-component-sealed.md).*
9. **The renderer's page programs** (H7): given through `kuraa.run.code` 1.1. Or render-pandoc declared the core's.
   *Recommended: the point. Pandoc is one renderer, and another would need the same way in.* *Settled by [0426](0426-every-component-sealed.md).*
10. **The order** (§4): hooks first, then near, kit, drags; the editor's readers after 0423's steps 1–3; formats after
    Format 4.0 and 0423's step 4. *Recommended: each step is worth having alone, and the early ones touch nothing the
    editor's track touches but `style.css`.* *Settled by [0426](0426-every-component-sealed.md).*
11. **references-file**, a reference source with no manifest that only a host test uses: made a component (a
    manifest contributing to the Library's point for reference sources, H8), or moved into the host's tests.
    *Recommended: a component, if a CSL JSON file
    on the computer is wanted as a library; otherwise the test's fixture.* *Settled by [0426](0426-every-component-sealed.md).*
