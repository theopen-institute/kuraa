---
status: done
area: components
---
# 0298 · What the contracts gain so that features leave the core

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0427](0427-run-kits-kinds-become-brokers-points.md), [0428](0428-format-4-a-formats-meaning-the-editors-look.md) and [1086](1086-connections-a-line-each.md).
<!-- /made -->

> Follows the second review of the core (3 December 2026: *what should leave the core, and what a library should do*,
> kept outside the repository like the first audit's report) and [0242](0242-what-leaves-the-core-for-components.md) /
> [0249](0249-what-the-audit-leaves-open.md). Interprets [0196](0196-components-from-elsewhere.md) §5 (services, not
> more `CoreHost`), [0206](0206-credentials-and-the-version-timing.md) (credentials are the person's) and
> [0251](0251-a-tablets-marks-written-to-zotero.md) (PDF links), which it moves out of the core.

**Status: accepted; steps 1 and 2 built (feature 4.0): the PDF links, the Library's and the Devices' APIs and their
settings out of the core; step 3 built (run 3.0); step 4 built (format 2.3); step 5 built (run.references 1.0, in run
4.0: [0326](0326-run-4-a-version-for-each-kind.md)).** The owner, on the review: *"Let's start with the
contract additions first"*, then *"start with the decision record and step A"*, then *"Do C, and follow up with the
PDF-link move"*.

## Why

The review found the core mostly framework already. What it found wrong is less a matter of lines than of what a
component written elsewhere cannot do, because the contracts lack a place for it:

- **A part of a feature that is the person's, not a workspace's.** Feature sessions open per workspace. What the
  person keeps beside their keys and pairings, and what runs for them while Kuraa runs, has nowhere to go: so the
  PDF links (0251) are the core's (`pdf-links.ts`, `pdf-marks.ts`, `pdf-link-host.ts`, `pdf-link-routes.ts`, about
  900 lines), kept by a keeper of the core's own, one for the person in a process.
- **A credential a component declares.** The core knows four kinds of credential by name (references, devices,
  voices, the online copy) in `shared-credentials.ts`, in four route files and in four Settings sections. A fifth kind
  cannot be added from elsewhere.
- **Services in the page.** The host side has had them since 0196 §5 (`services`, `uses`, `ctx.service`); the page
  has a fixed `CoreHost` instead, whose `references`, `devices` and `pdfLinks` (about 460 lines of types in
  feature-kit) are the Library's and the Devices' own.
- **What a format says of itself.** The client and the kernel know Pandoc's Markdown in about a dozen places: the
  header form and a second writer of YAML headers, the source view's highlighting, smart punctuation, knitr's chunk
  headers, BibTeX, `readable()`, the default type for New file.

Each is one general addition to a contract, made together with the move that uses it, never ahead of one.

## Step 1: a person's part of a feature

### The contract (feature 4.0; made as 3.3, never released as it)

- **`HostFeature.person?(ctx: PersonContext): PersonSession`**. Optional. Started once for the person, on a host
  that manages its person (`managePerson`: the desktop app and the command line's own host, never a server's or a
  host open to the network), and kept running while any such host in the process runs. Not a workspace's: a workspace
  turning the feature off does not stop it, as it does not stop the person's keys or pairings. A host that does not
  manage its person never starts one.
- **`PersonContext`**: what the part is given.
  - `service(name)`: a service it `uses`, as `FeatureContext.service` gives, the core's person services alone:
    `references` and `devices`. A member that is a workspace's (`DevicesService.rendered`, `workspace`, `kept` for
    one workspace) is refused there, in words: no workspace is the person part's.
  - `shownType(name)`: the shown type a file of that name is (`ShownType`), for what a format reads (a PDF's glyphs,
    `ShownType.glyphs`), where it is on.
  - `log(message)`.
- **`PersonSession`**: `routes?` and `close?()`.
  - Its routes are served at `/api/features/<id>/<route>`, as a session's are, on every host that manages its person,
    before that workspace's session is asked. They answer whether or not the feature is on in that workspace: they
    are the person's.
  - `close()` is called when the last host managing the person stops, or when the part is started again (below).
- **Started again, not kept across hosts.** Several hosts in one process may manage the same person (a hub's open
  workspaces). The part reaches the person's devices and libraries through one of them, the first to start. When that
  one stops while others run, the part is closed and started again through another. 0251's keeper did this by hand,
  and moved to each host as it started; the part moves only when it must.

### Where it runs (the core)

