---
status: in progress
area: components
---
# 0196 · Components from elsewhere

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0326](0326-run-4-a-version-for-each-kind.md), [0331](0331-format-3-the-drawing-checker-the-cores.md), [0334](0334-the-pdf-viewer-the-pdf-formats.md), [0403](0403-one-manifest-versioned-points.md), [0417](0417-feature-5-shell-and-surfaces.md), [0492](0492-smaller-downloads.md), [0925](0925-your-components-from-a-git-repository-or-a-zip.md), [0926](0926-the-kits-from-kuraas-source.md), [0944](0944-components-released-on-their-own.md) and [0972](0972-the-page-and-the-app-hold-what-they-are-given.md).
<!-- /made -->

**Status: going ahead; steps 1 to 14 built, publishing awaiting the owner** (*"Yes, let's move forward with this"*): see [Built](#built). A design for what [0091](0091-the-feature-runtime-commands-and-places.md)
left open ("Features come from this repository, for now") and the end of
[0189](0189-what-a-review-of-the-components-found.md) listed: how someone outside this repository
writes a component, of any kind, and how a host's owner adds it. Its steps are ordered so that each is
useful alone and none needs the next.

The owner, in 0091: *"For now, they're first party, but eventually I want all components to be
addable by 3rd parties."* And, asked about a review of the components: *"What could be done to make it
more generalizable for use by other people who want to extend the kuraa application further?"*

## What is there now

- **Run components load at run time; nothing else does.** Engines, environments, tools, syncs,
  renderers, reference sources and devices come from a package or a path named with `--component`,
  imported by the host (`components.ts`), checked, and refused with a reason. Features and formats
  are passed in by the program that starts the host (`standardFeatures`, `standardTypes`); their client
  halves and editor modules are built into the page (`apps/web/src/main.ts`), so adding one means
  rebuilding the app.
- **The contracts cannot be built against from outside.** `@kuraa/feature-kit`, `run-kit`,
  `editor-kit`, `feature-ui` and the kernel are private workspace packages whose exports are their
  TypeScript sources. Nothing is published, and the example feature (`@kuraa/feature-example`) is
  built with the app.
- **A version is one number, and must match exactly.** `FEATURE_API_VERSION` is 2 and
  `RUN_API_VERSION` 1; a component written for another is refused, or, in the page, said to be (0189).
  Every addition since was made optional instead, so it would not count as a change: 29 members of the
  contracts are documented as "absent in a core from before it", and every component has to check for
  each of them, even though no such core can load it.
- **Some of the core's contract serves one component.** `CoreHost.references` and `CoreHost.devices`
  exist for the library and the Devices view, and run-kit has a fixed list of seven kinds; each new kind
  (0177, 0181) has changed the core and both contracts.
- **Ids are flat, and keys go first come, first served.** `FEATURE_ID` is a lower-case word, unique
  only because one repository chose them all; commands' keys go to the first component listed that
  claims them (0091, 0189).
- **What stays, whatever is chosen here** (0091, "Components are trusted as installed programs"):
  every component has full access; only the host's owner adds one; **a workspace never brings code**,
  and `.kuraa/features.json` turns on only what the host already has.

## The kinds of component, reviewed

The owner asked whether the kinds of component are coherent, what is missing, and whether they
should be refactored.

| Kind | Contract | Runs | Version | Loaded | Its settings |
|---|---|---|---|---|---|
| Document formats | `DocumentType` (kernel) and `FormatEditor` (editor-kit), two lists matched by id | host and page | none (`version` is its schema's) | built in | on or off |
| Features | `HostFeature` and `ClientFeature` (feature-kit) | host and page | `FEATURE_API_VERSION` | built in | its own panels |
| Run components: engines, environments, tools, syncs, renderers, reference sources, devices | `RunComponent`, seven arrays in one file (run-kit) | host | `RUN_API_VERSION` | `--component` | the operator's `options`, or sections the core draws |

**What is coherent.** Each contract, taken alone. A feature is not overloaded: layouts, views,
pages, panels and commands are contribution points of one kind, as an editor's extension has them.
Engines, environments, tools and renderers belong to the core, which really runs code and renders.
Extension points (0146), `uses` and the checks 0189 made are the right foundations.

**What is not, worst first:**

1. **References and devices pass through the core.** A reference source and a device are run
   components; the Library and Devices views are features; between them the host's core holds
   about 2,900 lines of what those two features do (notes kept in step with documents, ink placed on
   the words, comments drawn into PDFs), and the client about 550 lines of their settings. A feature
   cannot reach a run component, only the core can, so each new kind changed the core and both
   contracts (0177, 0181), and a third party's sync, library or device cannot have settings of its own.
2. **Three ways of being a component.** Each kind is packaged, checked and versioned differently
   (a hand-written check for run components, a schema for features, nothing for formats).
3. **A format is two lists kept in step.** The host's types and the page's editors are passed apart
   ("clients must load the same ones", says the host); features carry formats too (`types`).
4. **Closed lists.** Render formats are a union (`'html' | 'docx' | 'pdf' | 'epub'`), so nobody can
   add an export format; Settings' eight kinds, and which of them have settings of their own, are
   written into the client; importing is split between a renderer's `convertsFrom` and the import
   feature.
5. **Extension points join features only.** Formats and run components can neither offer one nor
   contribute to one.

**What is missing: kinds with no code.** The safest component has no code, and needs no sandbox.
The page already has its colours and fonts as tokens (26 colours, each light and dark, and 3 fonts): a **theme** is values for them.
Document templates, citation styles, export templates, keymaps and snippets are data too. A **style**
that is arbitrary CSS is not safe: the page loads images from any address (`img-src http: https:`),
so a stylesheet can send text out by selectors and `url()`, and it can hide or disguise the app's own
warnings. A safe theme is checked values (colours, font names, sizes, font files it brings); CSS of
one's own would be full access.

**Sandboxed code, later.** The page allows no workers or frames (`worker-src 'none'`,
`frame-src 'none'`); a sandboxed kind would open one of them, for it alone.

## The proposal

### 0. One component model, in two tiers

A component is a package that lists what it **contributes**: formats, features' parts, engines,
environments, tools, syncs, renderers, reference sources, devices, themes, block renderers (§8), and later
templates, citation styles, keymaps. These are the contribution points of the core. Settings › Components shows a tab for
each kind that some component contributes, not a fixed list. `defineFeature` and `defineRunComponent` stay, as
shorthands that make such a contribution.

> Revised by [0201](0201-settings-the-hosts-the-workspaces-and-yours.md) (step 1b, built):
> Settings › Components is divided first by who decides, **Host**, **Workspace** and **You**, and the kinds a
> component contributes are subheadings within each, shown where some component brings one. A component's
> settings at each tier are in that tier's tab; what one tier lacks is said in another's as a note.

What a component may be trusted with follows from what it contains:

- **Declarative** (data only: a theme now; templates, citation styles, keymaps later). Checked
  against a schema, never run. Safe: the host's owner adds one for everyone, and a person may add one
  for themselves alone (a **You** setting, kept in their settings, never in a workspace).
- **Full access** (any code). As 0091 says: only the host's owner adds one, and Settings says plainly
  what that means.
- **Sandboxed code**, a third tier, later.

### 1. A component is a package, and says what it is in a manifest

A component is an npm package (or a folder laid out as one) whose `package.json` has a `kuraa` field:

```json
{
  "name": "@acme/kuraa-wordcloud",
  "version": "1.2.0",
  "kuraa": {
    "id": "acme.wordcloud",
    "host": "./dist/host.js",
    "client": "./dist/client.js",
    "contracts": { "feature": "2.3" }
  }
}
```

- **`host`**: a module for the host (Node), whose default export is what `defineFeature`,
  `defineRunComponent` or a format's `DocumentType` makes today; **`client`**: a module for the page,
  a `ClientFeature` or a format's editor module. Either may be absent.
- **`contracts`**: each contract it was built against, as `major.minor` (§3). The kits stamp it into
  what `define…` makes as well, so the two are checked against each other.
- The host reads the manifest **without running anything**, so Settings › Components can list a
  component that failed to load, saying why. It could likewise list one that a workspace turns on but
  this host lacks, which it does not do today.

One manifest and one check for every kind replace what each kind does now (`components.ts`'s seven
checks, the feature schema in `features.ts`). A package may hold several kinds, as
`@kuraa/run-components` does.

### 2. Loading: the host imports the host half and serves the client half

- **Who adds one.** `--component <package or path>` takes every kind, not only run components. The
  desktop app gets a **Components folder** in its data folder (beside `preferences.json`): what is
  there is loaded at start. Settings › Components, for the host's owner only, offers **Add from a
  folder…**, which copies a built component there and says plainly what that means ("A component can
  read every document and act as you"). Nobody using the host from a browser, and no workspace, can
  add one. A server's components are its operator's, as its flags are.
- **The host half** is imported as run components are now, and checked before it is opened.
- **The client half** is served by the host at `/components/<id>/<version>/…` (immutable, so cached),
  and named in the features' status the page already asks for. The page imports it with `import()`
  before drawing what uses it; one that fails to import is shown as failed, as a failed `activate` is
  (0189).
- **What the page and its components must share.** ProseMirror only works with one copy of its
  modules (a plugin key or a node from a second copy does not match), Yjs warns on two copies and its
  types break, and two copies of Vue cannot share components. So the page provides one copy of
  `prosemirror-*`, `yjs`, `y-prosemirror`, `vue`, `@kuraa/feature-kit` and `@kuraa/feature-ui`, as
  separate ES modules of its build, named by an **import map** written into `index.html` at build
  time. A component built with these marked external imports them by name and gets the page's copies.
  Import maps are a web standard, and every engine the app runs in supports them: Chromium (and
  Windows' WebView2), Firefox, and WebKit since Safari 16.4, which the desktop app uses on macOS and
  Linux. The list of shared modules, with
  their major versions, becomes part of the client contract: changing one of them is a change of
  that contract's major version.

Module federation (a bundler's plugin) would do the same, but it would tie every component to one
bundler; putting modules on `window` would be our own invention. An import map is neither.

### 3. Contracts published, with versions that mean something

- **`feature-kit`, `run-kit`, `editor-kit` and `feature-ui` are built** to JavaScript with type
  declarations and published under `@kuraa` on npm. Their package versions follow their contract's
  version, not the app's. The kernel is not published whole: what the contracts need from it (the
  document types, `Json`, word counting) is re-exported from them, so the kernel's insides can still
  change freely.
- **Each contract's version is `major.minor`.** A host or page serves a component when the major
  versions are the same and the component's minor is no newer than its own; otherwise it refuses,
  saying which Kuraa it needs. Additions are minor versions, documented `@since 2.3`. A component
  built against 2.3 may rely on everything up to 2.3, so the members marked "absent in a core from
  before it" are no longer optional at the minor that added them. Extension points keep their whole-number versions
  ([0146](0146-components-own-extension-points.md)): they are one component's contract with others,
  not the core's.
- **The contexts' rules are written into the contract.** The rules 0189 made are now behaviour a
  component may rely on, so the contract says so. An answer may be refused with `WorkspaceChanged`.
  What an `activate` subscribes to is undone with it. `open()` answers at once. Events' payloads are
  each component's own copy. Where several components could answer, the first listed does.

### 4. Ids with a publisher, and keys a person can change

- **An id from outside has a publisher**: `acme.wordcloud`, one dot, lower-case words on both sides.
  First-party ids keep having no dot, and the host refuses a dotless id from any package not
  published as `@kuraa/…`. Extension point ids stay the component's id and a name after a last dot
  (`files.rows`, `acme.wordcloud.cloud`), which is unambiguous because a component's id has at most
  one dot. Every place an id goes (`FEATURE_ID`, the API's paths, `.kuraa/features.json`, stores,
  companions) is checked for a dot before this lands.
- **Keys.** Among components, first-party ones come first, then those listed earlier. A clash is
  shown in both components' rows in Settings › Components. A person may give any command another key,
  or none (a **You** setting, as 0064 has them). Until that exists, a component's key that clashes
  goes to neither of them, instead of depending on the order.

### 5. What the core gives one component becomes a service components give

`CoreHost.references`, `CoreHost.devices` and run-kit's fixed list of kinds grew because each new
kind of thing had to go through the core. 0146's extension points already let a component offer a
place for others; they are extended to the host halves and to services:

- A component may **provide a service** (a typed object, named and versioned as an extension point
  is), and another says it **uses** it. The core hands it over, only while both are in use, as it does
  contributions.
- New kinds of thing are made this way, not by adding to run-kit or `CoreHost`. The existing ones
  move when they are next changed: reference sources would become the library's point, devices the
  Devices view's. Engines, environments, tools, syncs and renderers stay the core's: the core itself
  runs code, renders and syncs.
- **`uses` covers the host half too.** The context's history, `write`, `move`, `setHeader` and
  people are given only when declared. This is not a sandbox: it catches mistakes, and it lets
  Settings › Components say what each component does ("reads the history; writes beside documents")
  before the owner turns it on.

### 6. A kit for testing a component without this repository

`@kuraa/component-test`, published with the contracts, provides:

- a fake host for a host half (as `hostFeatures.test.ts` has one);
- a client context with a ProseMirror editor holding the standard formats;
- a `check` that runs the host's own checks on a built package: manifest, versions, ids, and that its
  shared modules are external.

A template package, built and tested with these, is what a third party starts from.

**The test that the design works**: the example feature built **outside** the repository, from its
published contracts alone, then added to a running host and used in the browser (an e2e test).

### 7. What Obsidian's plugins showed

Obsidian's plugins were compared with this design. A plugin there is a folder in the vault's
`.obsidian/plugins/`: a `manifest.json` (its id, name, version, the oldest Obsidian it runs in), one
`main.js` and perhaps a `styles.css`. It adds what it adds by calling the app from its `onload`, each
undone when it unloads, and keeps its settings in one `data.json` for each vault. The owner, of what
follows: *"I like all of your points about what should be adopted and everything you say Obsidian does
better. Custom rendering for fenced blocks is especially important and may need to be a new,
fundamental type of component."*

**Where this design differs, and keeps to it.**

- **A vault brings code; a workspace never does.** A vault is one person's, so plugins kept in it, and
  synced with it, risk that person alone. A workspace is a group's: code it brought would run on
  everyone's computers (0091).
- **Obsidian's app is its API; here the contract is.** Plugins there use the app's own objects
  (`app.vault`, `app.workspace`), and often its undocumented insides, patched at run time: much can be
  built, and much breaks when the app changes. Here a component has the contracts alone, versioned and
  checked. What one lacks is a new extension point or service (§5), made cheaply, not a way round the
  contract.
- **Calls when loaded, against contributions listed.** What an Obsidian plugin adds is known only once
  it has run. A component here lists what it contributes, so the core can check it and Settings can say
  what it does.
- **The app's version, against the contract's.** A plugin names the oldest Obsidian it runs in
  (`minAppVersion`); a component names the contracts it was built against (§3).
- **A theme is CSS there, checked values here** (step 4): a theme's CSS could send text out of a page
  several people use, or hide its warnings.
- **Ids from one registry, against ids with a publisher** (§4). Plugins reach each other informally
  (`app.plugins.plugins[id].api`); components through extension points and services.

**Adopted**, each with the step it is built in:

- **A safe start, and a failed component listed rather than fatal** (with the Components folder, step
  8). A component that fails to load does not stop the desktop app: it starts, and Settings ›
  Components lists the component, saying why. And the app can be started **without components from
  elsewhere** (Obsidian's Restricted mode), offered after a start that failed, so a component that
  breaks the app cannot keep its owner out of it. A host started from the command line has a flag for
  the same; a component named there that fails still stops it, as now, since its operator named it.
- **Adding without restarting** (step 8). **Add from a folder…** loads the component at once, for every
  workspace, as Obsidian installs a plugin. Removing one, or replacing it with another version, takes
  effect when the app next starts, unless that proves simple sooner: Node cannot unload a module it has
  imported (a new version's client half, at a new address, could be replaced).
- **A manifest that says what a component is** (before step 8 lists components that failed). The
  manifest gets a `label`, and the host reads the package's own `description`, `author`, `homepage` and
  `funding`, so Settings, the Components folder and a library, were there one, can show a component
  without running it. Today a feature's label is in its code (`HostFeature.label`), so one that failed
  is shown by its id.
- **The newest version that fits** (with publishing, step 11). A component names the package of each
  contract it uses as a **peer dependency** (`"@kuraa/feature-kit": "^2.3.0"`), and `check` (§6)
  refuses one whose peer dependencies and `contracts` disagree. npm's own resolution can then choose,
  for an older Kuraa, the newest version of a component it can serve, which Obsidian does by hand with
  each plugin's `versions.json`: what the app needs when it looks for updates later (*Answered by the
  owner*).
- **A quick loop for a component's author** (with the template, step 11). A development flag has the
  host load a component's host half again when its build changes, and the page its client half,
  without restarting; the template's `dev` script starts a host so. Obsidian's authors have a plugin
  for this (Hot Reload).
- **The simple case as small as Obsidian's** (with the template, step 11). A plugin there is a manifest
  and one file. A component with a client half alone (a panel, a command) is the template's first
  example: a `package.json` with its manifest, and one module. The host half, a format's two halves and
  the shared modules are there for whoever needs them.
- **Guidelines, checked where they can be** (with the template, step 11): what a component's author
  should do (its id, keys only where free, what it declares it `uses`, saying when it goes on the
  network), with lint rules in the template for what can be checked; and, were there a library, each
  version scanned, as Obsidian announced for its plugins in 2026.
- **More for a theme to set** (step 13). Obsidian's themes have hundreds of the page's variables to
  set; Kuraa's have 26 colours and 3 fonts. A theme stays checked values, never CSS, but the page gets
  more tokens: text and heading sizes, spacing, corner radii, line height, the text's width, each used
  by the page's own stylesheet and kept by the check within a range where nothing is hidden or
  unreadable.
- **A shared index of the workspace** (step 14). Obsidian keeps each note's headings, links, tags and
  properties in one cache (`metadataCache`) that every plugin reads, and much of what its plugins do
  (queries over notes, maps of links) is built on it. The contracts give a component none: `files()`
  gives titles, and renders get links resolved (`RenderLinks`). The index is a service (§5): each
  document's title, headings, links out and in, and header fields, kept up to date as documents change,
  so that no component parses every document for itself. Blocks that read the workspace (§8) build on
  it.
- **Blocks drawn by components**, a kind of their own: §8, step 12.

### 8. Blocks drawn by components: block renderers, a kind of their own

A fenced block whose language a component claims (` ```mermaid `, ` ```vega-lite `, ` ```abc `) is
shown as what it describes: a diagram, a chart, a tune. Obsidian's plugins do this with one call
(`registerMarkdownCodeBlockProcessor`), and some of its most used plugins are made so. Named apart from
the run contract's renderers, which make a whole document into a file: in code a **block renderer**
(`BlockRenderer`), in Settings › Components **Blocks**.

**Why a kind of its own, not a part of a feature.**

- **It must be seen in three places**: the editor, Preview and every export. A feature reaches the
  editor alone (its ProseMirror plugins). Preview is a frame that runs nothing (0041), and exports are
  made by pandoc or R, which only the core reaches. Links reached renders only by the core doing Links'
  work for it (`RenderLinks`, `linksLuaFilter`), the trouble this decision lists first. So the core has
  a contribution point for blocks, as it has for formats.
- **A workspace needs it as it needs a format.** A workspace whose documents have ` ```mermaid ` blocks
  is not shown as written without it. It is turned on for a workspace as a feature is, and one the
  host lacks is listed as missing (0201).
- **It can be trusted further than a feature.** It is given a block's text and answers with what to
  show; it needs nothing else of the workspace or the person (but see *Blocks that read the
  workspace*, below).

**What it is.** A component contributes block renderers, each with:

- the languages it claims, by the block's first class (` ```mermaid ` or ` ```{.mermaid} `). A block
  with a chunk's header (` ```{r} `) is a chunk, an engine's (0011), never a renderer's. Any format
  whose code blocks have a language (format-pandoc's `languageAttr`) has its blocks drawn;
- `render(text, { scheme, tokens, width })`, answering with **static output** (SVG, or HTML with no
  script), or with a message saying what is wrong with the block, shown where the drawing would be, as
  a chunk's error is.

**What it draws is data, and checked.** Whoever wrote the renderer, its output is checked as a theme
is, before it is shown or kept: no script, no handlers, nothing fetched from outside it (links within
it only), no style that reaches beyond it. So it is safe in the editor, in Preview's frame, and in an
HTML export sent to others. Being data, it is the same in all three places, and can be kept: by
renderer, its version, the block's text and the scheme.

**Where it is seen.**

- **In the editor**, the drawing in place of the block, its text editable where the block is selected
  or asked for, drawn again as it is typed (after a pause), in the person's scheme with their theme's
  tokens.
- **In Preview and exports**, the host puts each claimed block's drawing into what it gives pandoc or R
  (an image in the render's folder; the block's text left out unless the block asks to keep it), in the
  light scheme.
- **Without it** (a host lacking the component, a workspace with it off, a renderer that failed), a
  block is shown and exported as its text, as now: nothing written is lost or hidden.
- **Nothing is stored in the document**: the drawing is made from it, so nothing of it is merged.

**Where it runs: the page draws, the host keeps** (the owner's choice, step 12). A renderer that needs
nothing of a page (Graphviz as WebAssembly, Vega making SVG) could run anywhere: in the page for the
editor, on the host for exports. Mermaid, perhaps the most wanted, lays out its text by measuring it in a
page, so it needs one. Of the two answers, the first was chosen:

- a renderer is a page's module alone. The page sends what it draws to the host, which keeps it, and a
  render uses what is kept; a block no page has drawn since it changed is exported as its text, saying
  so. Simpler, and no browser on a server;
- or the host can draw without a person's page, in one of its own (the desktop app has a WebView; a
  server would need a browser). Exports then never wait for someone to have looked.

Mermaid is the test, and draws so. A host drawing for itself stays possible later, for renderers that
need no page.

**Trust.** A renderer that needs nothing of a page could be the first **sandboxed** kind (§0): given
text, answering text, in a worker with no network (the page allows no workers now, `worker-src 'none'`;
it would allow one for this alone), and on the host likewise. One that needs a page (Mermaid) is full
access, as any component's client half is; what it draws is checked all the same.

**Blocks that read the workspace, later.** A query (Obsidian's Dataview: a table of the notes with a
field) draws from other documents, not from its text alone. It builds on the shared index (§7, step
14), is drawn again as what it read changes, and a render records what it read. The first renderers
draw from the block's text alone.

**Quarto writes some of these as chunks** (` ```{mermaid} `, drawn when it renders). A renderer claims
those too, where no engine here runs the language, so that a Quarto document shows here as it renders
there (0088). Settled with the first renderer (step 12).

## Steps

Each step is useful alone; later steps assume the earlier ones.

1. **Versions as `major.minor`**, for every contract, and the members marked "absent in a core from
   before it" made required at the minor that added them. Internal; nothing loads differently.
2. **Ids with a publisher**, accepted and checked everywhere an id goes; first-party ids reserved.
3. **One component model**: the manifest, one check for every kind, every kind's host part loaded at
   run time with `--component`; Settings' tabs from what components contribute.
4. **Themes**, the first declarative kind: values for the page's tokens, light and dark, checked;
   added by the owner for everyone or by a person for themselves.
5. **Contracts built and publishable** (not yet published), the kernel's needed parts re-exported,
   the example feature built apart from the app from those builds alone.
6. **Halves loaded at run time with what they share**: the page's shared modules and import map (its
   hash allowed by the page's `script-src`), served client halves, the e2e test above; and the host's
   own copies of the contracts and ProseMirror given to a component's host half, as the page gives its.
7. **A format as one package** with both halves, in a kit, versioned (its editor module is a client
   half: it waits for step 6).
8. **The desktop app's Components folder** and **Add from a folder…**.
9. **Closed lists opened**: renderers declare the formats they make (label, extension).
10. **References and devices moved into their features**: sources and devices reached as services
    (§5); the core keeps what is the person's (credentials, pairings, and that only the host's own
    person uses them), offered through the context.
11. **Published**, with the test kit, the template and a reference made from the contracts' comments.
12. **Block renderers** (§8): the core's contribution point, drawn in the editor, Preview and exports,
    what they draw checked; a first renderer, Mermaid's, which settles where renderers run.
13. **More for a theme to set** (§7): sizes, spacing, corner radii, line height and the text's width
    as the page's tokens, checked.
14. **A shared index of the workspace** (§7), a service: each document's title, headings, links and
    header fields, kept up to date.
15. Later, each when its occasion comes: sandboxed code, `uses` on the host half, people's own keys,
    templates, citation styles and keymaps as declarative kinds, blocks that read the workspace.

Steps 8 and 11 also take what §7 adopted for them: the safe start, adding without restarting and the
manifest's `label` (8); peer dependencies, the author's quick loop, the small first example and the
guidelines (11).

## Built

**Step 1: versions as `major.minor`.**

- **Each contract has a minor version** beside its major one: `FEATURE_API_MINOR` and `RUN_API_MINOR`, both 0
  for now. `defineFeature`, `defineClientFeature` and `defineRunComponent` stamp the kit's minor version into
  what they make (`apiMinor`); one made without it counts as `.0`.
- **The host and the page serve a component when the major versions are the same and its minor is no newer
  than theirs.** A newer minor is refused, saying it "was written for version 2.3 of the feature API; this
  host speaks version 2.0: it needs a newer Kuraa". The page passes over such a client half, says so once in
  the console, and Settings › Components says so in its row (0189), now with versions like `2.3` and "until
  one of the two is updated".
- **What the core gives is no longer optional because an older core might lack it.** There were 31 such
  members (the contexts' `openSettings`, `people`, `files`, `showFolder`, `showPage`, `filesChanged`,
  `contributions`, `folderText`, `order`, `place`, `newFile`, `deleteFile`, the editors; `CoreHost.references`
  and `devices`; the Devices service's later methods; the host context's `setHeader`, `contributions` and
  `folderText`). They are now required, and the components that tested for them before using them (about 50
  places) use them directly. From now on, a member the core gives is added at a minor version, marked
  `@since`, and required.
- **What a component gives stays optional where it was added later**: a reference source's browsing and
  notes ("absent in a source written before it"), since the core must still serve components written for an
  older minor of the same major. `EditorReferences.onInsert` stays optional too, as a component gives its
  own for its note editor.
- Formats get their version in step 5, when a format becomes one package with a kit of its own.
- The `features.json` status a host sends a page (`FeatureStatus`) is the protocol between them, not a
  contract, and keeps its optional fields: a page may join a host of another release.

**Step 2: ids with a publisher.**

- **A feature's id may be its publisher's word, a dot, and its own** (`FEATURE_ID`: `acme.wordcloud`), and
  `publisherOf` says whose it is (null for Kuraa's own, which have no dot). So may the id of a tool, a sync, a
  renderer, a reference source or a device (run-kit's `RUN_ID`: `acme.mendeley`). One dot at most: an id is
  one publisher's, not a path.
- **An extension point's id is its component's id, a dot, and a name**, so its component is everything before
  the **last** dot (`pointOwner`: `acme.wordcloud` of `acme.wordcloud.shapes`; `files` of `files.rows`, as
  before). A component offers points only under its own id: not under its publisher's, nor another
  component's of the same publisher.
- **Everywhere an id goes takes it**: the host's checks and its messages, the API's paths
  (`/api/features/acme.wordcloud/…`, `/api/syncs/acme.backup`), `.kuraa/features.json` (read and merged),
  each person's map of a feature in a room (`feature:acme.wordcloud:<person>`), and what is kept on this device
  under a feature's id. Nothing splits an id at a dot but `pointOwner`, and no selector is built from one.
- **Kuraa's own ids are kept from others by the manifest** (step 3): an id with no dot is refused from any
  package not published as `@kuraa/…`.

**Step 3: one way of being a component, loaded at run time** (`component-packages.ts`).

- **`--component` takes a package of any kind**: a package, or a folder laid out as one, whose `package.json`
  has a `kuraa` manifest (`id`, `host`, `client`, `contracts`). The manifest is read and checked before
  anything of the package runs: its id; its modules, paths inside its package; and each contract it names,
  served by this host (the same major, a minor no newer).
- **Its `host` module's default export is a run component, a feature's host half, or a list of them.** Each
  goes where its kind goes: run components to the run components, features after the features the program
  starting the host gives (so the first listed is still Kuraa's own, where two could answer). A feature from a
  package is offered as any other: in Settings › Components, turned on by a workspace, its routes asked.
- **Every id a package from elsewhere brings is its publisher's**, the manifest's: its features', and its
  engines', environments', tools', syncs', renderers', reference sources' and devices'. One that takes another's,
  or Kuraa's own (a word), is refused, saying which.
- **Loaded once, for every workspace.** The hub loads the named components before any workspace's host starts,
  so its list of the owner's features has them; a host started alone does the same.
- **A component that cannot be loaded stops the host from starting**, saying which and why, as a run component
  that cannot be loaded did: they are named on the command line, by the owner. Listing one that failed in
  Settings instead belongs with the desktop app's Components folder (step 8), whose components nobody names
  as the app starts.
- **A module named without a manifest is a run component, as before**, its ids as it gives them.
- **Settings' tabs are still the core's kinds**, shown where any component brings one of that kind, as
  before. A tab for a kind the core does not know waits for a kind a component offers (§5).
- **A package's `client` half is not loaded yet** (step 7). A feature with only a host half works now: its
  routes and events, and its place in Settings.

**Step 4: themes, the first kind with no code** (`@kuraa/feature-kit/theme`, the client's `theme.ts`).

- **A theme is a JSON object**: a `label`, perhaps a `description`, `light` and `dark` colours and `fonts`, each
  optional. Its colours are the page's own tokens (`bg`, `text`, `accent`, `warn`, the syntax colours…), written
  `#rgb` or `#rrggbb`; its fonts the page's three (`font`, `serif`, `mono`), as lists of names. The app's own are
  kept for whatever it does not give.
- **It is checked before it is shown or kept, wherever it comes from** (`themeProblem`). Nothing in it can run,
  fetch or point anywhere: no `url()`, no CSS of its own, no key the page does not have. And it must be legible,
  in each scheme it gives: text and muted text at least 4.5:1 on every background they sit on, warnings 4.5:1, the
  accent 3:1, as the app's own are (0044). So a theme can neither send a document's text out nor hide the app's
  warnings, and any theme is safe to add. A test keeps the contract's list of the app's own colours the same as
  the page's stylesheet.
- **The host's owner adds one for everyone using the host**: a package whose manifest names only a `theme` (a
  JSON file in it), with `--component`. The host reads it as data, checks it, and offers it (`GET /api/themes`).
  A theme that fails the check stops the host from starting, saying why, as any component named does.
- **A person adds one for themselves**, in Settings › You › Theme, from a file: checked in the page, refused
  saying why, else kept in this browser for them alone (0173), never in a workspace and never sent anywhere.
- **Each person chooses their own**, in Settings › You: Kuraa's own, one of the host's, or one of theirs. The
  choice is kept in this browser with the theme as it was, so the page opens in it at once; a host's theme is
  brought up to date once the host has said what it offers, and the app's own shown where it no longer offers it.
  Shown by setting the page's tokens on the document, for the scheme the system is in, again as it changes.
- **Not yet** (taken up by [0212](0212-theming.md): an editor in the app, sizes, font files, and styles as full access): fonts a theme brings as files (only fonts by name, as the computer has them); a theme's choice
  kept with a person's other settings rather than in each browser; a Themes tab in Settings › Components (the
  host's themes are listed where they are chosen).

**Step 5: the contracts built to be published** (`pnpm build:contracts`). The steps after 4 were put in a new order:
a format's editor module is a client half, so formats (now step 7) wait for the page to load client halves (step 6),
which waits for the contracts to be built.

- **`@kuraa/feature-kit` 2.0.0, `@kuraa/run-kit` 1.0.0 and `@kuraa/editor-kit` 0.1.0 build to `dist/`**: their
  JavaScript with tsup, each entry its own module; their declarations with TypeScript and rollup-plugin-dts
  (`scripts/contract-types.mjs`), each entry one file. A kit's package version follows its contract's version
  (editor-kit's waits for formats). `pnpm pack` makes each as it would be published: `dist/` alone, its exports
  pointing there (`publishConfig`), depending on nothing that is not published. They stay `private` until
  published (step 11).
- **What they took from packages that are not published is built into them.** The kernel's types a component
  names (`DocumentType`, `ParsedDocument`, `SourceMap`, `FileIcon`, a merge's sides and result…) are re-exported
  by `@kuraa/feature-kit`, and their declarations taken in. The general text format's `createTextType` (a
  document type for a feature's own files) is given by `@kuraa/feature-kit/host`, so a feature needs no format of
  its own: the example feature now takes it from there. A chunk's output (`ChunkOutput`) is the run contract's,
  defined in `@kuraa/run-kit`, which the session takes it from; the run contract no longer depends on the session.
- **ProseMirror is a peer**: the page's and the host's, one copy, never built into a kit; `editor-kit` is a
  dependency of `feature-kit`, published too.
- **The proof** (`outside-component.test.ts`): the example feature's sources copied out of the repository, with
  the one file its author adds (its host module's default export); typechecked against the contracts as
  `pnpm pack` makes them and ProseMirror, nothing else, the contracts' own declarations checked as well; built with
  esbuild, the contracts and ProseMirror left out; named to a host as a package with a manifest, turned on, its
  route asked. Its first run found the kernel's declarations still imported by relative paths that are not in
  the package, which tsup's own declaration build left in: hence the two stages.
- **Not yet**: the host gives a component's host half nothing of its own; the test installs the contracts beside
  the component, as its author would until then. The host's own copies, as the page's import map gives the
  page's, are step 6, with it. `@kuraa/feature-ui` is not built yet: it is Vue, and the page's to share (step 6).

**Step 6, the page: client halves loaded, with what the page shares** (`apps/web/shared-modules.ts`).

- **The page shares one copy of each module whose copies must be the same**, as the owner chose (*"share both"*):
  ProseMirror's model, state, view, transform, commands, keymap, history and input rules (its nodes and plugin
  keys are compared by identity: a history or a keymap a component made with a copy of its own would not be the
  editor's); Yjs and y-prosemirror (Yjs breaks with two); Vue; the contracts (`@kuraa/feature-kit`, its `client`,
  `storage` and `theme`; `@kuraa/editor-kit`); and the look, `@kuraa/feature-ui` (its icons and PDF view).
- **How**: the app's build leaves each out, importing it by name, and a second build makes each its own module in
  `shared/` (minified, each leaving the others out so that each is in one module only; where a shared package's
  own file is itself shared, as `@kuraa/feature-kit/client` takes `./storage.js`, the shared one). Each page
  (the app's and the sign-in page) has an **import map** first in its head, saying where each is, and the map's
  hash in its policy's `script-src`: an inline map is a script, and only the app's own run. A shared module's
  files (pdf.js's worker) are beside it in `shared/`, addressed from it, so they run under the policy as before.
  The page is as large as before (4.8 MB with `shared/`, 4.7 MB before), and every browser test passes on it.
- **A package's `client` module is served by the host**, at `/components/<id>/<version>/<file>`: only the files
  of the folder the module is in, only files (no folder, no dotfile, nothing reached by a link out of it), only
  of the kinds a page loads, kept by the browser for good (a new version is another address). A hub serves them
  for every workspace; a host on its own does too. `GET /api/component-clients` lists each component's module.
- **The page loads each once**, as it opens, from its own origin only (the only scripts its policy lets run):
  the module's default export a client half or a list of them, taken where its version is served, as any (0189).
  The app's own client halves, built into the page, come first where both have an id. One that fails to load is
  said in the console, and the rest go on.
- **Not in `pnpm dev`**: the dev server serves modules as it finds them, with no import map, so components'
  client halves load only in a built page (the desktop app, a server's, the browser tests').
- **The proof** (`component-client.spec.ts`): a feature from a package whose client half is plain JavaScript
  importing `@kuraa/feature-kit/client` and `prosemirror-state` by name, as a third party's build leaves it,
  loaded by the page: its ProseMirror plugin is in the editor (so it is the page's ProseMirror), its line at the
  foot of the document's ⋯ menu; and its files served only as above.
- **The host's side: its own copies given to components' host halves.** A component's host half imports the
  contracts and ProseMirror by name too (`@kuraa/feature-kit` and its `host`, `@kuraa/run-kit`, `@kuraa/editor-kit`,
  `prosemirror-model`, `prosemirror-state`, `prosemirror-transform`: `packages/host/src/shared-modules.json`), and
  is given the host's own, one copy of each: a document type a component makes is the host's kind of ProseMirror,
  as the editor's plugins are the page's. Node's resolve hook (`shared-hook.mjs`) gives each by its name.
  - **Run from source** (`pnpm dev`, a host in a process of its own): the host registers the hook before it loads
    the first component (`host-shared.ts`), with the copies it uses itself, found as it finds them, or, for one it
    has only through a contract (editor-kit, prosemirror-state), found from that contract.
  - **Shipped** (the desktop app, a server): their builds leave the shared modules out of the bundle and carry each
    beside it as its own file (`shared/`, each leaving the others out: `scripts/host-shared.mjs`), and their entry
    (`kuraa-desktop.mjs`, `kuraa-host.mjs`, as before, the bundle now beside it as `…-main.mjs`) registers the hook
    with them before it loads the bundle, so the bundle and every component import the same files. The desktop
    app's code alone (0145) is every file of that folder but its native addons, so carries them too.
- **The proof, the host's side** (`outside-component.test.ts`): the example feature built outside the repository,
  with nothing installed beside it, loaded by a host from source in a process of its own (turned on, its route
  asked), and by a host bundled as they are shipped and run by plain Node, where a node its document type makes is
  the bundle's own ProseMirror's (`instanceof`). Building the latter found three things the shipped builds would
  have met: a module the host has only through a contract (found from there now); a re-export of a shared module
  within a shared module, which esbuild keeps only at a module's top (said there now); and a shared module with
  CommonJS in it (run-kit's `which`), which needs `require` defined, as the bundles have it.

**Step 7: a format as one package** (`@kuraa/editor-kit`, now the format contract).

- **`@kuraa/editor-kit` is the format contract**, version 1.0 (`FORMAT_API_VERSION`, `FORMAT_API_MINOR`), the
  package 1.0.0. A format is `defineFormat({ type, editor })` for a document type, or `{ type, view }` for a shown
  type (0198): the version stamped, as `defineFeature` stamps the feature contract's. The kit gives what a format
  is made of: the kernel's types (`DocumentType`, `ShownType`, `FormatType`, `ParsedDocument`, a header's fields,
  a title, a merge's sides and result…) and the text format's `createTextType`, built into it, so a format needs
  this kit alone. A manifest names it as `"contracts": { "format": "1.0" }`.
- **One type, both halves.** A format's package gives the host its formats from its `host` module and the page its
  own from its `client` module, the same type in both (its source shared between them), with the editor or view
  module only in the page's. Its id is its publisher's (`acme.asciidoc`), as any component's.
- **The host** takes each format its version serves and that has what its kind needs (a label and `match()`; a
  document type's version, schema, `parse()` and `serialize()`), refusing the rest, saying which; their types come
  after the host's own (`standardTypes`), so a file one of the host's claims stays the host's.
- **The page** takes each format of a client module its version serves: its type joins the page's types, its
  editor module its editors, its view module its views, after the app's own, which come first where both have an
  id. The page's registry, its shown types and its editors follow them as they come.
- **The proof**: a format package (`acme-lines`, plain JavaScript, its type made once with `createTextType` and
  given by both its halves), whose `.lines` file the host gives its type, and the page opens and edits as any
  document, the change written to the file (`component-format.spec.ts`).
- **Keys**: the keys a format's editor module lists are kept from features, as the app's own formats' are
  (`takenKeys` counts every editor the page has).
- **Not yet**: how a format from a package is turned on and off follows the host's own formats, which 0201 decides.
  Markdown-like formats built on `createPandocType` (0003) wait for the pandoc format to be published.

**Step 8: the Components folder, and Add from a folder…** (with what §7 adopted for it).

- **What a component says it is, read without running it.** The manifest has a `label` (its name for people, up to
  60 characters; without one, its package's name), and the host reads its package's `description`, `author`,
  `homepage` and `funding` (web addresses only). Each component from a package is listed so (`ComponentInfo`),
  loaded or not.
- **The Components folder**: `components/` in the desktop app's data folder, and beside a host's settings when it is
  started from the command line. Each package in it is loaded as the hub starts, for every workspace. **One that
  fails is listed, not fatal**: Settings says why, and the app starts without it; a component that fails brings
  nothing at all, never a part of itself. One named on the command line (`--component`) still stops the start where
  it fails, as its operator named it.
- **Started without components from elsewhere** (`--without-components`, Obsidian's restricted mode): neither the
  folder's nor those named, only what the program starting the host gives; Settings says so, and nothing can be
  added meanwhile.
- **Add from a folder…** (Settings › Components, its owner's alone): the folder's manifest checked, the component
  copied into the Components folder (not its `node_modules` or `.git`: a component brings what it needs built into
  it), loaded, and every workspace opened again with it, **without the app restarting**; the page then loads again
  to load its part in the page. One that is not a component, or cannot be loaded, is refused, saying why, and
  nothing is left of it; one added already is refused too (another version is added once the first is removed and
  the app has started again). The desktop app asks with its own folder dialog, a browser with the page's.
- **Remove**: its folder taken out of the Components folder now; it is in use until the app starts again (a module
  once loaded cannot be unloaded), and Settings says so.
- **Settings › Components, From elsewhere** (`ComponentsElsewhere.vue`), its owner's: each with its label, version,
  id, author, what it brings, its page and where to support it, whether it is in use or why not; where the folder is.
- **Not yet**: the desktop app offering, after a start that failed, to start without components from elsewhere
  (the shell's starting page; the flag is there, `--without-components`, as the shell would pass it). As a
  component in the folder no longer stops the start, only one that breaks the app as it is loaded (it never answers,
  or ends the process) would need it.
- **The proof**: a hub's tests (`components-folder.test.ts`: one that fails listed while another is in use in every
  workspace; adding, refused and done, and removing; none when started without), and the browser's
  (`components-folder.spec.ts`: one that failed listed with why; one added through the page's folder picker, in use
  once the page has loaded again, its theme offered).

**Step 9: the formats a document renders to, open to renderers.**

- **A format is an id** (`RenderFormat`: a string), no longer one of four. Kuraa's own are `STANDARD_FORMATS`
  (`html`, `docx`, `pdf`, `epub`), each with its name, its output's file extension and media type. **A renderer
  describes any other it makes** (`describes`, on a renderer and on an engine's document renderer: a label, an
  extension with its dot, a media type), its id its publisher's (`acme.slides`), checked with the component's other
  ids. One described wrongly, or not described at all, is left out. The run contract is 1.2, the feature contract
  2.2 (`RenderInfo.described`, `RenderFormatInfo`).
- **The host** lists a document's formats Kuraa's own first, each described (`RenderInfo.described`), takes any
  format's id in a request (a malformed one refused, 400), and says where nothing here renders the document to it
  (422, *"This document cannot be rendered to acme.slides."*). An output is named with its format's extension
  (`talk.slides.html`) and sent with its media type; any whose type is HTML, Kuraa's or a renderer's, is sent so that,
  opened alone, it runs nothing (as Kuraa's HTML was).
- **Preview** names each format as the host describes it, and saves its output with its extension. A page given
  the render info of a host of an earlier release names Kuraa's own as before.
- **Not yet**: Compile offers its own four formats, as before; a book in a renderer's format waits for Compile to
  offer what the host describes.
- **The proof** (`render-formats.test.ts`): formats described, wrongly described and undescribed; a renderer's
  own format listed, rendered to, and its output named and sent as described, HTML's protection with it; a format
  nothing renders the document to refused, saying so, and one that is no format's id.

**Step 11: ready to publish, with the test kit, the template and the reference** (with what §7 adopted for it).
**Nothing is published yet**: the packages are built as they would be, and go to npm when the owner says so
(*"Build ready, publish later"*).

- **What is published**: the contracts (`@kuraa/feature-kit`, `@kuraa/run-kit`, `@kuraa/editor-kit`), and now
  `@kuraa/feature-ui` (the page's shared components: built as a library, Vue and pdf.js its peers, its stylesheet
  beside it) and `@kuraa/component-test`. `pnpm build:contracts` builds each with declarations that need nothing
  unpublished; each package's `publishConfig` points its exports at what is built.
- **The test kit, `@kuraa/component-test`, carries a real host** (the owner: *"A real host too"*), built into it as
  the server's release builds one, leaving out what the host shares with components (they are its peers, the
  author's own copies) and Hyperswarm's native addons (its dependencies, installed for the author's platform):
  - `checkComponent(dir)`: the built package's manifest, a `label`, its files, its `contracts` against its
    `peerDependencies` (one that names a contract version its peer dependency does not allow is refused, so that
    npm chooses, for an older Kuraa, the newest version of a component it serves: §7), and that a host loads it
    as one loads it from the Components folder. `kuraa-component check [folder]` says the same from a terminal.
  - `startTestHost({ components, files })`: a real host on a workspace of its own (a git repository, made and
    removed), with the component and nothing else of Kuraa's but its formats; its API asked as the page asks it,
    the feature turned on, files written into the workspace.
- **The template**, `templates/component/` in this repository (the owner's choice): a feature with a host half (a
  route) and a page half (a command, a line in a document's ⋯ menu), each one module, built by esbuild leaving out
  what Kuraa shares, tested with the kit. Its README is the author's guide: making it one's own (a publisher's id,
  the published versions), building, testing, adding it to Kuraa, and **the guidelines** (§7): the contracts alone,
  `uses` said, keys only where free, the network said, one's own files, answering at once, quiet when off,
  versions honest.
- **The author's quick loop** (§7): `--component-dev <folder>` has the host load a component again as its build
  changes, every workspace opened again with it, its page half served at an address of its own (its version and a
  count), so the page takes the new one when it loads again. The template's `dev` script rebuilds as its sources
  change.
- **The reference**: `pnpm docs:contracts` makes the contracts' reference from their comments (TypeDoc, into
  `dist/reference`), the template's README its first page.
- **Not yet**: publishing (npm, the owner's say); a client context for testing a page half without a browser (§6:
  a page half is tried in the app, with `--component-dev`); lint rules for the guidelines that can be checked; a
  page half taken again without the page loading again.
- **The proof**: the template built, checked and used on the kit's host (`templates/component/test`); a component
  loaded again as its build changes (`components-folder.test.ts`); and **the template made outside the
  repository** (`packages/component-test/test/outside.test.ts`): the contracts and the kit as `pnpm pack` makes
  them, the template's sources copied out, built, checked and tested on the kit's own host by plain Node, with no
  TypeScript and nothing of the repository's.

**Step 10: references and devices moved into their features** (being built, in parts; each part merged as it is
done, nothing changing for people; all five built).

- **Zotero and reMarkable stay host components** (the owner's choice, of two: *"Host components, as
  services"*). A reference source and a device are still the run contract's, added by the host's operator; their
  contract does not change. The core offers them to features as **services**, with the person's own key or
  pairing, and only where the host is its own person's (`managePerson`, as now). Retiring them for contributions to
  the features' points (§5's first reading) would put a person's key under a workspace's on and off.
- **What the feature contract gains** (part 1):
  - **services**: a feature declares what it `uses`, on the host as in the page, and has each by its name
    (`ctx.service(name)`), only while declared: the core's (`references`, `devices`: the person's libraries and
    devices, typed by the run contract, which defines them) and those features provide (`services`), handed over
    only while both are in use, as contributions are (0146). In the page, the Library provides what the editor's @
    and the other features cite through, which the core implements now;
  - **changing any file the person may** (`ctx.edit`: through its room where it is open, committed and credited),
    where `write` changes only a feature's own: declared (`uses: ['workspace.edit']`), as §5 says of the host half;
  - **answers of bytes** from a feature's routes (a library's attachment, a document from a device), streamed.
- **Part 1, built: the feature contract 2.11, host side.** `HostFeature.uses` (names: `SERVICE_NAME`) and
  `HostFeature.services` (each named under the feature's id, checked so); `ctx.service(name)`, throwing for a name
  not said, the core's first (the host's `coreServices`, none yet: `references` and `devices` come with their parts),
  else a feature's on, else null; `ctx.edit(path, change, { message, by })` with `uses: ['workspace.edit']`
  (`Host.editFile`: the person's right to change it checked, through `changeText` where the file is there, made in
  the space of who reads its folder where it is not, committed and credited; never `.git`); `FeatureResponse.file`,
  bytes or a stream, sent with its type where it is one (else as bytes), `nosniff`, and the policy a rendered page
  has (`sandbox`), whatever it says. Tests: `feature-services.test.ts`. The page's side (a feature providing what
  others use there) comes with part 2, which first needs it.
- **Part 2, built: citing, the bibliography, browsing and reading notes are the Library's.** The run contract 1.4:
  `REFERENCES_SERVICE` (`references`), `ReferencesService` (the person's sources, their libraries switched on opened,
  each brought up to date, what went wrong, why none can be searched) and `OpenedLibrary`; the core gives it
  (`references-service.ts`) only where the host manages its person, as their key. The Library `uses` it and
  `workspace.edit`, and has the routes the core had (`@kuraa/library`'s `references.ts`: `search`, `cite`,
  `collections`, `items`, `item`, `file`, `cited`, `cited/update`, `notes`, `note`), citing's helpers with them
  (`cite.ts`); the bibliography changed through `ctx.edit`, an item's file answered as a file (`download` for a
  type the page does not show: the feature contract 2.12). The core keeps what is the person's: their key,
  which libraries are on, bringing them up to date now (`/api/references`, `key`, `library`, `update`), and, until
  part 3, making a note from a document and copying one in. The page's `references` service and the editor's @ ask
  the Library's routes; a feature's host half may import run-kit,
  for the services it defines (the lint rule says so). With the Library off for a workspace (it is on by default),
  nothing is cited from libraries there: citing is the Library's now.
- **Part 3, built: documents kept in step with notes are the Library's.** What the core did for them (`reference-
  links.ts`, gone from it) is `@kuraa/library`'s `links.ts`: the links kept in step every minute and when a library
  says it changed, a note's change merged into its document and the document's sent back, taking a link over from
  another computer, unlinking, linking a note into the workspace or a document to a note, notes edited in place,
  making a note from a document and copying one in. What it needed of the core, each declared:
  - the feature contract 2.13: `FeatureSession.outsideLinks` (how a feature's linked documents stand, kept in step,
    unlinked), which the banner's routes (`/api/outside-links`, the core's) ask of every feature in use, beside the
    core's own kind (a device's notebooks, until part 4); `OutsideLinkView` the contract's; the core's
    `linked-documents` service (`LINKED_DOCUMENTS_SERVICE`: the documents whose header names a link, each header read
    again only when its file changes); `FileAt.commit` may be `HEAD` (a document as last committed);
  - the `references` service's `editsOn` (whether the person lets Kuraa change a library's notes), `watch` (told as
    a library changes, with their key, watched again as their keys change) and `kept` (a file beside the person's key,
    never in a workspace: where the core kept what keeps a link in step, `references/links/`, and what was typed and
    not yet sent, `references/drafts/`, so that both stay where they were);
  - who linked a document (0191) the kernel's (`linked.ts`), for the Library, the device's notebooks and the banner.
  The core keeps nothing of references but the person's: their key, which libraries are on, the service. A note's
  images are added as any new file is, each checked to be the picture it says it is; a copied note's citations and the
  note itself are now a commit each.
- **Part 4, built: what is done with devices is the Devices feature's, the PDF tools staying the core's** (the
  owner's choice, of three: *"Move it, PDF tools stay core"*). The plan had the feature take the comments drawn into
  PDFs too; but making the PDF a document is sent as (where it came from written into it, comments drawn in with the
  font the host carries) and reading a PDF's text (pdf.js, with its worker) are rendering, which the core does and
  bundles, and which the Word comments of 0216 share. So:
  - the run contract 1.4's `DEVICES_SERVICE` (`devices`) and `DevicesService`: the devices, the account each pairing
    reaches, a device's connection and its changes, the PDF to send (`sendable`), where a PDF came from (`origin`,
    `PdfOrigin`), the workspace as an origin names it, a PDF's text (`pdfText`, `PdfPage`) and where ink lies on it
    (`placeInk`), and files kept beside the pairings (`kept`: where linked notebooks were kept in step, so they stay);
    given only where the host manages its person;
  - the Devices feature (`@kuraa/devices`: `index.ts`, `marks.ts`, `notebooks.ts`) has the routes the core had
    (`send`, `marks`, `captures`, `take`, `link`, `overview`, `library`, `document`), places the marks made on what
    was sent on the words (approx-string-match, the kernel's `readable`), lists each device's overview and library,
    brings notebooks in, links them and keeps them in step (its session's `outsideLinks`); a device's changes heard
    as it is first seen;
  - the feature contract 2.13's `ctx.edit` takes a document's own files (`files`: a linked notebook's drawings made
    again, those gone taken away, with its text, one commit);
  - the core keeps the pairings (`/api/devices`, `pair`), the PDF tools (`devices.ts`, `device-comments.ts`,
    `pdf-text.ts`, `devices-service.ts`), and telling open documents a device changed; `readable` is the kernel's
    (the core's Word comments and the feature's marks); the banner's registry has no kind of its own left.
  - **Found on the way**: the core made its services after its features opened, so a feature asking for one as it
    opened (the Library keeping links in step, the Devices feature hearing a device) had none, and never started:
    the services are made first now, and a test says so; the host has its devices only after, so the feature listens
    to each as it is first seen.
- **Part 5, built: the note link written for any library, and a second one.** A document's link to a note is
  `kuraa-reference-note` (`@kuraa/library`'s `LINK_FIELD`), the note's address saying whose; `kuraa-zotero-note` (and,
  before 0207, `zotero-note`) is read as it, indefinitely, and taken away where a link is written (linking, taking
  over is not: nothing is renamed for its own sake, as 0207 has it). An older Kuraa does not know the new name: a
  document linked by a newer one shows it no banner, and it does not keep it in step, which only the linker's
  computer does anyway; nothing in the document is lost. The run contract's words for an account's name and an item's
  citation key are any library's. **A second reference source** (`@kuraa/references-file`): a CSL JSON file on this
  computer (what any reference manager exports), its path the "credential", one library, read only, no notes; with
  Zotero's, both are searched, cited from into one bibliography, each entry saying where it came from, and listed as
  cited (`references.test.ts`: two reference sources, side by side). It is built and tested, not among the sources
  the app offers (the owner: *"Don't offer csl json for now"*). The page's words for notes still say Zotero
  ("Link to a Zotero note…", "In Zotero"), as only Zotero's library has notes.
- **Then, each a part**: (2) citing, the bibliography, browsing and notes into the Library's host half, the keys
  and which libraries are on staying the core's (the person's); (3) notes kept in step with documents, and the
  registry of linked documents (`outside-links`) a service the Library and Devices use; (4) devices: sending,
  marks placed on the words, comments drawn into PDFs, notebooks and the device's library into the Devices
  feature, pairing staying the core's, and what annotations, Compile, Preview and Import ask of devices asked of
  the Devices feature's service; (5) the note link's header source-neutral (`reference-note:`, `zotero-note:`
  still read), the descriptions written for any library, and a second reference source (a CSL JSON file's), the
  proof that citing, the bibliography and linked notes work with both.

**Step 12: block renderers, and Mermaid's, the first** (§8).

- **The contract**: `@kuraa/editor-kit`'s block contract 1.0 (`BLOCK_API_VERSION`, `BLOCK_API_MINOR`; a manifest
  names it as `"contracts": { "block": "1.0" }`). `defineBlockRenderer({ id, label, version, languages, render })`
  in a component's client module, beside its features and formats: `render(text, { scheme, tokens, width, id })`
  answers `{ svg }` or `{ error }`. The theme's colours and fonts are given by their names in a theme; the drawing's
  root takes the id given, and its styles and ids begin with it. A block's language is its fence's first word or
  first class (`blockLanguage`); one written as a chunk (` ```{mermaid} `) is a renderer's only where no engine
  here runs the language. Answers are SVG alone for now: HTML waits until a renderer needs it.
- **What it draws is checked** (`@kuraa/editor-kit/drawing`, `checkDrawing`): read as XML (htmlparser2) and written
  out again from what was read, so what is shown is what was checked. One `<svg>` of drawing's elements (no
  script, no `foreignObject`: Typst and Word could not show its HTML either), no handlers, references only within it,
  images only as data; its stylesheet (postcss) only rules beginning with its root's id, none reaching a sibling,
  no at-rule but `@keyframes`, nothing fetched; its other ids renamed to begin with its root's, and what refers to
  them. A drawing that breaks one is refused, saying which. The page checks before it shows, the host again before
  it keeps. In the editor a drawing is clipped to its box (`contain: paint`).
- **In the editor** (`blockDrawings.ts`, the code block's node view): a block a renderer claims is its drawing,
  its code hidden until the block is clicked or moved into, and shown while it cannot be drawn, with what is wrong
  where the drawing would be. Drawn again after a pause in typing, and as the theme or the system's scheme changes;
  each drawing once for its text and theme while the page is open.
- **Kept for renders** (`drawings.ts`): once typing pauses, the page draws the block again in Kuraa's own light
  theme, the same for everyone, and sends it (`POST /api/drawings`); the host checks it and keeps it in
  `.git/kuraa/drawings`, by the block's language and text alone, the latest sent kept, the 2000 used most lately.
  Any page with the workspace's access may send one, as any may render: it is data, and its sender could have
  written the block, or an image, as well.
- **In renders**: the host finds the document's fenced blocks, and gives the renderer each one's drawing
  (`RenderRequest.drawings`, run contract 1.3), copied into the render's scratch. pandoc.wasm puts each in place of
  its block, an image whose data is in the page (so that its styles reach nothing else), in HTML, Word, PDF (Typst)
  and EPUB; a chunk-written block (` ```{mermaid} `), which pandoc reads as no block, is read as one first. R
  Markdown's pandoc does the same through a Lua filter (`drawingsLuaFilter`), except for a PDF made with LaTeX,
  which takes no SVG. A block of a language drawn here with no drawing since it last changed is its text, the render
  saying so (*"Open the document to draw it, then render it again."*).
- **Mermaid's renderer** (`@kuraa/blocks-mermaid`, Kuraa's own, in the page): Mermaid 12 loaded the first time a
  diagram is drawn, its labels SVG text (`htmlLabels: false`), its theme from the page's (`base`, the theme's
  colours and font), its ids from the id given; its version Mermaid's. A component's renderer joins it from a
  package's client module; one claiming a language another has is left out for it, said in the console.
- **Settings › Components › Host › Blocks** lists the renderers the page has, with the blocks each draws (the
  feature contract 2.10: `blocks` a component kind).
- **Not yet**: turning a renderer off for a workspace, and a workspace's blocks drawn by a renderer this host lacks
  listed as missing (0201, which divides Settings; now every renderer the page has draws); renderers drawing on the
  host or in a worker, sandboxed (§8, *Trust*); blocks in a quote found for renders; R Markdown's ` ```{mermaid} `
  chunks, which knitr runs before the filter sees them.
- **The proof**: the contract and the check (`blocks.test.ts`: languages read, refusals of each kind, ids renamed,
  escaping); the Lua filter with the computer's pandoc (`drawings-filter.test.ts`); a host keeping drawings and
  refusing what is not one, and renders in each format with them, a chunk's too, and the note for a block not drawn
  (`drawings.test.ts`); in the browser (`block-renderers.spec.ts`), a Mermaid diagram and a component's block drawn,
  one that cannot be drawn said, the code shown on a click and drawn again as it is typed, the drawings kept by the
  host, Preview showing them, Settings listing both.

**Step 13: more for a theme to set.** 0212 gave a theme a document's text size, line spacing and width, and held the
rest (*"wait on spacing settings"*) until every component's styles were written from tokens. The owner lifted the hold
(*"Do the sweep now"*), so:

- **The sweep** (`scripts/theme-scale.mjs`, postcss): every interface text size, corner radius and inner spacing
  (padding, gap) in the client's stylesheet and every component's `.vue` styles is a token of the page's own scale,
  `--fs-12`, `--r-6`, `--sp-8`, each its number times the theme's factor (`calc(12px * var(--ui-text))`); 15 text
  sizes, 10 radii and 26 spacings over 46 files. Left as written: a document's own styles (`.prose`), a radius of
  100px or more (a pill, a circle), margins (alignments a factor could undo), and a value with calc() or a variable.
  At the factors' own values (1) every size is what it was. `--check` says where a size is still a number, and a test
  runs it, so none comes back.
- **The theme contract 1.3**: four sizes, each a factor within bounds where nothing is hidden or unreadable:
  `doc-headings` (how much larger than its text a document's headings are, 0 to 1.6: 0 its text's size; each heading
  its browser size's excess over the text scaled, `calc(1em + 1em * var(--doc-headings))` for a first-level one),
  `ui-text` (the interface's text, 0.85 to 1.4), `radius` (its corners, 0 square to 2) and `density` (its inner
  spacing, 0.75 to 1.4). The theme editor shows each as it is moved, as a share of the app's own.
- **Not yet**: margins, and sizes written in a component's script or template rather than its styles.
- **The proof**: the theme tests (the factors checked and refused out of bounds; the sweep's check; the scale's tokens
  each their number times their factor), and in the browser, an element styled from the scale following the editor's
  sliders (`themes.spec.ts`).

**Step 14: a shared index of the workspace** (§7).

- **The core's `workspace-index` service** (feature contract 2.14: `WORKSPACE_INDEX_SERVICE`, `WorkspaceIndexService`,
  `IndexedDocument`; `workspace-index.ts`): each document of a type with a title this device holds, its title, the id
  it carries (`kuraa-document-id`), its header's fields, its headings (level and words) and its links, each once and
  each resolved to where it goes (a document by its id, a workspace path, or neither: the web); `linksTo(path)` the
  documents linking to one by its path or its id. A document is read again only where its file changed (its size and
  time) or, open in a room, its text there did; parsed by its own type, so any format whose document has headings and
  links is indexed. Kept in this process's memory, never in the workspace; one reading at a time, shared by whoever
  asks.
- **The Links feature's Linked from** asks it (`uses: ['workspace-index']`), rather than read and parse every document
  itself; on a core from before 2.14, it still does.
- **Not yet**: the page's own (a page's components ask through their host halves); being told as an entry changes;
  blocks that read the workspace (§8), which build on it; Search's properties and Sets', which read documents
  themselves still.
- **The proof** (`workspace-index.test.ts`): documents' titles, ids, fields, headings and links, each where it goes;
  what links to a document by its path and by its id; a document read again as it changes, one gone let go; a
  feature having the service as it opens.

## Answered by the owner

- **Updates are by hand, for now.** A component in the Components folder stays at its version until
  the owner replaces it. *"I want to be able to handle auto-updating at some point, but for now manual
  is fine."* Nothing here should rule out the app looking for newer versions later, as it does for
  itself.
- **A library of components is possible, not planned.** *"I don't know if we'll set up a library at
  some point, but that's a possibility."* A package added from a folder, or named with `--component`,
  is enough for now. A library would be a separate decision, since listing a component says Kuraa
  vouches for it.
- **Safe kinds come later; full access is acceptable now.** *"I also want to set up 'safe' component
  types at some point, which enforce sandboxing and can be installed with less trust, but for now it's
  okay if components have more control. Some components need full access, and it's okay if users want
  to take that risk. Other components, like styles and themes, don't need that, and users can be more
  confident installing them."*
- **A CSL JSON file is not offered as a reference library, for now** (step 10). *"Don't offer csl json for now."*
  `@kuraa/references-file` stays built and tested, the proof that the Library is written against any source, and is
  not among the sources the app offers.
- **Block renderers: the page draws, the host keeps** (step 12). Asked how exports and Preview get a diagram
  that only a page can draw, the owner chose the page drawing each block and the host keeping it, a block no one
  has drawn since it changed exported as its text, saying so: no browser on a server.
- **The page shares Vue and `feature-ui` with components, as well as ProseMirror and Yjs.** *"Share both."*
  Components stay small and look like the app, as nearly every feature does now through `feature-ui`. The
  page's Vue major version becomes part of the client contract: a new major of Vue is a new major of the
  feature contract, and components are built again for it.