`person-parts.ts`, one for each person (by their settings' folder, as their keys are), so that a server's seats, each
its own person in one process, never share one. A host that manages its person joins at start and leaves at close;
the parts are started with the first and closed with the last. Its routes, in http.ts, come before a feature
session's. The run contract's `ReferencesService` gains what the keeper read from the core's own modules (run 2.3):

- `library(source, library)`: one library opened (`OpenedLibrary`), or null where the key does not reach it;
- `marksOn(l)`: whether the person lets their devices' marks be written to it (Settings: theirs to switch on), beside
  `editsOn`.

### The PDF links into the Devices feature

- **Devices' person part** keeps the links: `pdf-links.ts` and `pdf-marks.ts` move into `packages/devices`, unchanged
  but for what they reach (`PdfLinkWorld` made from the person context), and its routes are the Devices feature's:
  `GET pdf-links`, `POST pdf-links/send`, `link`, `copy`, `keep`, `unlink`, `GET pdf-links/match` (a feature's
  routes take what they are given in a body, so ending a link is a `POST`, not 0251's `DELETE` with its id in the
  address).
- **The links kept as before**: in a file of the person's beside their pairings (`devices/pdf-links.json`, through
  `devices.kept`). The core moves 0251's `pdf-links.json` there once, where the new one is not.
- **The page unchanged** at first: `CoreHost.pdfLinks` stayed, its calls made to the Devices feature's routes, until
  step 2 gave the page services and the Library reached the links through the Devices feature's contract (below).
- **The core drops** `pdf-links.ts`, `pdf-marks.ts`, `pdf-link-host.ts`, `pdf-link-routes.ts`, and the start of the
  keeper in `host.ts`.

### What else the person part lets go

- **The voices' passages** (0254) are read aloud's: what a voice said is kept, and a passage asked for while it is
  being said is joined, by the feature (`packages/read-aloud/src/kept-passages.ts`), no longer by the core's `voices`
  service, which says each passage it is asked for. The feature keeps them in **its own folder of this computer's
  cache**, `FeatureContext.cacheDir()` (and `PersonContext.cacheDir()`): `<the computer's cache>/kuraa/features/<id>`,
  for what can be made or fetched again, never in a workspace (`KURAA_CACHE`, for tests, in place of
  `KURAA_VOICES_CACHE`). A key needs the source's version: `VoicesService.version(source)` (run 2.3). A passage kept is
  given back without the voice, so without asking again for the person's key or their yes to sending the text away:
  nothing is sent anywhere. The passages kept before are not moved (a cache: said again once).
- **One kept file**: the references and devices services' two copies of `keptFile` are one (`kept-files.ts`).

Left for later, said here: `pdf-marks.ts` draws marks *as Zotero draws one*, and `PdfAnnotationWrite.order` is Zotero's
sort index. That is the reference source's to decide (step 5), not the Devices'.

## Step 2: services in the page

`ClientFeature.services` and `FeatureClientContext.service(name)`, as the host's: a feature's client half offers
services under its id, and another that `uses` one has it while both are in use.

### Built: the mechanism, and the PDF links on it

- **`ClientFeature.services`**: `{ [name]: (ctx) => object }`, each name under the feature's id
  (`FeatureServiceName`, `` `${string}.${string}` ``). A service is made from its provider's own context, so it asks
  its provider's own routes (`ctx.request`) and says things as its provider; made once, the first time it is asked
  for while its provider is in use, and kept while the page is open (the same object for every feature asking).
- **`ctx.service<T>(name)`**: refused, in words, where the feature does not say it `uses` the name, as on the host;
  null where the feature the name is under is not in use here (not loaded, off for the workspace, hidden by the
  person, or a feature it requires not in use) or offers nothing by that name. Asked each time it is wanted, since a
  feature may go in or out of use while the page is open. `uses` takes these names beside `CoreService`'s.
- **Tracked like the host's**: a context made for `activate` (`trackedContext`) undoes the `on…` subscriptions made
  through another feature's service with the rest.
- **The PDF links are the Devices feature's in the page too.** Its client half offers `devices.pdf-links`
  (`PDF_LINKS_SERVICE`), a `PdfLinkService` asking its person part's routes (step 1), and saying what is done through
  it to every view of links in the page (its own listeners, in place of the core's window event). `PdfLinkView`,
  `PdfLinkMatch`, `PdfLinkTarget` and `PdfLinkService` move from feature-kit into the Devices feature's new
  `@kuraa/devices/contract` (0146). The Library uses it (`uses: [..., PDF_LINKS_SERVICE]`, depending on the
  contract alone), and so do the Devices' own pages: one object, so each view hears what another does. With the
  Devices feature off or hidden, the Library's item page sends nothing to a device and shows no links, as it shows no
  devices with none paired.
- **The core drops** `CoreHost.pdfLinks`, `hostApi`'s seven PDF-link calls and `PDF_LINKS_CHANGED`.
- **Feature 4.0**: a `CoreHost` member gone breaks a feature that used it, so the major goes up (feature-kit 4.0.0;
  the fixtures, the component template, the component test kit and the README say 4.0). Step 1's person part, made as
  3.3 and never released, is in 4.0 without a mark.

### Built: the Library's and the Devices' other APIs, and their settings

`CoreHost.references` and `devices` became the Library's and the Devices' services the same way, before the next
release, so within 4.0. They were bound up with the core more than the links were, and each binding got a contract
member that names no feature:

- **The services.** The Library offers `library.references` (`REFERENCE_SERVICE`, a `ReferenceService`), the Devices
  feature `devices.devices` (`DEVICE_SERVICE`, a `DeviceService`), each asking its own routes. Their types move out of
  feature-kit into `@kuraa/library/contract` and `@kuraa/devices/contract`; `SentComment` stays in feature-kit, since
  the render API takes it. The Compile, Preview, Import and Comments features `uses` `devices.devices` (sending to a
  device), the Devices feature `library.references` (marks, a notebook's citations): each depends on the contract
  alone, and with the provider off has none, as with nothing paired.
- **The settings the core kept** (which libraries a key reaches are searched, their notes edited from Kuraa (0191),
  their PDFs marked by a device (0251); a device's pages written from Kuraa (0252)) are now routes of the features'
  parts for the person (step 1): the Library's `sources`, `sources/library`, `sources/update`, the Devices'
  `paired` and `paired/writes`. Run-kit's services say what the core keeps for them, as additions (run 3.0, not yet
  released): `ReferencesService.account` and `setLibrary`, `DevicesService.paired`'s `limits`, `writes` and
  `setWrites`. The core's `/api/references`, `/api/references/library` and `update`, `/api/devices` and
  `/api/devices/writes` go, with `ReferencesSection` and `PairedDevicesSection`.
- **`FeatureSettingsPanel.beside?: ComponentKind[]`**, with `mount(el, ctx, at?)`: a feature's panel drawn below a
  credential of a component of those kinds in its subpanel (Settings › Components), `at` naming the component. The
  Library's panel sits below a reference library's key, the Devices' below a device's pairing; where it was.
- **`PersonContext.tell(message)`**: a person part says something to every page of the person's, through the change
  feed (`{ type: 'feature', feature, message }`), heard as `onMessage` with no path. The Devices' part tells
  `{ type: 'changed' }` when a device has synced, for `DeviceService.onMarks`; the core's device watch and its
  `device-marks` change go.
- **`ClientFeature.citing?(ctx)`**: the editor's `@` (search, cite, the inserter that quoting uses) taken from the
  feature that offers it, the first in use. The Library's; the cite and quote registry leaves `workspaceFiles.ts`.
- **`ctx.onCredentialsChange(fn)`, `ctx.fetch(path)`, `ctx.request(…, { signal })`**: a service hears when a credential
  is added or removed, and fetches a route's raw response (a file as it comes, with its progress).
- **The core drops** `CoreHost.references` and `devices`, `hostApi`'s thirty-odd reference and device calls and their
  types, `DEVICE_MARKS_CHANGED` and `workspaceReferences`.
- **`OutsideLinks.takeOver?(path, by)`**: the banner above a linked document takes a link kept in step by another
  computer over as it unlinks one, through the core's `/api/outside-links/take-over`, asking every feature's links
  (the Library's notes; a feature's refusal, in its words, answered as a 409). The client named the Library's route
  until then; now nothing in the core names the Library or the Devices feature.

## Step 3: credentials declared

A component of any kind may declare its credential: what it is called, how to get one, whether it may go to the
person's other computers (0206), and `check(input) → { credential, account }` (a key checked, a pairing code
exchanged for a token). The core keeps sealing, the store and sharing, and serves one family of routes and one row in
Settings for every kind; `shared-credentials.ts` names no kind. A sealed value is bound to its name (AES-GCM's
associated data), which today it is not. The online copy's sign-ins move to sync-git, answering 0249's *the sync
contract gets a credential*. What is not a credential (a library switched on, marks and writes allowed) is each
feature's own Settings panel.

### Built (run 3.0)

- **The contract.** `CredentialDeclaration { label, placeholder?, help?, reach?, user?, travels?, perSite?, check }`,
  `check({ secret, user?, site? }, { cacheDir, log }) → { credential, account }`, on `ReferenceSource.credential`,
  `Device.credential`, `VoiceSource.credential?` and `Sync.credential?`. What each kind declared apart goes:
  `ReferenceSource.connect` and `travels`, `Device.pairing`, `reach`, `pair` and `travels`, `VoiceSource.connect` and
  `travels`, `VoiceCredential`, and `VoicesService.connect` and `disconnect` (a key is kept as every credential is).
  A removal, so a new major: components built for run 2 are refused.
- **The core.** `credentialed.ts` lists every component that asks (an *asker*: its kind, the folder it keeps in, its
  declaration and a keeper) and names each credential `<folder>/<id>`, or `<folder>/<site>` for one by site; the files
  are where they were (`references/zotero.json`, `devices/remarkable.json`, `voices/elevenlabs.json`,
  `online/github.com.json`), so nothing is moved. A reference library's keeper keeps its switches beside the key, a
  device's its writes and cache folder. `shared-credentials.ts` takes a name, never a kind; one family of routes
  (`/api/credentials`: list, keep, remove, share) replaces the four (`/api/references/key` and `share`,
  `/api/devices/pair` and `share`, `/api/voices` and its key, `/api/logins` and `share`). Sealing is `v2`, bound to the name; a `v1`
  value is not opened, and the computer that holds the credential (not from the store) seals it again as `v2` the next
  time it takes what is shared, so each person's shared credentials move over by themselves.
- **The page.** One row (`CredentialRow.vue`) for every kind in Settings › Components, and under an online copy for its
  site's token; one event (`CREDENTIALS_CHANGED`) for the three it replaces. The row in the components table says only
  whose account it reaches (*Added: ana.*), no longer how many libraries are searched: that is the Library's.
- **What is not a credential** (the libraries switched on, edits and marks allowed, a device's writes) stayed the
  core's routes for a while, shown below the credential; step 2 made them the Library's and the Devices' settings.

## Step 4: what a format says of itself

Optional members, each made with the move it serves:

- `FormatEditor.headerForm?(el, …)`: the header form, Pandoc's, into format-pandoc's editor (one writer of headers);
- `FormatEditor.source?()`: the source view's highlighting;
- `FormatEditor.languages?`: highlighting languages a format names (BibTeX, for format-text), beside
  `@codemirror/language-data` for the rest (0249's `editor.language@1` not made);
- `NodeViewHint.run.parseHeader?`: knitr's chunk header, format-rmarkdown's;
- smart punctuation into format-pandoc's editor, with the document's language given (`EditorContext.language?()`);
- `DocumentType.outline?` / `links?`: in place of Pandoc's node names in the workspace index and commit messages;
- `readable()` made from `type.parse()` and its source map, for any format (0242 kept it "for now");
- a type that is the default for New file, in place of `'pandoc-markdown'` in the client.

### Built (format 2.3)

All of them, as one minor of the format contract (2.3; `FORMAT_API_MINOR`), since none was released apart:

- **`DocumentType.defaultNew`**: New file makes a document of the type that says so, and it leads the types offered;
  of several, the one of highest priority. Pandoc's Markdown says so (R Markdown, made from it, does not). The
  client names no type.
- **`NodeViewHint.run.parseHeader`**: knitr's reading of a chunk header (`r label, echo = FALSE`) is
  format-rmarkdown's `knitrHeader`; a format that says nothing has its header's first word as the engine and no label.
- **`FormatEditor.languages`**: a format names languages the client highlights in, written as CodeMirror's stream
  parsers are (`HighlightLanguage`, with `aliases`), so it needs no CodeMirror of its own; given whether or not its
  editing is on, and never in place of one the client has. BibTeX is format-text's, in its new editor module
  (`@kuraa/format-text/editor`), which does nothing else, so Settings › Components shows no switch for its editing.
  `@codemirror/language-data` is left for the libraries' review (Section 2), not made here.
- **`FormatEditor.source`**: the Source view's language and look, as CodeMirror extensions made with the page's
  CodeMirror, which the page now shares with components as it shares ProseMirror (`@codemirror/state`, `view`,
  `language`, `@lezer/common`, `lr` and `highlight` in the import map, one copy of each, or a language's syntax tree is
  not known to what highlights it; the component template leaves them out of its build).
  Markdown's, with its header as YAML, its markup dimmed and line markers hung (0274, step 6), is format-pandoc's; a
  past version's source is shown with it too. Without it, plain text; each line's direction stays the client's.
- **`DocumentType.outline` and `links`**: a heading's level and the header's block, and what a node links to,
  by the type's own nodes. The workspace's index and the commit messages' parts read them; a type without has no
  headings or links there, where before it was read for Pandoc's node names.
- **`EditorContext.language()` and `typing()`**: the document's language, and whether the person wants smart
  punctuation (Settings › You, kept by the client). Smart punctuation is format-pandoc's editor's, at the end of its
  plugins; other formats (source files, a component's) no longer get Pandoc's typing rules.
- **`readableOf(type, source)`** (the kernel): a document read as a reader sees it by its type's parse and source map,
  its header left out by `outline.header`, an inline node that is not text read as a space. The Devices feature
  places a device's marks with it (`FeatureContext.typeOf`). `readable(source)` stays, Markdown's syntax, for what is
  Markdown whatever the type: the Word comments of a render (render-pandoc's), and a passage the tablet's PDF is
  searched for.
- **`FormatEditor.headerForm` and `HeaderSpec.fieldsOf`**: the header form (fields or YAML; `HeaderForm.vue`,
  `HeaderList.vue`, its helpers and words) is format-pandoc's, drawn with the page's Vue into the element the client
  gives, told of the document's changes (`onChange`) and asked to `commit` as Settings closes. The fields features set
  (`ctx.header`, 0094) are written by format-pandoc's `withHeaderFields`, the host's writer: the client's second
  writer of YAML is gone. Editor modules may use Vue and CodeMirror for these two parts alone (the lint's rule).

## Step 5: marks drawn by the library they go to

The reference source draws a device's marks as its own reader would (`ReferenceLibrary` given a mark in the device's
terms and the page's glyphs), and `PdfAnnotationWrite` loses what is Zotero's. With it `pdf-marks.ts` goes to
references-zotero.

**Built.** `ReferenceLibrary.writeAnnotations` takes `PdfMarkWrite`s: the mark's id (`from`), its page, that page's
glyphs (`ShownGlyphPage`, which run-kit now gives, with `ShownGlyph`), the mark as the device has it (`DeviceHighlight`
or `DeviceInk`), and on a change `keepColour` where its colour is the library's. `PdfAnnotationWrite` is gone from the
contract: what it held (lines' rectangles, ink's paths in the file's space, the reading-order offset and top that make
Zotero's sort index) is Zotero's `DrawnMark`, made by `drawMark` in `packages/references-zotero/src/pdf-marks.ts`
(moved from the Devices feature unchanged, with its tests). A mark a source cannot place comes back `{ failed }`.

The Devices feature keeps what is the device's: which marks say nowhere they lie (a highlight with no boxes, ink tied to
typed text), said to the person as before, and the map of what was written. A mark's fingerprint, what says it changed,
is now of the mark as the device gives it, not of its drawing: each link's marks are written once more as changes the
first time its document changes after this (the same places, at their versions), and never again.

The run contract's 4.0 is not released, so this is part of `run.references` 1.0, not a minor of its own.

## Contracts

- **Run 2.3** (step 1): `ReferencesService.library` and `marksOn`; additions.
- **Feature 4.0** (steps 1 and 2): `HostFeature.person?`, `PersonContext`, `PersonSession`; `ClientFeature.services`,
  `FeatureClientContext.service`, `FeatureServiceName`; `CoreHost.pdfLinks` and the `PdfLink…` types out (into
  `@kuraa/devices/contract`); `CoreHost.references` and `devices` out (into `@kuraa/library/contract` and
  `@kuraa/devices/contract`); `ClientFeature.citing`, `FeatureSettingsPanel.beside`, `PersonContext.tell`, `OutsideLinks.takeOver`,
  `FeatureClientContext.onCredentialsChange`, `fetch`, and `request`'s signal.
- **Run 3.0** (step 3): `CredentialDeclaration`, `CredentialAccount`, `CredentialContext`; `credential` on reference
  sources, devices, voices and syncs; the per-kind credential members out (above). With step 2's rest:
  `ReferencesService.account` and `setLibrary`, `DevicesService.writes` and `setWrites`, `paired`'s `limits`.
- **Format 2.3** (step 4): `DocumentType.defaultNew`, `outline` (`DocumentOutline`) and `links`; `NodeViewHint.run.parseHeader`;
  `FormatEditor.languages` (`HighlightLanguage`, `HighlightStream`), `source` and `headerForm` (`HeaderFormContext`,
  `HeaderForm`); `HeaderSpec.fieldsOf`; `EditorContext.language` and `typing`. Additions; the kernel's `readableOf`.
- **Run 4.0, `run.references` 1.0** (step 5): `PdfMarkWrite`, and `ShownGlyph`, `ShownGlyphPage` given; `writeAnnotations` takes
  marks; `PdfAnnotationWrite` out.
