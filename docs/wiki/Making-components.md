# Making components

Kuraa is built of components, and anyone may write one: a feature (something you switch on), a format (a kind of
document), a theme, a language pack or export styles. A kind of device people send documents to (a reMarkable) is a feature too, a
provider of Devices ([below](#brokers-and-providers)); what runs code (a language, where it runs, a tool, a renderer)
is a feature's, a device's ([below](#running-code-a-devices-feature)). This page
is the map for a feature's author; the [component template](../../dev/tools/component-template/README.md) is where to start,
and how it builds, tests and is added to Kuraa (from a git repository, a zip file or a folder,
[0925](../decisions/0925-your-components-from-a-git-repository-or-a-zip.md)) is in its README. Why it is shaped so is in decisions
[0196](../decisions/0196-components-from-elsewhere.md), [0403](../decisions/0403-one-manifest-versioned-points.md),
[0417](../decisions/0417-feature-5-shell-and-surfaces.md) and [0418](../decisions/0418-the-core-the-shell-and-surfaces.md).

## A feature is a manifest and up to two parts

Its `package.json` has a `kuraa` manifest, read before any of its code runs: its id (your publisher's name first,
`acme.wordcount`), its `label`, `description` and `onByDefault`, its `scope`, `category`, `listedWith` and `settingsTopic`, what it `requires` and `uses`, what it
`provides`, and what it `may` do. Its code is one part or two:

- **A page part** (`"page"`), in the window: `definePage(id, (ctx) => ({ contributes: [...], close() {} }))` from
  `@kuraa-writer/page-kit`, its `id` one its manifest's `brings` › `features` names (a page part under another is not
  used, and the console says so). It is started when the feature is on, and closed when it is turned off or the
  workspace closes; what it listened to, the popovers it opened and the documents' rooms it left open are closed with
  it.
- **A host part** (`"host"`), in the background, beside the workspace's files: `defineHost({ id, types, companions,
  …, workspace(ctx) { return { routes, services, contributes, close }; }, person(ctx) { … } })` from
  `@kuraa-writer/host-kit`. What it declares (`types`, `companions`, `names`, …) is read without running anything; its
  `workspace` part is made for each open workspace, its `person` part for its person. Give each part at once (one
  given as a promise is taken when it comes, and the log says so); its `close()` is waited for ten seconds at most. Once
  it has closed, its context refuses what would change or reach anything (a round still under way changes nothing),
  and what it listened to is stopped.

A feature with nothing to do in the background has no host part; one with nothing to show has no page part.

## Points: contribution points and service points

A component reaches Kuraa, and other components, only through **points**: named, versioned contracts, each owned by
the core or by a component. A point is one of two kinds ([decision
0468](../decisions/0468-points-of-two-kinds-contributed-to-and-called.md)):

- **A contribution point** is contributed to: components give it something, a **contribution**, and its owner gathers
  what they give. `contribute(SHELL_MENUS_2, { commands })` gives the shell a command, which it puts in the menus, the
  palette and the shortcuts sheet. A command's `keys` are its keys at first: people may change them on the sheet
  ([decision 0526](../decisions/0526-your-shortcuts.md)), so a component that shows its keys shows them through
  `ctx.keyLabel(keys)`, which says them as they are now, and an editor module's keys listed in its `help` may be
  changed too without the module doing anything.
- **A service point** is called: its owner offers a **service**, and components ask for it by its token. `ctx.service(KURAA_ROOMS)`
  gives a document's live state; the contexts a part is given (`kuraa.page`, `kuraa.host`) are services too, given
  without being asked for.

Where a contribution point's owner passes what it gathers on to other components, through a service point or a frame of
its own, the point is a **provider contract**, and its contributors **providers**: those who use what is passed on need
not know where it came from. Zotero's libraries and a CSL file's reach the Library view through `references.libraries`
alike, and a command in `shell.menus` reaches a palette through `kuraa.page.window`'s `commandList()` as any other does.
Where the owner keeps what it gathers to itself (`shell.settings`' panels, which the shell draws; `files.rows`' badges,
which the file tree draws), the point is a contribution point and no more. Each kit's `POINTS` says, beside a provider
contract's version, what passes it on.

Both kinds are versioned, named in the manifest and checked alike: the manifest's `requires` (or `uses`, where the
component does without) names each point at the version whose additions it uses, whichever way it runs. Each kit's
`POINTS` says each of its points' kind. Neither part draws anything of its own accord: it contributes to a point. A
contribution to a point the manifest does not name is refused.

The core's contribution points:

| Contribution point | Its kit | What a contribution is |
|---|---|---|
| `shell.surfaces` | page-kit | A surface: something drawn in a region of the window (navigation, beside the document, the side, the foot) or its layer (over, a dialog), opened by its command, with its frame (`frame.document`, `hold`, `onShown`; in the navigation region, whether the window's row has its button, `navigationButton()`, 2.1: [0514](../decisions/0514-the-windows-row.md); the room it leaves at its top line for the window's own buttons, `windowButtons()`, 2.2: [0565](../decisions/0565-the-workspace-at-the-top.md); its own items before the core's in ＋'s menu, `newMenu(at, first)`, 2.3: [0568](../decisions/0568-one-line-one-menu-one-button.md)) (2.3, `SHELL_SURFACES_2`; 1.x still served) |
| `shell.menus` | page-kit | Commands, with their keys; lines on the shortcuts sheet; entries in the document's ⋯ menu and a file's (2.0, `SHELL_MENUS_2`; 1.0 still served); 2.1: a folder's entry that makes something (`makes`, listed first under a divider) or adds files from the computer (`addsFiles`, in place of the core's Add files…); 2.2: one that makes the folder one of a kind or an ordinary one again (`folderKind`, `'make'`/`'unmake'`: a group of its own after Delete…, a folder of a kind offered only its way back, [0608](../decisions/0608-a-folder-of-a-kind-offered-its-way-back.md)); 2.4: whether a folder is of the component's kind by the folder it is in (`ofKind`), which is then offered no other |
| `shell.settings` | page-kit | A panel in Settings: for the workspace, for you, or for this device; since 1.1, a panel for you whose settings may be set otherwise in a workspace or on this device (`varies: ['workspace', 'device']`), drawn for the place chosen and reading and writing through `frame.you` in place of `ctx.you` ([0669](../decisions/0669-your-component-settings-set-otherwise.md)); since 1.2, `frame.keyHere(feature)` says whether another feature's key is in the same card of a topic, so the panel need not lead to it ([1009](../decisions/1009-components-settings-by-topic.md)); since 1.3, a panel for what is the person's of the open workspace alone (`place: 'open-workspace'`: its links, its backups), a card in Settings › Workspace, left out while it says it has nothing there (`frame.show(false)`, [1086](../decisions/1086-connections-a-line-each.md)). `ctx.you.get()` gives the values laid for the open workspace on this device, and `onChanged` fires as another workspace opens |
| `shell.tabs` | page-kit | A folder's tab or a page of its own (2.0, `SHELL_TABS_2`; 1.0, which took a document's surface too, still served); 2.1: navigation's `onChange` gives the file where one alone changed as its document is edited (its title typed), as `shell.views` 1.2 |
| `shell.document-surface` | page-kit | A document's surface: what draws a document in its tab, as Kuraa's editor does (`SHELL_DOCUMENT_SURFACE`; split out of `shell.tabs` 1) |
| `shell.views` | page-kit | A way of seeing the workspace's files (the file tree), or since 1.1 a place of the person's (`scope: 'person'`: the Library, Tablets, the same in every workspace, [0429](../decisions/0429-yours-beside-the-workspaces.md)), shown by whichever surface is in navigation (the sidebar, or another); since 1.2, navigation's `onChange((file) => …)` gives the file where one alone changed as its document is edited (its title, icon or conflicts as they are typed): draw that one again and ask the host nothing; without one, anything may have changed ([0835](../decisions/0835-a-title-typed-told-of-its-file-alone.md)) |
| `shell.search` | page-kit | The workspace's search: navigation's field and what it finds, a slot (below) |
| `shell.citing` | page-kit | What an editor's @ searches and cites (the Library gives it), a slot |
| `shell.open-link` | page-kit | A link followed in a document, asked before Kuraa opens it, a slot |
| `shell.folder-text` | page-kit | Which file in a folder is its text, a slot (one choice with the host's `kuraa.folder-text`) |
| `shell.new-document` | page-kit | The kind of file New document makes in a folder, by its extension, a slot (one choice with the host's `kuraa.draft-text`, which begins its text, and since 1.2 names the pictures copied with it: [1143](../decisions/1143-ten-more-open-questions-templates-arrows-and-updates.md)) |
| `shell.popup-menus` | page-kit | The page's menus drawn another way (the system's), a slot of the device's |
| `shell.theme-editor` | page-kit | A theme editor, offered in Settings › You › Theme and opened in a window of its own (each in use, not a slot) |
| `shell.notifications` | page-kit | The list of the device's notifications, drawn in the frame the shell opens from its mark: a popover, a sheet at a phone's width (the first in use) |
| `kuraa.file-marks` | page-kit | Facts about files (a mark, a state) that every surface showing files reads |
| `editor.footer` | `@kuraa-writer/editor/contract` | A line at the foot of the document's ⋯ menu |
| `shown.places` | `@kuraa-writer/editor/contract` | Where something is shown in a file's view; its entries for the file's ⋯ menu (`menu`, since 1.1: [1147](../decisions/1147-ten-more-open-questions-tiff-components-and-looking.md)) |

The core's service points, besides the contexts (`kuraa.page`, `kuraa.host`):

| Service point | Its kit | What the service is |
|---|---|---|
| `kuraa.page.files`, `kuraa.page.window`, `kuraa.drag` | page-kit | A page part's files (`ctx.files`), window (`ctx.window`) and drags (`ctx.drag`) |
| `kuraa.rooms`, `kuraa.formats`, `kuraa.blocks` | page-kit | A document's live state; what a document's format does in an editor; the blocks drawn in it |
| `kuraa.documents`, `kuraa.renders`, `kuraa.tools`, `kuraa.code`, `kuraa.publications`, `kuraa.backups`, `kuraa.sync-state` | page-kit | Documents' headers, renders, tools, the open document's code session, publications, your backups, how the workspace syncs |
| `kuraa.running` | page-kit | What the host runs and where (`info()`, `onInfo`), and its run routes: a document's runs, running chunks, a session interrupted or restarted, outputs cleared, packages (each run said to the room as the word `kuraa.runs`) |
| `kuraa.page.notifications` | page-kit | The device's notifications, of every workspace and component (`now()`, `onChange`), and what is made of each: `seen`, `dismiss`, `act` (a button of its own), `open`; for a part that may `notifications.read` |
| `shown.view` | page-kit | A file shown by its format's view |
| `kuraa.host.person`, `kuraa.host.credentials`, `kuraa.host.downloads` | host-kit | A person part, its credentials, what it fetches when first needed |
| `kuraa.workspaces` | host-kit | The person's workspaces on this device, to a person part: the list, told as one opens, closes, is renamed or taken off it, or the person leaves; read and changed through each one's own host, as `may` says |
| `kuraa.document-types`, `kuraa.rendered`, `kuraa.runs`, `kuraa.linked-documents`, `kuraa.workspace-index` | host-kit | Document types by id, what the core renders, runs, linked documents, the workspace's index |
| `platform.*` | platform-kit | The device's services (`ctx.platform`) |

The editor of text documents is a component of Kuraa's own (`@kuraa-writer/text-editor`, its feature `editor`), and
offers points of its own, provided by its manifest as any component's are, their tokens and types in
`@kuraa-writer/editor/contract` (its `POINTS` says their versions):

| Contribution point | What a contribution is |
|---|---|
| `editor.plugins` | What a component does in each open document: ProseMirror plugins, what is shown at the cursor, marks in the margin, what it does with the selection (in the text's right-click menu on a computer, the bar at the foot on a touch screen), its editor commands (and, read only, on a past version); from 1.1, whether a transaction is someone else's, a merge's or Undo's rather than the person's own (`isRemote`), for a plugin that keeps something; from 1.2, a margin mark's own test id (`testid`); from 1.3, the margin told whether its pane is narrow (`MarginRoom`), where a component draws marks in place of tags |
| `editor.overTitle`, `editor.underTitle` | A band over a document's title (and what it offers in the row above it), fields under it |

and one service point, `editor.embed` (its types `EmbeddedEditor`, `EmbedOptions`, `TextEditorOptions`,
`TextEditorHandle`, there too): a document's live editor inside your view (`document(element, path)`), or an editor of
text that is no file (`text(element, { type, text, onChange })`). A component that contributes to them or asks for it
names the point in its manifest as it would another component's; with the editor turned off, it is not used.

Each kit is a package to install for its types, named among `peerDependencies`; the page and the host give their own
copy of each, which a build leaves out and imports by name. Since [decision
0434](../decisions/0434-feature-kit-split-by-part-old-majors-served.md) there is one kit for each part of Kuraa:

| Kit | What it holds | Its points |
|---|---|---|
| `@kuraa-writer/feature-kit` | the base both halves share: `contributionPoint`, `contribute`, `servicePoint`, `offer`, the manifest's and a contribution's types, budgets, notices, the browser's storage (`/storage`) and the workspace's conventions (`/workspace`) | none |
| `@kuraa-writer/host-kit` | a host part: `defineHost`, its contexts, routes, services (`DOCUMENT_TYPES_SERVICE`, `RENDERED_SERVICE`, …), person parts, credentials and downloads; it re-exports feature-kit | `kuraa.host`, `kuraa.host.person`, `kuraa.host.credentials`, `kuraa.host.downloads` and the host's (`kuraa.document-types`, `kuraa.git-sites`, `kuraa.notices`, `kuraa.runs`, …) |
| `@kuraa-writer/page-kit` | a page part: `definePage`, its context, its files, its window, its drags, the shell's points, surfaces, tabs, rooms, marks, the formats' service in the page; it re-exports feature-kit and `/storage` | `kuraa.page`, `kuraa.page.files`, `kuraa.page.window`, `kuraa.drag`, `shell.*`, `kuraa.file-marks`, `kuraa.formats`, `kuraa.backups`, … |
| `@kuraa-writer/theme-kit` | what a theme and a style are, and their checks; the point export styles are brought under | `kuraa.theme`, `kuraa.style`, `kuraa.export-style` |
| `@kuraa-writer/language-kit` | what a language pack is, its check, and the messages' formatting | `kuraa.language` |
| `@kuraa-writer/platform-kit` | the device's services (`ctx.platform`) | `platform.*` |
| `@kuraa-writer/format-kit`, `@kuraa-writer/prosemirror-kit` | a format's type, and its editor module (below) | `kuraa.format`, `kuraa.prosemirror` |
| `@kuraa-writer/run-kit` | the brokers' points for running code | `kuraa.run.*` |
| `@kuraa-writer/editor` | the editor's points (its `/contract`) | `editor.*` |

A library's types are only in the kit whose users need them: ProseMirror's editor (`prosemirror-state`,
`prosemirror-view`) in prosemirror-kit, not format-kit, which a host half imports too.

Components offer points of their own the same way, exported from a `/contract` entry: a contribution point made
with `contributionPoint<T>(id, major)`, a service point with `servicePoint<T>(id, major)`, offered from a part's
`services` (`services: [offer(THINGS, things)]`) and asked for by its token (`ctx.service(THINGS)`, typed by it; its
major checked against the manifest's). A format, which names no kit but format-kit, makes its tokens with format-kit's
`serviceToken`. Asking by name (`ctx.service('acme.things')`) and offering a map of names still work, until each kit's
next major ([0468](../decisions/0468-points-of-two-kinds-contributed-to-and-called.md)). A service asked for in a major
this Kuraa does not serve (one newer than it has, a core service's or another component's) is `null`, as one not
there; a newer minor of a major it serves is given, its newer members looked for (`@since`).
Settings › Components says under each contribution point what adds to it.

**A component's own point never takes a new major.** A kit's point does, its old major served on through a translation
(below); a component's has one version served and no translation, so a new major would turn off every component naming
the one before. A minor adds (each member it adds marked `@since`); what would break it is a new point (`acme.things2`,
offered beside `acme.things`), the old one served while you care to, and dropped when you choose
([1000](../decisions/1000-what-the-review-of-21-december-found.md)). `kuraa-component check` refuses a point of your
`provides` at a major above the version published (`--published <folder>`, that version's package; one of Kuraa's own
as `pnpm compat` knows it), and `pnpm compat` refuses it of Kuraa's own.

### Kuraa's components' contracts

Of Kuraa's own components, these publish their `/contract`, which a component may import as it imports a kit: its
package named among `peerDependencies`, the page's or the host's copy given at run time, never one of its own
([decision 0426](../decisions/0426-every-component-sealed.md), H3). Each holds its component's contribution points and service points and
the pure functions over its data (a set's file, an annotation, a document's details), so that the version that reads
the data is the one that writes it. A point's contract is told by its id: `inspector.sections` is in
`@kuraa-writer/inspector/contract`, and `kuraa-component check` asks for `@kuraa-writer/inspector` among the peers of a
component that names it.

| Contract | What it gives | Where |
|---|---|---|
| `@kuraa-writer/annotations/contract` | `annotations.kinds` (a kind of annotation: comments, codes; what it has on a passage, shown in another kind's card there, `beside`, since 1.3; a spot or an area of a picture, `areaSelector`, since 1.4), the annotations' files (W3C Web Annotations), `findPassage`, and the kinds' small kit for drawing | page and host |
| `@kuraa-writer/code/contract` | The service point `code.runner` (`CODE_RUNNER`: a document's runner for a room, the session of a document, the chunks' drawers), and `lateRunner`, a runner held before Running code is in use and become its as it comes | page |
| `@kuraa-writer/compile/contract` | A folder's compile settings, read and written (`emptyCompile`, `writeCompile`) | page and host |
| `@kuraa-writer/details/contract` | A document's details (status, label, synopsis) read from its text (`detailsOfText`) | page and host |
| `@kuraa-writer/devices/contract` | `devices.kinds` (a provider contract: a kind of device, contributed from a provider's person part with its own pairing: what it is sent, its marks, notebooks, library and pages) and the service point `devices.connections` (each device opened once for the person, its changes, whether it may be changed from Kuraa), on the host; the service points `devices.devices` (the person's tablets) and `devices.pdf-links` (PDFs on them linked to a library), and the contribution point `devices.item-pages` (`ITEM_PAGES`: a library's own page for an item, opened from a PDF on a device), in the page | page and host |
| `@kuraa-writer/format-pandoc/contract` | `format-pandoc.callouts` (`CALLOUT_KINDS`: a kind of callout, and `readCallouts`, the one reading of them, the editor's and the renders'); `format-pandoc.extension`: a type built on Pandoc's Markdown (`createPandocType`, `PandocExtension`), and a citation's Markdown read (`readCitation`, `citeKey`), for a component that turns citations into another form and back (the Pandoc type itself is asked of the core, `kuraa.formats`); its `/editor-contract` (page): its editor module extended (`createPandocEditor`, `PandocEditorExtension`), and the service point `format-pandoc.page` (`PANDOC_PAGE`, `PandocPage`: the header's form and the Source view's look for a type built on Pandoc's, drawn by format-pandoc's page half) | page and host |
| `@kuraa-writer/files/contract` | `files.rows` (what a drop onto a document's row in the file tree does), and what a tree's drag carries | page |
| `@kuraa-writer/import/contract` | `import.sources` and `import.plans`: what Import… recognizes, and the folder it plans from it | page and host |
| `@kuraa-writer/inspector/contract` | `inspector.sections` (a section of the inspector), and where notes are kept | page |
| `@kuraa-writer/graph/contract` | The point a component gives colour groups to (`GRAPH_GROUPS`, `graph.groups` 1.0: a query, a colour and a name for each, drawn after the person's own groups, 0572 §1d) | page |
| `@kuraa-writer/library/contract` | The service points `library.references` (the person's reference libraries, items, notes and citations) and `library.citing` (an editor's @, as an editor module asks its editor for it), and citing's types | page |
| `@kuraa-writer/links/contract` | How a link names a heading (`pandocIdentifier`), and where each document id is (`IdLookup`) | page and host |
| `@kuraa-writer/read-aloud/contract` | `read-aloud.voices` (a provider contract: a source of voices, contributed from a provider's person part: its voices, saying a passage, what it fetches first) and the service point `read-aloud.speech` (every source's voices, said, with the person's yes for each workspace) | host |
| `@kuraa-writer/onetext/contract` | `onetext.seams`: what may be done between two documents in the Text view | page |
| `@kuraa-writer/references/contract` | `references.sources` (a provider contract: a source of reference libraries, contributed from a provider's person part) and the service point `references.libraries` (the person's libraries, as they switched them) | host |
| `@kuraa-writer/search/contract` | `search.properties`: properties a search can be narrowed by (`comments:>2`) | host |
| `@kuraa-writer/sets/contract` | A document set's file and its properties' values, read as the set reads them (`readSet`, `coerce`), and each document's history as its columns | page and host |
| `@kuraa-writer/sites/contract` | `sites.kinds` (a provider contract: a kind of site, contributed from a provider's person part with its own credential: its collections and the folder of its own files, each document listed with where its kind lays it out, read whole as HTML with its header's fields and the site's record, its images) and the service point `sites.connections` (each kind's site opened once for the person), on the host ([0873](../decisions/0873-a-site-linked-whole.md)) | page and host |
| `@kuraa-writer/shapes/contract` | The point a component gives its shapes to (`SHAPE_DEFINITIONS`, `shapes.definitions` 1.x: what a kind of document must hold, 0586), and the shapes read from what was given (`readShapes`, `shapesOf`; 1.1: the workspace's own, `.kuraa/shapes/<id>.yml`, `WORKSPACE_SHAPES`, laid over what they extend, `extendShape`, `basesOf`; 1.2: the shapes' language and its checker, `readShape`, `checkShape`, `guardRefuses`, `starterBlocks`, …, which were `@kuraa-writer/format-kit/shapes`' until [1000](../decisions/1000-what-the-review-of-21-december-found.md), M5); `shapes.workspace` 1.0, the host's service of the shapes in effect (`SHAPES_SERVICE`, `shapeInPlaceOf`), for a component reading its own kinds as a workspace changed them; 1.1: the folders set aside (`setAside`), the shapes begun by name (`startable`) and what a new document begins with (`starter`); `shapes.set-aside` 1.0, folders whose documents are no documents of their shapes elsewhere (`SET_ASIDE`, `inFolders`: Templates gives its templates folders, 0591) | page and host |
| `@kuraa-writer/templates/contract` | The workspace's templates folders (`TEMPLATES_FOLDERS`, `templates.folders` 1.0; `inTemplates`), for a component that counts or gathers a workspace's writing: a template is none of it (Word counts and Export leave them out, [0211](../decisions/0211-templates.md)) | host |

A document's id, the field it is kept in and a link's address are the workspace's, not Links': they are in
`@kuraa-writer/feature-kit/workspace` (`DOCUMENT_ID_FIELD`, `documentIdIn`, `newDocumentId`, `documentHref`), with
the rest of what two components must do alike. The core gives a document made in the app its id, and a copy one of its
own; `kuraa.new-document` gives a new document's other fields (an id a component gives there is passed over). A
component that writes files of its own (an import's documents) makes their ids with `newDocumentId()`
([1000](../decisions/1000-what-the-review-of-21-december-found.md), M6).

Every drawn contribution is `mount(element, …) → unmount`: draw with Vue (the page's own copy; it is a peer) or plain
DOM, inside the element given. A page part gives its CSS as `styles`, on the page while it is on.

## Its look

What a component draws is styled by its own `styles`, with the theme's variables (`--text`, `--muted`, `--accent`,
`--warn`, `--border`, the scale's `--fs-…`, `--sp-…`, `--r-…`) and the page's **common classes**, which
`@kuraa-writer/feature-ui` gives with their rules (`COMMON_CLASSES`, `COMMON_STYLES`) and the page puts on once,
before anything else's ([decision 0426](../decisions/0426-every-component-sealed.md), H1):

| Class | What it is |
|---|---|
| `muted`, `pad`, `empty` | quieter text; the usual padding; a quiet line where there is nothing |
| `primary`, `primary danger` (a button) | the one to press; one that deletes or undoes |
| `banner` (`warn`, `info`) | a line across a pane saying something, its buttons beside the words |
| `error-line`, `error-details` | a line saying what went wrong; its details, folded |
| `field` | a label above an input or select |
| `modal-actions` | a dialog's buttons, at its foot |
| `menu-actions` (`danger` on a button), `menu-facts` (`warn`) | a row of buttons in a menu or a settings part; a note in one |
| `pref-group`, `pref-check`, `pref-hint` (`warn`, `flag`), `pref-note`, `pref-row` | a settings part's group, a checkbox with its words and a hint under them, a note, a field with its buttons |
| `pref-card` (since 0.6) | a settings part in a card of its own, as Settings draws its parts; its first group draws no line above |
| `dot`, `sr-only`, `file-icon` | a small round light; text only screen readers read; a file's icon |

Any other class it draws is its own, and its `styles` style it. A class added to the list is feature-ui's next minor.

What more there is to say about a heading or a control goes behind a **(?)**, as in the app's own Settings:
`<HelpTip :text="…" :about="…" />` from `@kuraa-writer/feature-ui/HelpTip.vue` (since 0.8), the page's own.

A box it draws itself by something on screen (a menu at the text, a list that follows typing), fixed on the page, is
placed by feature-ui's `placeBy(box, at)` (since 0.4): under what it is by, above it where there is no room below,
kept inside the window and no taller than the room there is, and placed again as that moves, the page scrolls or the
box grows, until its `stop()`. It is Floating UI's, as the window's popovers (`ctx.window.popover`) are placed.

It is one stylesheet of its own, `styles.css`, imported as a string (`import STYLES from './styles.css?inline'`, which
the template's Vite build makes) and returned as its page part's `styles`; its `.vue` files have no `<style>` blocks,
which would be a stylesheet the page never loads. The page's class names are one namespace (0426 §3), so:

- every class a component draws, but the common ones, starts with its id and `-` (`sidebar-header`;
  `acme-wordcount-total` for `acme.wordcount`);
- every selector in its `styles` names one of its own classes (`.acme-wordcount-panel button`, never a bare `button {}`,
  `.ProseMirror p` or a common class alone).

`checkComponent` checks both, on what was built: the classes its page half draws (Vue's compiled templates: what the
bundle gives Vue's own functions, so a library bundled into it keeps its own names), and the selectors of the `styles`
its page part returns, started with the fakes. A class name made as it runs is checked by its start alone. And the
other way, the app's own stylesheet styles, and its own templates draw, no class with a component's prefix (a test in
the client keeps it so).

What you draw in a document's text (an `editor.plugins` decoration, a mark in the margin, what is shown at the cursor)
is styled the same way, by your classes. The editor's own classes are `editor-…` (its text `editor-prose`, a source
file's lines `editor-lines`, the title `editor-title`): yours may name them beside one of your own
(`.editor-prose .acme-wordcount-mark`), never alone. A plugin that shows a place of its own for something dragged over
the text (as Pandoc's columns show a line beside a block) takes the drag there: its `handleDOMEvents.dragover` calls
`preventDefault()` and returns true, and the editor's own marker of where a drop lands is not shown over it
([0521](../decisions/0521-where-a-drop-lands.md)). A document surface of yours that puts a bar in the band over the
text (its frame's `top()`) keeps clear of the pane's Back and Forward by `--format-bar-start`, which the band sets, as
Kuraa's editor does.

### Export styles it brings

How a document looks when it is exported (its fonts, size, spacing, page, a Typst or Word template: [Rendering](Rendering.md))
is an export style, data like a theme ([0471](../decisions/0471-export-styles.md)). A component brings some by naming
folders of its package in its manifest, each a style as a workspace keeps one in `.kuraa/styles/` (its `style.yml` and
the files it brings), the folder named as the style is:

```json
"kuraa": { "id": "acme.house", "label": "Acme House", "exportStyles": ["./styles/memo", "./styles/report"], "requires": { "kuraa.export-style": "1.0" } }
```

Export offers them under the component's name; one chosen, made the default or changed is copied into the
workspace, checked as a style file is (only the kinds of file a style brings, at most 64 files and 32 MB), and is the
workspace's from then on: a new version of the component changes no workspace's copy. A host part reads them with
`ctx.exportStyles()` (`kuraa.host` 6.2).

## The workspace's conventions

What two components must do alike, or one workspace breaks, is Kuraa's own code, given to both parts by
`@kuraa-writer/feature-kit/workspace` ([decision 0426](../decisions/0426-every-component-sealed.md), H2), never
copied into a component. The page and the host give their own copy, as they do the kit's other entries. Pure
functions over data, so a test runs them as they are, with no fake:

| What | Members |
|---|---|
| Names and paths | `slugify`, `pathForTitle`, `folderName`, `untitledName`; a document's own files (`filesFolderOf`, `isOwnFileName`); a path written in a document (`relativeTarget`, `workspacePath`); its text put in another's place, its own files with it (`broughtText`, host-kit's) |
| The bibliography | `isFormerLibraryChoice` (what `.kuraa/references.json` held before it was the workspace's bibliography, read as none yet); its path is `WORKSPACE_BIBLIOGRAPHY`, from host-kit and page-kit |
| The header's fields | `KURAA_FIELD_PREFIX`, `kuraaField`, `formerFieldName`, `fieldNames`, `fieldIn`, `writingFields` |
| A document's id and links to it | `DOC_SCHEME`, `DOCUMENT_ID`, `documentIdOf`, `documentLinkOf` |
| Imports and linkers | `IMPORTED_FROM`, `isImportPath`, `importOf`; `linkerOf`, `linkerFields`, `UNLINKED`, `whose`, `byView` |
| The order of files | `buildTree` (a folder's own text, drafts, `.kuraa-order`'s order), `arranged`, `inOrder`, `draftNames`, `shownName`, `byShownName`, `placeName`, `nudgeName` |
| The app's own files | `isAppPath` (the workspace's `.kuraa` folder and what is in it, `APP_FOLDER`, `inAppFolder`; files about their folder, named `.kuraa-`, `isAppName`), `KEEP_FILE` (a new folder's `.gitkeep`, which no list shows); 6.1, [decision 0619](../decisions/0619-the-apps-own-files-said-once.md) |
| Words | `proseWords`, `liveWords`, `targetOf`, `wordChange` |
| A quoted passage | `findQuote`, `readable`, `readableOf`, `readableQuote` |
| Text merged | `mergeLines`, `diff3`, `hunksBy`, `countMarkers` |
| Images | `IMAGE_MIME`, `MAX_IMAGE_BYTES`, `sniffImage` |

A format's own needs (parsing, merging by words, widths) are in `@kuraa-writer/format-kit` (`kuraa.format` 4.x,
[decision 0428](../decisions/0428-format-4-a-formats-meaning-the-editors-look.md)), its editor module in a kit of its
own, `@kuraa-writer/prosemirror-kit` (`kuraa.prosemirror` 1.x, [decision
0434](../decisions/0434-feature-kit-split-by-part-old-majors-served.md)):

| Entry | Holds | Imported by |
|---|---|---|
| `@kuraa-writer/format-kit` | the type and what it is made of (`DocumentType`, `ShownType`, `DocumentHeader`, `DocumentSemantics`, `HeaderField`, …), `defineFormat`, the page half's neutral members (`languages`, `source`, `styles`), a shown type's `view`, the block renderer (`kuraa.block`), and the kernel's functions a format needs | host and page halves (it imports `prosemirror-model` alone) |
| `@kuraa-writer/prosemirror-kit` | the editor module: `FormatEditor` (plugins, node views, the looks of its nodes as `views`, commands, the formatting bar's buttons, each a few characters or an icon, Lucide's since 1.1, help), `EditorContext` (with `service(name)`, a service by name as a feature asks one: citing is the Library's `library.citing`), `DELIBERATE_EDIT` | page halves |
| `@kuraa-writer/format-kit/host` | a shown type's service in the host (`FormatService`: routes under `/api/formats/<type>/…`, downloads, what it acknowledges) | host halves |

A format is a component of two halves, each made with `defineFormat`: its host half gives the type (and, for a shown
type the host does more for, its `service`); its page half gives the type and what it does in the page: its editor
module (`editor`) or a shown type's `view`, the languages it highlights in (`languages`),
the Source view's look (`source`) and its `styles`, which are on the page while the format is in use. Its `styles`
style everything it draws, its node views, its plugins' decorations, its schema's `toDOM` and a shown type's view alike,
by classes prefixed with its component's id as any component's (`format-pandoc-citation`, `format-pdf-page`); where a
rule is the document's as a whole, a plugin of its editor module may class the editor's view of its documents
(format-pandoc's `format-pandoc-doc`). A library's own stylesheet goes under its class too (format-pdf's copy of pdf.js's,
every selector under `.format-pdf-view`). The title, the
header kept out of the page and the open document's header are the editor's, made from the type's `header`: a format
draws none of them. Nor does it draw the form Settings › Document has for its header: that is the app's for every
format, of the fields the type's header gives (`header.fields`, `header.required`) and in its words (`header.words`). A format built on Pandoc's Markdown builds on format-pandoc's contract
(`@kuraa-writer/format-pandoc/contract`, its type: `createPandocType`; `/editor-contract`, its editor module:
`createPandocEditor`), naming `format-pandoc.extension` in `uses`, as R Markdown does. Its Source
view's look it has from format-pandoc's page service, which format-pandoc's page half offers (`services`):
`ctx.service(PANDOC_PAGE)` (`format-pandoc.page`, named in `uses`) in its `source`, whose context
gives the services formats offer each other.

A component adds a **kind of callout** at format-pandoc's contribution point `format-pandoc.callouts` 1.1
([decision 0906](../decisions/0906-callout-kinds-components-add.md)), from its page part (for the editor) and its host
part (for Kuraa's renders), naming the point in `uses`:

```ts
import { CALLOUT_KINDS } from '@kuraa-writer/format-pandoc/contract';

const KINDS = { kinds: [{ name: 'claude', label: 'Claude', colour: '#c15f3c', icon: [['circle', { cx: 12, cy: 12, r: 9 }]] }] };
contribute(CALLOUT_KINDS, KINDS);
```

A kind is data, checked and never run: its `name` is its class (`::: {.callout-claude}`) and the word that makes one
(`::: claude` and Enter): lowercase letters, digits and hyphens, not one of Quarto's five (note, tip, warning, caution,
important), which cannot be changed, nor a word `:::` makes already (theorem, proof…). Its `label` is its head where the
box has no title, and its name among the formatting bar's **Box** choices, after Quarto's (`labels`, optional, the same in other languages, `{ fr: 'À retenir' }`, for a document in
one of them, since `format-pandoc.callouts` 1.1); its `colour` one of the
theme's (`gray`, `brown`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`, `red`: it follows a light or dark theme)
or a hex colour; its `icon`, optional, Lucide's form (`IconNode`: shapes and their geometry alone; else a speech bubble).
One that will not do is left out, said in the console (the editor) or the render's log, with why; a name two components
give is the first's. A document naming a kind no component here adds still opens: a box in grey named by its class,
its text and its Markdown as written. Quarto and Pandoc outside Kuraa know only their five, and show any other as a
plain div. A format runs no part of its own, so the core gathers the contributions to a format's own points for it:
the page hands them to its editor module (`EditorContext.contributions`, `kuraa.prosemirror` 1.8, from the formats'
service's `contributions`, `kuraa.formats` 2.1), the host to what renders its documents (`RendererContext.contributions`,
`kuraa.run.renderers` 1.1). Since format 4.0 a format's
manifest requires `kuraa.format` 4.0, and its peer is `@kuraa-writer/format-kit` `>=5.0.0`; one with an editor module
requires `kuraa.prosemirror` 1.0 too, its peer `@kuraa-writer/prosemirror-kit` `>=1.0.0`.

A document type says what its documents mean, for whatever reads documents of any type without knowing its nodes: its
`semantics` (which nodes are headings and a heading's own identifier, `headingId`; links, links to documents, a link
written over words and its address, `link`; images, footnotes, code and its runs, line breaks; and how to make a
heading, a paragraph, a link to a document, words linked by a path or an address, `make.link`, or a link to put over
words already there, `make.linkMark`, in its schema: the links component reads a type's links by these alone), one
`header` (its fields in the text,
its `title`, the `block` that holds it in the document, and what its `fields` mean), `lines` for a type whose documents
are lines, `interchange` (its text in forms other programs read, by name: `pandoc`, Pandoc's Markdown, for compiling,
rendering and publishing; `kuraa.format` 4.13, in place of `toPandoc`, still read as it), and `mergeVersion` where
its merge changes and its schema does not. Kuraa's own components read these, not Pandoc's node names: a type without
them has no outline, links, notes or chunks to them, and is not compiled into a book, rendered by Pandoc or published.
(`outline`, `links`, `title`, `markdown` and the editor's hints on the type went in 4.0.) A
renderer says what it reads besides its file extensions (`reads: ['pandoc']`, `kuraa.run.renderers` 1.0): any document whose
type gives a form it reads (its `interchange`) and runs no code. It puts a document's comments and the author's name
into what it makes for the formats it says (`takesComments`; `takesAuthor`, 1.3), given each with the render; one that
doesn't, makes its files without. Where the host runs no WebAssembly itself (an iPhone's), a renderer's programs
run in the app's render page, handed each render's files: its `page` says which programs it has for the page and
gives the files the page loads them from, which the hub serves it.

## The page part's context

`ctx` is the same for every page part. Its base (who, its settings, its routes, notices, the services it names, the
device's budget) is `kuraa.page`'s; its files, its window and its drags are each a point of its own, which your manifest
names where your part uses them (`"requires": { "kuraa.page": "6.0", "kuraa.page.files": "1.0", "kuraa.page.window":
"1.0" }`): each of their members refuses, saying so, where it does not, and `check` says which your code uses.

A component that brings a feature by its host part and block renderers by its page part (DAGitty's) need not require
`kuraa.page`: its page part is then its renderers alone, and a page part it gives besides (`definePage`) is not used
([0475](../decisions/0475-a-dagitty-block-edited-from-its-drawing.md) §5).

- `ctx.files` (`kuraa.page.files`): the workspace's files (list, open, create, move, delete, place, their marks), each
  write gated by `may`; one still being made opened at once, its title shown and its text typed until it is there (`openWhenMade`, 1.7,
  [1016](../decisions/1016-the-ways-of-opening-one-list.md), [1036](../decisions/1036-the-iphones-page-kept-as-its-host-starts-again.md)); files from the computer added to a folder as they are, as a drop on the file list adds them
  (`add`, 1.2: Import's for what it makes no documents of, [0571](../decisions/0571-import-adds-any-file-and-create-in-plus.md)); told of a change
  (`onChange`), with the file where one alone changed as its document is edited (1.4, [0835](../decisions/0835-a-title-typed-told-of-its-file-alone.md)); and a file dragged within the page, made with the page's one copy of what drags (`dragFile(element, path)`,
  `dropTarget(element, { accepts, over, drop })`), so that the panes and the editor take it as they take the file
  tree's; and `of(path)`, the files as a document reaches them (its bibliography's text, its images shown, an image
  pasted into it kept beside it, who made a commit), until you `close()` it. What was dropped from the computer
  (`droppedItems`, `droppedFiles`) is this point's too. `folderIcon(folder)` and `setFolderIcon(folder, icon)` (1.13,
  [1131](../decisions/1131-ten-more-open-questions-built-or-closed.md)): a folder's own icon, which a view of files draws with `DocIcon`, as a document's.
- `ctx.drag`: dragging and dropping, with the page's one copy of what drags (never a drag-and-drop library of your
  own: its drags would not meet the page's, nor the phone's touch drags). It is a point of its own, `kuraa.drag`, as
  its shapes are a drag-and-drop library's (Pragmatic drag and drop's), whose break would otherwise take all of
  `kuraa.page` to a new major: name it in your manifest (`"requires": { "kuraa.drag": "1.0" }`), or each of its
  members refuses, saying so. A file dragged with `ctx.files` needs no `kuraa.drag`. `item(element, { data, file })` makes an
  element something to drag: your own `data`, which only your own targets read, and a workspace `file`, which the
  panes, the editor and the file tree take as they take the tree's rows. `target(element, { accepts, hitbox, outside,
  sticky, over, drop })` makes one take drags, told where a drop would land as the pointer moves (`over`) and of the
  drop: by its nearer edge (`hitbox: 'vertical'` or `'horizontal'`), or by a tree's instruction (`{ tree: { indent,
  level, mode } }`: above, below, into, out of its folder); with `outside: true` it takes files and folders from the
  computer too, given at the drop as `items` (walk them with `droppedFiles`). Of targets one inside another, only the
  innermost that takes a drag is told. `scroll(element)` scrolls a list while something is dragged near its edges;
  `onDrag(fn)` tells you as a drag begins, moves and ends, to show what is being dragged. Each stops by itself as your
  part stops. In tests, `fakePageContext`'s `dragOnto(target, from, { where })` plays a drag, where it lands said by
  the test. What does something with files wherever they are shown (a keyword given to them) says so as an item,
  `onFiles: { takes(path), drop(paths) }`, and a target that shows files says which, `files()`: the page brings the two
  together and marks the target, whose own `over` and `drop` are not told (1.2, [1131](../decisions/1131-ten-more-open-questions-built-or-closed.md)).
- `ctx.window` (`kuraa.page.window`): the window's primitives (a menu, a popover, a dialog, a choice, confirm and ask)
  and opening its surfaces; the ways a document can be opened in the window as it is, for a menu of them
  (`waysToOpen()`, 1.3); a new workspace made in Kuraa's own dialog, with your name for it suggested
  (`newWorkspace(name)`, where `mayMakeWorkspace()`, 1.4: it gives your own routes there, and `open()`); and what an editor of yours needs: `overEditor(element, view)` (the layer over it where
  find's bar goes; with `open`'s `editor`, ProseMirror's view, so `kuraa.prosemirror` 1.2's: name it too),
  `openLink(href, from)` (a link followed as ⌘-click does), `editorCommands()` (every component's `editor`
  commands, by feature and id, with their keys), and `modalOpen()` (a dialog open over the page: keys are not yours
  then).
- `ctx.provider(slot)`: the component that fills a slot (below), as the one you use (citing, say), where your manifest
  names the slot's point in `requires` (`shell.citing` 1.0 for citing); one that fails gives nothing for that call.
- `ctx.route(DEF, …)`: one of its host part's routes, typed (below).
- `ctx.settings`, `ctx.notify`, `ctx.person`, `ctx.status`, `ctx.service(id)` (another component's service, or the
  core's: `kuraa.documents`, `kuraa.sync-state`, `kuraa.rooms`, `kuraa.formats`, `kuraa.blocks`,
  `kuraa.code`, …; the editor's `editor.embed`; each named in `uses`), `ctx.platform(name)` (the device's: `spelling`, `speech`, …), `ctx.moment`,
  `ctx.explain`.

`kuraa.sync-state` says how the open workspace syncs, as facts: for each other device and online copy, up to date,
behind or failing, and why (`now()`, and `onChange` as it changes). The warning beside the workspace's name reads it,
and so may any surface of yours.

`kuraa.rooms` opens a document live: its room, as every editor of it edits it (`open(path)`, `ready`, `standing()`,
who is here, a component's `state(feature)`, a word the host says to the room for a service (`onWord`, 2.1: heard by whoever has the room), `fileText()`, whether the person may change it (`mayChange()`, and
`onMayChange` as the workspace's rules change), being told it was replaced or its file went elsewhere, `close()`);
opened with `{ tab }`, the document tab it is drawn in, it is held by that tab's pane, whose bars say how it stands. `opens(path)` says whether a document's room opens now (a file just made may not be listed yet). What was typed and never reached the host is carried in for you. Nothing of it is an editor's engine;
ProseMirror's binding is one adapter over it (`room.prosemirror({ schema })`: its plugins, undo and redo, `isRemote`,
`snapshot`; ProseMirror's shape, so `kuraa.prosemirror` 1.2's, with `@kuraa-writer/prosemirror-kit`'s
`ProseMirrorRoom`: name both points), so a ProseMirror editor of yours edits the same room as everyone else. It needs `workspace.live` in
`may`: whoever opens a room sees the document and every component's state in it, and changes it as the person may.

An editor of yours has the rest of what Kuraa's own editor uses the same way. `kuraa.formats` gives a document type's
editor module (`editor(type)`: its keys, cues, the looks of its nodes; none where the person turned it off;
`kuraa.prosemirror` 1.2's, as ProseMirror's shape), a format's page half (`format(type)`: its languages, Source view's look and styles, whether or not
its editing is on), a document type by its id (`type(id)`: for text that is no file), the languages formats give to highlight in, and `onChange` as any of them changes. `kuraa.blocks` gives the blocks block renderers draw (Mermaid, say):
which renderer `claims` a fenced block (and whether it `edits` it), the block drawn as the person sees it (checked before you have it), one `keep`
for renders, and `onChange` as the theme or the renderers change; 1.1 adds what a renderer `needs` downloaded first
(`needs(claim)`, each with why it can't be here) and fetching it (`fetch(claim)`), and the block changed in its drawing
(`edit(claim, el, text, width, change)`: the renderer's editor in `el`, each change given back as the block's new text,
`update(text)` as the text changes elsewhere, `destroy()`). Running code's `code.runner` (`@kuraa-writer/code/contract`) gives a
document's runner (`runner(room)`): you tell it the chunks you find (`setChunks`), ask how each stands (`stands(pos)`),
run them, and draw each through the component that draws chunks (`drawer()`); `lateRunner` holds them, drawn and
running nothing, until Running code is in use. What the host runs and where is the core's `kuraa.running`, which
Running code asks. The runner's types are in Running code's contract; `kuraa.code` 2 (`KURAA_CODE_2`) is the open
document's session alone, and a component naming `kuraa.code` 1 still has its `runner(room)` and `drawChunks`, asked of
Running code ([1000](../decisions/1000-what-the-review-of-21-december-found.md) M2).

A surface that draws documents contributes to `shell.document-surface` (`opens(type)` says which; none, every one) and
is given, as it draws one in a tab, the tab's frame (`DocumentTabFrame`): the document's path and type,
where the person was in it (`place()`, yours to `keep(place)` as JSON), whether its pane is the one worked in, its
Source view and the formatting bar (`onChange` as they change), `known` once the components in use are said, the band
over the text (`top()`) and the pane's foot (`foot()`). Once the document is open you give it back
(`opened(document)`, an `OpenDocument`: its path, type, header, text and selection in its source text's positions, what
to reveal, its commands, the whole text replaced (`replaceText`) or, from `shell.document-surface` 1.1, part of it
(`replaceRange(from, to, text)`, below), and `view()`, ProseMirror's view, null where your surface is not ProseMirror's:
`kuraa.prosemirror` 1.2's, so a surface giving it and a reader asking it name that point), and the shell, the surfaces
about the document and the ⋯ menu read it from there (`SurfaceDocument.opened()`, `DocumentMenuContext.opened()`; a
component naming the `OpenDocument` type, or any of the frame's, names `shell.document-surface`). ProseMirror's view
reaches a surface and the ⋯ menu as it reaches the shell, `kuraa.prosemirror` 1.2's wherever it is read: a surface's
frame over an editor (`frame.editor`, that editor's), the open document's beside it (`frame.document.view()`) and the
⋯ menu's (`view()`), the last two as `opened()?.view()` gives it; a component reading any of them names `kuraa.prosemirror` 1.2 and
depends on `@kuraa-writer/prosemirror-kit`, and `check` says where one does not; the page refuses it, saying so, to one
that does not (as `overEditor`, a room's `prosemirror` and `kuraa.formats`' `editor`). A surface or a menu that does without
the view names `shell.surfaces` or `shell.menus` alone, and a ProseMirror major leaves it as it is. What the person may do is the room's (`mayChange()`). A past version of the document
(or an outside edit's copy) is drawn by the same surface in its place, where it offers `version(element, version)`:
the shell gives it the version's text and commit, the document's text now, and going back and restoring, which stay
the shell's.

A component that changes part of the open document (a word put right, a paragraph rewritten by an assistant) calls
`replaceInDocument(doc, from, to, text)` (page-kit, `shell.document-surface` 1.1): `from` and `to` are positions in its
source text, as `selection()` and `text()` count them, and the change is the person's edit, which Undo takes back. It
asks the surface's `replaceRange`, or, for a surface made before it, reads the text and replaces it in the same step. Do
not read `text()`, wait for something, and give back `replaceText()`: whatever someone else wrote in the meantime would be
undone. Read the range, ask, and replace it once the answer is in; positions not within the text throw a `RangeError`, and
`false` says the document is not ready. An edit made with something outside the text (a file deleted: `files.delete`
answers what puts it back) carries prosemirror-kit's `UNDO_WITH`, so that one Undo takes back both ([1109](../decisions/1109-ten-more-open-questions-answered.md)). A surface of your own gives `replaceRange` where it can
([decision 0907](../decisions/0907-part-of-a-document-replaced-and-replies-streamed.md)). Kuraa's own editor is the first such surface, a sealed component like any other (its look, words and
settings its own; [decision 0423](../decisions/0423-the-editor-a-component-its-contract-apart.md), step 5), started before
the host has said which components are in use (`definePage(…, { navigation: true })`), so a document reopened over a
reload is drawn at once. With no surface in use for a document (the editor turned off), its tab says so, with *Open
elsewhere* and the way to Settings › Components; the only one cannot be turned off
([decision 0423](../decisions/0423-the-editor-a-component-its-contract-apart.md)).

A git site, where a personal backup is kept, is a contribution to the core's `kuraa.git-sites` from a host part: what
people call it, an example address, help, the credential it signs in with (one per site), and what makes a repository
there for a new workspace (`make`). Every one is a git remote: the core does the copying, and the backups are the
person's settings. Its page part draws them with the page's service `kuraa.backups` (`now`, `onChange`, `add`,
`remove`), and `mountCredential(element, name)` puts the core's own credential row in its panel, so the token is never
typed into the component's code. `@kuraa-writer/sync-git` is the example ([decision 0422](../decisions/0422-the-personal-backup-a-persons-feature.md)).

## Brokers and providers

A **broker** is the component, or the core, that owns a **provider contract**: a contribution point whose contributions
it passes on to other components, through a service point (or a frame) of its own. It gathers the components that
contribute, its **providers**, and its **consumers** use what it passes on without knowing which provider gave it: an
abstraction over its providers. The providers need not do the same thing: Zotero and a CSL file are different sources,
and a person who wants their CSL references gets nothing from Zotero, but the Library view reads both from
`references.libraries` alike. Nor need they be few: every command in `shell.menus` reaches the palette and the menus
through `kuraa.page.window`, so the shell is a broker of commands too. A contribution point whose owner keeps what it
gathers to itself (`shell.settings`, `editor.footer`, `files.rows`) is not a provider contract.
References is a broker, Zotero a references provider, the Library view and the editor's @ consumers; read aloud a
broker of voices, Kokoro and Cloud voices its providers; Devices a broker of kinds of device, reMarkable
(`device-remarkable`) its provider; Sites a broker of kinds of site, Ghost (`site-ghost`) its provider. To add another
source of references, make a provider (contribute to the broker's point) rather than a feature of its own: it is listed,
chosen and cited as every other is. Whether a job has a broker is decided job by job
([0418](../decisions/0418-the-core-the-shell-and-surfaces.md) §9).

A broker and its providers are features, and what they share is the person's, so they meet in their `person` parts
([decision 0427](../decisions/0427-run-kits-kinds-become-brokers-points.md)):

- **A person part is a point of its own**, `kuraa.host.person` 1.0: name it in your manifest (`"requires": {
  "kuraa.host.person": "1.0" }`), or the host leaves your `person` out, saying so in its log. So are credentials
  (`kuraa.host.credentials`) and downloads (`kuraa.host.downloads`), below: each declared without its point is left out,
  and `ctx.credential`, `ctx.onCredentialsChange` and `ctx.download` refuse, saying so.
- **What it gave the device is taken back once it is off**: a person's feature that gives the device something to keep
  (documents to the system's search, `platform.searchIndex`) declares `offForPerson(ctx)` beside `person`
  (`kuraa.host.person` 1.1). It is asked once the part has closed, as the person switches the feature off, and each
  time Kuraa starts with it off, so it must do nothing where all is taken back; one that throws is asked again at the
  next start. It is never asked as Kuraa only stops or is updated. Its `ctx` has `kept`, `log` and that service alone,
  which only takes out ([decision 1000](../decisions/1000-what-the-review-of-21-december-found.md), R7).
- **The provider** contributes from its person part, as a workspace part does: `person(ctx) { return { contributes:
  [contribute(BROKER_POINT, { … })] }; }`, its manifest naming the point (`requires`, so that it is off while its broker
  is).
- **The broker** reads them with `ctx.contributions(BROKER_POINT)` (the point in its `provides`), and is told by
  `ctx.onContributions` once every person part has started. It offers its one service from its person part:
  `return { services: [offer(BROKER_THINGS, { … })] }`, the token's id under its own and in its `provides`. Any part of a
  feature whose manifest names the service has it from `ctx.service(BROKER_THINGS)`, the broker's own workspace
  part among them; ask for it as you use it, since it is null where its person part does not run (a server).
- **A provider's functions are guarded**: one that throws is taken as giving nothing, its error in the log alone.
  Where the person must read why (a key refused, a model not fetched yet), the contract has the failure given as a
  value: read aloud's `say` gives `{ failed, status }`, made by `saying(fn)` from what `fn` throws.
- **A provider's credential is its own**: declared on its `defineHost`, read by its part with `ctx.credential(name)`,
  never seen by the broker; its manifest names `kuraa.host.credentials`. `serverDevice: true` on it lets a server device keep it too, said to be readable by whoever runs
  the server (a tablet's pairing); a server's owner turns that off by setting the component **Always off** for the people using it ([0950](../decisions/0950-who-uses-a-server-from-a-browser.md)).
- **What it fetches when first needed** (a model) is declared as `downloads: [{ id, label, description, version,
  downloadBytes, present, fetch, remove }]` on `defineHost`: listed on its feature's page in Settings › Components,
  fetched
  once per computer, and read and started by its parts with `ctx.download(id)` (`state()`, `fetch()`); its manifest
  names `kuraa.host.downloads`. A download the page loads (a script library) says which of its files are served
  (`served(file)`, 1.1: a path, or null), each then at `/downloads/<id>/<file>` on the host's own origin, so the
  page's content policy lets it run; a block renderer names it in `needs` (`kuraa.block` 1.2) and is given where it
  is (`downloads[id]`), as DAGitty's does ([0475](../decisions/0475-a-dagitty-block-edited-from-its-drawing.md)).
- **What a workspace part keeps for the person in this workspace** (consent given, links kept in step) is
  `ctx.kept(name, { yours: true })`: beside their keys (in a server device, in its folder), never in the workspace, null where the
  host keeps nobody's.
- **A document type the host has on** is the core's service `kuraa.document-types` (`ctx.service(DOCUMENT_TYPES_SERVICE)`,
  `type(id)`; the page's is `kuraa.formats`): a component that reads or writes a format's text uses the core's copy of that type rather than importing
  its format (Zotero's notes as Pandoc Markdown, [0426](../decisions/0426-every-component-sealed.md) H6).
- **What the core renders** is the core's service `kuraa.rendered` (`ctx.service(RENDERED_SERVICE)`): a document's
  latest PDF with its title and where it came from (`pdf(path)`), and the workspace as a PDF's origin names it
  (`workspace()`).

## Running code: a device's feature

What documents' code runs in, and what renders them, is given by features, each contributing to the core's point for
it, the core their broker ([decision 0427](../decisions/0427-run-kits-kinds-become-brokers-points.md) §6): a language
(`ENGINES`, `kuraa.run.engines`), a place code runs (`ENVIRONMENTS`, `kuraa.run.environments`), a toolchain downloaded
when needed (`TOOLS`, `kuraa.run.tools`), a renderer (`RENDERERS`, `kuraa.run.renderers`), each 1.0, the types and
points from `@kuraa-writer/run-kit`:

```js
import { contribute, defineHost } from '@kuraa-writer/host-kit';
import { ENGINES } from '@kuraa-writer/run-kit';

export default defineHost({ id: 'acme.julia', contributes: [contribute(ENGINES, julia)] });
```

Its manifest says `"scope": "device"` (what runs code is the computer's: each turns it on or off in Settings ›
Components' Device tab), `"brings": { "features": ["acme.julia"] }`, and requires each point it contributes to (`"kuraa.host": "6.0",
"kuraa.run.engines": "1.0"`); a contribution to a point its manifest does not name is passed over. Its host part has
nothing else (`acknowledges` aside): the host reads what it gives as it starts, from those on for the device. Whether
code runs at all stays the host's operator's (in Settings › Running code, and the flags `--engine`
and `--env`): with it on, every engine on for the device runs. Settings › Components lists it, on or off for this
device, and its page says what it gives.

What its owner may choose of it (an engine's base images, an environment's program) are its options, declared in its
manifest's `"options"` as a server's part declares its own ([A server's part](#a-servers-part): a JSON Schema of an
object, each a string, number, integer or boolean), and a list of words besides (`{ "type": "array", "items": { "type":
"string", "pattern": "…" } }`). The device's owner sets them on its page in Settings › Components, under This computer
(or in the topic it names, [below](#where-its-settings-are-settingstopic): Kuraa's own name `"running-code"`),
or where Kuraa starts, `--option <id>.<option>=<value>`, which wins; each is checked by its manifest, its defaults
filled in, and its engine or environment given them (its context's `options`, an environment's start's `options`). A
program it runs with the owner's rights is `"program": true`: given only where Kuraa starts, never from a page
([1000](../decisions/1000-what-the-review-of-21-december-found.md) M1). What a workspace asks (`.kuraa/run.json`) is never
an option: an image, a program is code, and its owner's alone.

A format may have options too ([1109](../decisions/1109-ten-more-open-questions-answered.md)), set on its page there the same way, or by `--option <its type's id>.<option>=<value>`:
its service reads them, as they are then, with its context's `options()` (`kuraa.format` 4.15).

A service that keeps files open writes one, and lets go of it, when another app is about to open it (its session's
`handOver`). A view of a picture offers spots and areas of it, for comments, by its places' `areas`. Both are of
`kuraa.format` 4.20 ([1152](../decisions/1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md)).

A workspace file it reads itself (a lock file, its package manifest) is read with `readWorkspaceFile` (or
`readWorkspaceFileSync`) from `@kuraa-writer/run-kit/node`, confined as the host confines every workspace path: never
outside the workspace, never in `.git`, never through a link. An engine's package manager writes its manifest with its
context's `write(path, text, message)` (`kuraa.run.engines` 1.2), which the host does in its turn and commits, crediting
whoever asked; on an older host, with `writeWorkspaceFile` (written whole, confined as a read is) and then `commit`.

## Slots: one at a time, chosen in Settings

Some points take one contribution at a time: the navigation region (`shell.surfaces`' `region: 'navigation'`), the
page's providers but the theme editor (`shell.popup-menus`, `shell.citing`, `shell.search`, `shell.open-link`,
`shell.folder-text`, `shell.new-document`; a choice kept as `popupMenus`, `citing`, `search`, `openLink`, `folderText`, `draftText`), and the host's
one-answer points (`kuraa.compile-folder`, `kuraa.send-back`, `kuraa.draft-text`, `kuraa.render-links`,
`kuraa.folder-text`; what compiles a folder is asked for it as it was at a version too, where a server publishes it, and is given
its files as they were then: `FilesAt`). Where more than one feature in use fills one, which one does is chosen in Settings: for the
workspace at the head of Settings › Components' Workspace tab (kept in its `.kuraa/features.json`, the same for everyone in it), for a device's own
(navigation, popup menus) at the head of its Device tab. Kuraa's own fills it where nothing is chosen, or what is chosen is
not in use; a slot only one feature fills offers no choice. Only the one chosen is asked: its `null` is the core's
own answer, not the next feature's turn. A folder's text is one choice for both halves: page and host ask the same
feature, chosen among those in use whose manifests name `shell.folder-text` or `kuraa.folder-text`, so a component
filling it fills both; a half the one used does not fill has no folder text.

## Settings

A feature's settings for a workspace are its entry in `.kuraa/features.json`, saved from its page by
`ctx.settings.save(…)`. Its host part declares what they are with a [Standard Schema](https://standardschema.dev),
`settings` on `defineHost`:

```ts
export default defineHost({
  id: 'acme.wordcount',
  settings: z.object({ target: z.number().int().positive().default(500) }),
  workspace(ctx) {
    const { target } = ctx.settings(); // typed, the default filled in
    ctx.onSettings((s) => …);
    return {};
  },
});
```

A save that does not match is refused, saying why; its parts get what the schema gives back. A `person` part has
`ctx.settings()` and `onSettings` too: its feature's settings for the person, kept with theirs on every computer of
theirs.

## Routes, typed

A route is defined once, shared by both parts, with a [Standard Schema](https://standardschema.dev) (zod, valibot,
arktype) for what is sent and what comes back:

```ts
// routes.ts
export const HELLO = defineRoute({ method: 'GET', path: 'hello', reply: z.object({ hello: z.string() }) });
// host.ts
workspace: () => ({ routes: [route(HELLO, () => ({ hello: 'from the host' }))] })
// client.ts
const { hello } = await ctx.route(HELLO);
```

The host checks what comes and what it answers. A failure comes back as one error shape (`RouteError`, with its code), whatever went
wrong, sent as the core's own routes send theirs: its words, its code, and the kind of what failed where the host knows
one (a full disk, a permission), which the app says in plain words; a 500 says the first line of what was thrown, with
no path of the host's, and the host's log has the rest. Bytes go as `BYTES`, and every call takes a `signal`.

A page half is served at an address made from what was loaded, not from its version alone: an update at the same version
(a repository's newer commit, a zip or folder given again) reaches the page all the same.

A reply that is made bit by bit (an answer written as it is thought, a long task's progress) can stream
(`kuraa.host` 6.5, `kuraa.page` 6.1): its reply is `streamOf(schema)`, its handler gives the chunks as an
`AsyncIterable` (an `async function*`), and the page reads them as they come:

```ts
// routes.ts
export const ASK = defineRoute({ method: 'POST', path: 'ask', body: z.object({ q: z.string() }), reply: streamOf(z.object({ text: z.string() })) });
// host.ts
route(ASK, async function* ({ body, signal }) { for await (const text of model.answer(body.q, { signal })) yield { text }; })
// client.ts
for await (const { text } of await ctx.route(ASK, { body: { q }, signal })) shown.value += text;
```

The host checks each chunk as it sends it. A failure before the first chunk rejects `ctx.route` as for any route; one
on the way is thrown from the loop, a `RouteError` as ever. Leaving the loop, or aborting the `signal`, stops the
stream, and the handler's `signal` is aborted. It streams on every device, a phone too, as the page reaches its host
the same way everywhere ([decision 0907](../decisions/0907-part-of-a-document-replaced-and-replies-streamed.md)).

What a part shows of the host and reads again (a list, its state while something is made, what changes as people
work) it reads through feature-ui's `useForHost` (since 0.5), in its component's `setup`, in whatever Vue app it mounts:
the page's one cache of answers, TanStack Query's, as the core's own parts read theirs.

```ts
import { useForHost } from '@kuraa-writer/feature-ui';
const list = useForHost(['acme', 'list', folder], () => ctx.route(LIST, { query: { folder } }), { pollMs: 5000 });
// list.value, list.error, list.asking; list.load() to ask again; list.set(answer) with what a change returned
```

Each answer is kept under the host the page shows and its key (your component's id first), so one asked of a workspace
no longer shown never lands on the one that is, and every part showing it reads one answer. It is never asked twice at
once: asked again meanwhile, it is asked once more after. `pollMs` asks again that often while something shows it and
the page is not hidden (or, given a function, as its last answer says); `keep` shows the last answer while what is asked
changes; `placeholder`, `freshMs`, `whenShown` and `enabled` say the rest. A list read a page at a time is
`useForHostPages(key, (start) => …, { first, next })`, `more()` for the next page. TanStack Query itself is the core's:
a component never imports it.

## What it may do

`may` lists what a feature changes, and each such member checks it where it runs:

| `may` | Gates |
|---|---|
| `workspace.edit` | host: `write`, `edit`; page: `files.place`; a format's service: `write` |
| `workspace.header` | host: `setHeader` |
| `workspace.create` | host: `create` (new files, never the core's own in `.kuraa/`: what is on, what runs), `convert`; page: `files.create` |
| `workspace.move` | host: `move`; page: `files.move` |
| `workspace.delete` | host: `write(path, null)`, `remove`, `replaceFolder`; page: `files.delete` |
| `workspace.live` | page: `kuraa.rooms`' `open` (a document live, every component's state in it) |
| `workspaces.styles` | host: `otherWorkspaces` (the export styles of the person's other workspaces on this computer, as each last committed them, and their own) |
| `workspaces.own` | host: `otherWorkspaces.ownFiles` (the files the component declares, in the person's other workspaces on this computer: coding's codebooks, 0798) |
| `workspaces.read` | host: `kuraa.workspaces`' `documents`, `read`, `words` (the person's workspaces on this device, from a person part) |
| `workspaces.edit` | host: `kuraa.workspaces`' `edit` |
| `you.styles` | host: `otherWorkspaces.keepYours`, `removeYours` (an export style kept as the person's own, or taken away) |
| `notify` | host: `notice`, and listening to the hub's notices (`kuraa.notices`, with the platform's `notify`); page: `notify`, and the platform's `notify` |
| `notifications.read` | page: `kuraa.page.notifications` (the person's notifications, of every workspace on the device and every component) |
| `network` | host: `ctx.fetch`, only to the hosts it declares (its manifest's `hosts`, its credentials'); a format's service: its downloads, listed only then |

`npx kuraa-component check` works out from the code which points (at which version) and which `may` entries a
component needs, and says where its manifest falls short; also where its code uses the platform's own `fetch` (or
Node's network modules) without `network`, which the host cannot check in its process.

A notice its host part says (`ctx.notice({ kind, title, … })`, what the person hears of while Kuraa is not in front) is
of a kind its manifest declares ([1113](../decisions/1113-notifications-kept-by-the-core-said-by-a-component.md) §4,
`kuraa.host` 6.11), so that the person has a switch for it:

```json
"may": ["notify"],
"notices": { "kinds": [{ "id": "acme.cloud.synced", "label": "A sync finished" }, { "id": "acme.cloud.full", "label": "Storage nearly full", "off": true }] }
```

A kind's id is its feature's id, or that, a dot and a word of its own; its `label` is what its switch is called; `off`
says it is off until the person turns it on. A notice of a kind the manifest does not declare is refused, as an entry
`may` leaves out is. The core has three of its own, which no component takes: `done` (a long render or run), `sync`
(sync trouble that lasts) and `update` (an update ready). A component whose manifest declares none may still say the four of before
(`comments`, `done`, `sync`, `update`) until Kuraa 0.42. A listener to the hub's notices is told what is new in the device's list (each notification raised, and each notice, which is one said once and not kept) with
its kind as declared (`declared`, `kuraa.notices` 1.1), and when what one told of is over (`over`, 1.2: a condition
no longer true, by the tag it was said with), to take away what the system shows of it. Sync trouble is a notice like
any other, said once it has lasted an hour; the event of its own it had (`sync`) is told no more. The person's switches are the core's to keep and to draw (one of their
settings; under Settings › Notifications, and on the declaring component's own page): a kind turned off is none at
all, so a listener is told none of it and the device's list has none. The page's `kuraa.page.notifications`
service's `here()` and `setHere(on)` (1.1) read and change whether the device interrupts its person at all: off, no
listener is told anything. The core's kind `needs` (what needs the person) is never asked
about and has no switch.

A notice is said once and forgotten. What the person should be able to come back to is a notification, raised into the
device's list (`ctx.notifications`, `kuraa.host` 6.11, under the same `may` and kinds):

```ts
// What happened, once: kept until the person dismisses it, thirty days at most. `at` is when it happened.
ctx.notifications.raise({ key: `reply/${reply.id}`, kind: 'acme.cloud.synced', at: reply.at, title: 'Ana replied to your comment', about: { path, anchor }, by: reply.by });
// What is true until it is not: raised while it is, withdrawn as it ends.
ctx.notifications.raise({ key: 'full', kind: 'acme.cloud.full', nature: 'condition', title: 'Storage nearly full' });
ctx.notifications.withdraw('full');
```

- **The key and the time are the fact.** The key comes from what it is about (a comment's id), and `at` from when that
  happened as the data says it (the comment's time), never from the moment the part worked it out: so each of the
  person's devices, working out the same notification, gives it the same key and time, and what they saw or dismissed
  on one is seen or dismissed on all. Raised again the same, nothing changes, so a part may raise what it works out
  each time it looks; raised with a later `at` under the same key (more comments on the document), it is news again.
  An event that is kept must say `at`; one older than thirty days is not kept. A key is its component's own, in the
  workspace its part is for: the same key in two workspaces is two.
- **A condition is true while its part says so**: out of the list as the part closes (the component turned off, the
  workspace closed), so a part raises what is true as it starts; raised again then, it is the one that was true
  before, and stays dismissed where the person dismissed it. `withdraw` says its fact is over: true again later, it
  is another. Give `at` (since when) where the data says it, so that a dismissal on one device holds on another;
  without it, a condition is true since this device first raised it.
- **`importance`**: `passing` is told once and not kept; `urgent`, for what only the person can answer or their work
  at risk, makes a condition take the bar over the page; unsaid, it is kept in the list and no more.
- **What is new is said by the system too**, where Kuraa is not in front, as a notice is: a part raises a
  notification or says a notice (`ctx.notice`, for what is said once and not kept), not both. What a part raises
  together about one document is said once, the newest's words (five comments a merge brings are five entries in
  the list and one line from the system): so raise what you have worked out in one go, the oldest first.
- **What it is about**: `about.path`, a document of the workspace, and `about.anchor`, a place in it. The
  list's row opens the document there where the place is given as a search match says one, `{ line, at, query,
  caseSensitive }` (the line from 1, where the words start in it, the words): they are found again in the document as
  it is then, so what was typed before them meanwhile does not matter.
- **Its buttons** (`actions: [{ id, label }]`, four at most) are drawn by the page and answered by the part:
  `ctx.notifications.onAction((key, action) => …)` is told the key it raised and the button's id. Pressing a button
  takes nothing away: the part withdraws the notification as its fact ends. What the listener throws is said to the
  person, in its words.
- **No component draws its own row.** The list (the Notifications component's, through `shell.notifications` and
  `kuraa.page.notifications`) draws each one's words and buttons, under the document it is about.
- In a test, the fake's `raised` holds what the part has raised and not withdrawn, and `pressAction(key, action)`
  presses a button; given the kinds the manifest declares (`noticeKinds`), the fake refuses another kind as the host
  does.

What a page part returns is checked as it starts, by page-kit's `checkedPagePart`, which the page, `check` and the fakes
all use: a part whose function is `async` (a part is returned at once, and what takes time is started from it), or
whose `contributes` is no list, could not start, said in the console; an entry of `contributes` that is no contribution
(`wide && contribute(…)` giving `false`), or a `shell.menus` command with no id, is left out and said beside the
component on the Components page, the rest of the part and every other component running as before. Its host half is
checked as it is loaded, `check` loading it the same way: a feature that is not what `defineHost` says (a member of the
wrong type), a companion suffix another feature loaded has, or features requiring each other's points so that none could
ever be on, and the component is listed with why and brings nothing, every workspace opening with the rest.

A key of the person's (an API key for a service) is a credential its host part declares (`credentials: [{ name,
label, check, hosts }]` on `defineHost`): entered on the feature's page in Settings › Components, kept with their
other keys, never in a workspace, and given to its parts by `ctx.credential(name)`, never to its page. Its manifest
names `kuraa.host.credentials` (`"requires": { "kuraa.host.credentials": "1.0" }`), or the host leaves the credential
out. Where what it reaches lives wherever its owner put it (a blog), its `user` says `address: true` (1.2,
[0873](../decisions/0873-a-site-linked-whole.md)): the name entered beside it is the address of what it reaches, read and
kept by the host (`account.address`, never the component's say), and its host is one the feature's `fetch` may reach
while the credential is kept, as if `hosts` named it. With `serverDevice:
true`, a person using Kuraa in a browser signed in to a server enters it in their server device there, which keeps it on the
server (its owner turns that off by setting the component **Always off** for the people using it). `revoke` (1.1) says, as a sentence, what to do where the credential was
made should it be in someone else's hands (*On example.org, delete the key Kuraa uses, and enter a new one.*): after a
lost device is blocked, Kuraa lists each credential the device had with its component's sentence, else one of its own.

What a component rests on, a library it brings or a program it runs, it names in `acknowledges` (each `{ name, licence,
url, about, group }`), shown in Settings › Acknowledgments while it is loaded: in its manifest, for any component, a
page part's too, or in its host half's code.

## Where it is on: scope

A feature's `scope` says where it is relevant, and to whom, and so who switches it on
([0592](../decisions/0592-components-say-where-they-are-relevant.md)). Ask: *if it is on for me and off for you, is
your copy of the workspace wrong or incomplete?*

- `"workspace"`, where it is: it changes how a workspace is organised, or what its documents hold for everyone (the
  fields documents carry, links by id, annotations kept beside documents, a codebook). Everyone in the workspace has
  it or nobody does; whoever may change the workspace's settings switches it.
- `"person"`, where nobody else would notice: a way of seeing or working with what is there (a view, a tool, a way of
  writing). Each person switches it for themselves, in every workspace and with none open: that switch is their
  default, and its page sets it otherwise for one workspace or on this device
  ([0657](../decisions/0657-a-persons-feature-set-otherwise-on-its-page.md)); a server keeping someone's identity may
  set it for them at first, or keep it on or off ([0699](../decisions/0699-what-a-server-sets-for-its-people.md)). Its host part may have a
  part for the open workspace (`workspace`: what it reads, its routes) and one for the person (`person`), but no
  `room` and no `companions`: what a workspace shares is the workspace's. It may have settings for a workspace too,
  where what it does keeps to something the workspace's (Running code's packages), though no workspace switches it.
  Off for someone, nothing of it runs for them where a host serves them alone, their computer's, their phone's or their
  server device's ([1000](../decisions/1000-what-the-review-of-21-december-found.md) R7): neither part, no route, no round,
  no contribution. A server's own host serves many people, and runs it for all.
- `"device"`, where it works with the device's hardware or system (a menu bar, haptics, a language code runs in): on
  for this device. Its host part, if any, only contributes to the core's points (`contributes`: for running code, or a
  listener to the hub's notices, `kuraa.notices`, as System notifications' is) and says what it rests on
  (`acknowledges`).
- `"server"`, where it runs in a server's own process, beside its hub, and nowhere else
  ([1001](../decisions/1001-a-server-takes-components.md)): on where whoever runs the server turns it on (`kuraa server
  components <id> on`, kept in the server's `settings.json`; else its `onByDefault`). Its host part has a part for the
  server alone (`server(ctx)`, requiring `kuraa.server`): [A server's part](#a-servers-part) says what it is given and
  what it may answer.

A manifest that says none is a person's feature, unless its host half has a `room` or `companions`, which make it the
workspace's. Say it anyway: it is the first thing a person is told about your component. `onByDefault` is the default
in each. A device's component that draws the page's menus (`shell.popup-menus`) and says no `onByDefault` is on at first
where the system draws each menu whole (`platform.popupMenus` 1.4: an iPhone), and off elsewhere
([1017](../decisions/1017-the-iphones-own-menus.md)).

## A server's part

A component may be a server's own ([1001](../decisions/1001-a-server-takes-components.md)): `"scope": "server"`, its host
part a part for the server alone, `defineHost({ id, server(ctx) { … } })`, requiring `kuraa.server`. It is made once in
the server's own process as it starts, where whoever runs the server has it on, and closed as it stops (`close()`);
never on a person's computer, phone or server device. Kuraa's own wake relay (`components/server-push`) and reports
inbox (`components/server-reports`) are two; the template's `src/host.ts` has one, commented.

Its context holds nothing of a workspace or a person:

- `ctx.kept`: a folder of its own under the server's data (`components/<id>/`), for whoever runs the server alone. What
  it keeps it writes there, as files, written whole.
- `ctx.options()`: its options, as whoever runs the server set them. Its manifest declares them, as a JSON Schema of an
  object, each option a string, number, integer or boolean, with a `description`, and where it has one a `default`,
  `enum`, `minimum`, `maximum`, `minLength`, `maxLength` or `pattern`; `required` names those it cannot start without:
  ```json
  "options": {
    "type": "object",
    "properties": {
      "keyFile": { "type": "string", "secret": "file", "description": "The service's key, a file" },
      "region": { "type": "string", "enum": ["eu", "us"], "default": "eu" }
    },
    "required": ["keyFile"]
  }
  ```
  They are set with `kuraa server components <id> <option>=<value>` and kept with the server's settings. A secret is
  never a value: `"secret": "file"` makes the option the path of a file holding it, which the part reads. Read them as
  you work, not once: they may change while the server runs. What does not fit the schema is left out and said in the
  server's log; a part whose required options are not set is not made, and the log says which to set.
- `ctx.log`, `ctx.every` (a round on a clock, as a workspace part's), `ctx.fetch` (only with `network` in `may`, to its
  `hosts`), and `ctx.address`, where the server's web side is (null where it has none).

What it answers:

- **Its web side, with no one signed in** (`routes`, the point `server.web`): `serverRoute(defineRoute({ method, path,
  … }), said, handle)`, a typed route as a feature's ([Routes, typed](#routes-typed)), at `/c/<its id>/<path>`. What it
  says beside: `why` it may be answered with no one signed in, in words for whoever runs the server (shown among the
  server's open paths); `pace`, how its tries are counted for each address (`page`, sixty a minute; `device`, sixty a
  minute; `upload`, twenty an hour); `anyOrigin`, where a page elsewhere may ask it (it reads no cookie, so gains it
  nothing); `maxBytes`, the most its body may be (256 KiB where unsaid); `stream`, its body given as it comes
  (`call.stream`, as `application/octet-stream`), never held whole; and (1.1) `atOnce: { each, all }`, how many of its
  requests are answered at once, from one network and from all. The server counts and refuses before your handler
  hears of a request, and gives it no cookie and no word of who asks. Only Kuraa's own may be at the top of the server's
  paths (`top`), where phones and devices already ask (`/push/`, `/reports`).
- **Its people's computers** (`requests`, the point `server.requests`): `serverRequest({ kind, who, body, reply, answer })`,
  asked over the server's own channel. `who` is who may ask (`owner`, `admin`, `account`: anyone with an account here,
  `anyone`); the server refuses the rest before your part hears of it, and gives `answer` who asks (their identity, name,
  role, whether they have an account here).

Each point is named in `requires` (or `uses`) and in `may` (`"may": ["server.web"]`), or the server answers none of its
routes or requests, and says why. Test it with the server fake (`fakeServer` in the test kit,
[Testing](#testing)): its routes and requests asked as the server would, its options as the test gives them.

## Its group: category

A feature's `category` says what it does for the writer, and so the group Settings › Components lists it under
in the tab of its level, You, Workspace or Device, each group a card of its own
([0585](../decisions/0585-components-listed-by-what-they-are.md), step 4;
[0610](../decisions/0610-components-list-in-cards-and-groups.md), [0614](../decisions/0614-components-in-tabs-by-level.md)).
It is one of a fixed list
(`FEATURE_CATEGORIES` in `@kuraa-writer/feature-kit`), so that every component, Kuraa's own or yours, lands in a group
people know:

| `category` | Listed under | Kuraa's own, for example |
| --- | --- | --- |
| `"writing"` | Writing | Composition mode, Find and replace, Word counts, Templates |
| `"organising"` | Organising | Corkboard and outline, Document sets, Links, Graph, Search |
| `"research"` | Research | The Library and its sources, Annotations, Coding |
| `"code"` | Code and rendering | Running code, R, Podman, Pandoc, Preview, Mermaid |
| `"reading-aloud"` | Reading aloud | Read aloud and its voices |
| `"in-and-out"` | Bringing in and sending out | Import, Export, Publish |
| `"devices"` | Tablets and copies | Tablets, reMarkable, Personal backup |
| `"system"` | The app itself (last, folded at first) | Sidebar, File tree, the theme editor; the Editor and the device's menus, in their own parts |

A feature that says none is listed under *Other*, before the app's own. A part of another feature (a source, a voice,
an import plan: one whose only required feature is another's) is listed with it, whatever its own says.

A feature people reach only through another says so with `listedWith`, that feature's id, of the same `scope`
([0667](../decisions/0667-library-sources-listed-with-the-library.md)): Library sources, the hub Zotero and a CSL JSON
file plug into, says `"listedWith": "library"`. It then has no row of its own: its parts are listed with that feature,
its settings and keys are on that feature's page under its own `label`, a link to its page opens that one's, and it is
switched with it (the person's choice for that feature, and its exceptions, are its own). Where that feature is not
there, it is listed as any other.

## Where its settings are: settingsTopic

A feature's settings (`shell.settings`) are on its page in Settings › Components. Where people would look for them by what
they are about, its manifest names a topic of Settings instead
([1009](../decisions/1009-components-settings-by-topic.md)): `"settingsTopic": "editor"` (how writing and its formatting
behave), `"notifications"` (what tells you something happened), `"connections"` (what of yours elsewhere Kuraa reaches: a
library, a tablet, a site) or `"running-code"` (what runs code, or renders, on a computer). Its panels are
then a card there, headed by the panel's `label`, with its keys and its options for this computer; one
that serves another feature of the topic and has only a key is a part of that feature's card. The card says which component it is from, and is on that component's page too
([1027](../decisions/1027-a-components-settings-on-its-page-too.md));
A panel for the open workspace alone (`place: 'open-workspace'`) is not in the topic, but in Settings › Workspace and on
the component's page ([1086](../decisions/1086-connections-a-line-each.md)).
`openSettings` at its page goes to the topic, and while it is off the topic has a line with its switch. The list is the core's (`SETTINGS_TOPICS` in `@kuraa-writer/feature-kit`): a topic a Kuraa does not know
leaves the settings on the page.

## Testing

`@kuraa-writer/component-test` checks a built component (`checkComponent`: its manifest, its imports against what is
shared, its class names, the versions its sources use), starts a real host with it (`startTestHost`),
and gives fakes for each context, so that a part can be tested without the app: `fakePageContext` (its
`settingsSchema` refusing a save as the host does, `syncState` for `kuraa.sync-state`, `rooms` for `kuraa.rooms`, made
with `fakeRooms` (its `say` says a word to a room), `services` for `kuraa.formats`, `kuraa.blocks`, `kuraa.code` and `kuraa.running`, made with `fakeFormats`,
`fakeBlocks`, `fakeCode` and `fakeRunning` (what was `asked`), for `kuraa.page.notifications`, made with `fakePageNotifications` (what was `done`), and its part's own services as its part offers them once started, read as the page reads them (one not under its id, or of another major than its manifest provides, refused); `texts` for `files.of`, `providers`, `editorCommands`, `modalOpen`, and the links
followed and layers over an editor recorded), `fakeHostContext` (its settings
as the feature's schema makes them, `yours` for what it keeps beside the person's keys), `fakePersonContext`
(`contributions` to its points, told by `setContributions`), both with `downloads` (fetched by nobody, recorded in
`fetchedDownloads`), `fakeRendered` for `kuraa.rendered`, `fakeWorkspaces` for `kuraa.workspaces` (its changes recorded in `edits`, told by `tell`), a surface's frame, the editor's view, a document tab's frame
and the open document (`fakeDocumentTabFrame`, `fakeOpenDocument`), `fakeServer` for a server's part (its routes and
requests asked as a server asks them, its options set as whoever runs it sets them), and `fakePlatform`.
The template's test uses them.

Kuraa's own components pass the same check as anyone's ([decision 0426](../decisions/0426-every-component-sealed.md)):
every package with a component's manifest is sealed, its imports kept by the lint to what is shared with every
component (another component only through its shared contract), and built by the template's `build.mjs` and checked by
`checkComponent` in `dev/tools/component-test/test/sealed.test.ts` (one `describe` each: `-t sidebar`). The client
styles and draws none of their classes. A new component is held to this from its first commit, with nothing to list.

## The contracts' versions

Each point has a `major.minor`. A minor adds (each member it adds is marked `@since` in the kit, and `check` reads
them); a major may break. Whether a Kuraa runs a component is for its points alone to say, from its manifest's
`requires`: a host refuses a component whose point it does not have at that major, or has only at an older minor
than the one named. A
kit's own version says only which points its types describe, so a component's `peerDependencies` name each kit from
the major it was written against, with no upper bound (`">=1.0.0"`, never `"^1.0.0"`), and `check` says so of a range
that has one ([decision 0434](../decisions/0434-feature-kit-split-by-part-old-majors-served.md) §3).

### A component built against an old major keeps working

Once the kits are published, a point's new major is an addition, not a replacement (§2 and §4 of the decision):

- **Its kit declares both majors.** The old declarations stay beside the new (`SHELL_TABS` and `SHELL_TABS_2`, `Tab`
  and `Tab2`), each old member tagged with its major (`@since shell.tabs 1.2`), and the kit's `SERVED`, beside
  `POINTS`, lists the old major at its last minor (`'shell.tabs': ['1.3']`). The old declarations leave the kit's types
  only at a planned major of the kit; the host goes on serving the old major after that.
- **The host and the page speak only the newest; a translation gives the old.** Each major comes with a translation from
  the one before, in the kit (`src/translate/`), written in the same merge. A component whose manifest names the old
  major is given its context and the services it asks for in the old shape, made from the new; what it contributes is
  wrapped into the new contract, with defaults where the new one wants more. Translations chain (1 → 2 → 3). It needs
  no change, and no rebuild.
- **A point split keeps what it moved.** Where a new major moves members to a point of their own (`kuraa.page` 6 left
  `ctx.drag` to `kuraa.drag` 1.0, `ctx.files` to `kuraa.page.files` 1.0 and `ctx.window` to `kuraa.page.window` 1.0;
  `kuraa.rooms` 2 and `kuraa.formats` 2 left their ProseMirror members to `kuraa.prosemirror` 1.2, and `shell.surfaces` 2
  and `shell.menus` 2 the editor's views (`frame.editor`, `frame.document.view()`, the ⋯ menu's `view()`); `kuraa.host` 6 left
  person parts, credentials and downloads to `kuraa.host.person`, `.credentials` and `.downloads` 1.0), a component
  naming the old major is given them as if its manifest named the new point too: a component built against
  `kuraa.page` 5 drags, lists files and opens dialogs as it did, one built against `kuraa.host` 5 has its person
  part, its credentials and its downloads, and a surface or a menu built against `shell.surfaces` 1 or `shell.menus` 1
  (`contribute(SHELL_SURFACES, …)`, `contribute(SHELL_MENUS, …)`) is read as 2's and given the view as before.
- **Your manifest decides.** Name the major you built against (`"shell.tabs": "1.2"`): a Kuraa serving it, newest or
  older, runs your component; one serving neither refuses it, saying what it offers. `check` reads your code against the
  major you name: it says where you use a member of a major your manifest does not name (an old `SHELL_TABS` while you
  require `shell.tabs 2.0`), and where you name a major Kuraa only serves now, so that your next build uses the newest.
- **A point split into points of its own is retired, and still served.** `shell.providers` 1, the six providers in one
  contribution, became a point each (`shell.search`, `shell.citing`, …); it is no longer offered, but a component naming
  `shell.providers` 1.0 still runs: what it gives (`contribute(SHELL_PROVIDERS, { search })`) is read as given to each
  provider's point, as if its manifest named them. `check` says to build against the new points.
- **A point split in part moves what left it.** `shell.tabs` 2 takes a folder's tab and a page alone, a document's
  surface now `shell.document-surface`'s: a component naming `shell.tabs` 1.0 still runs, its folder's tabs and pages
  read as `shell.tabs` 2's and its document tab (`contribute(SHELL_TABS, { shows: 'document', … })`) as a document
  surface, as if its manifest named `shell.document-surface` too.
- **The exceptions**, each announced in the release's notes and here: a capability removed for safety, and a change of
  meaning with no faithful translation, where the old component works with less and Settings says what it lacks.

Kuraa keeps a small component built against each kit's current major, its build committed and run against every
change ([Development](Development.md#checks)), so this is tested, not hoped.

### What a release refuses

Every push and every release compares each kit's declarations and points with the last release's (`pnpm compat`, the
decision's §7). It refuses, saying the kit, the declaration and how it no longer fits:

- **a point no longer served**, at its newest version or an older major it served: a component naming it would be
  refused;
- **what the host gives that an old component no longer fits**: a context, a service or an event whose new type is not
  assignable to the old (a member gone, a parameter now required or narrowed, a result narrowed the wrong way). The
  default for a kit's types, or `@given`. A method's parameters are held as a function's are, though TypeScript lets a
  method's through either way: `notify(text, kind?: 'info' | 'warn')` narrowed to `'info'` is a break;
- **what components give that an old one no longer satisfies**: a contribution, a provider contract, a theme or a
  language pack whose old type is not assignable to the new (a member a provider must now give). Every type an
  exported `ContributionPoint<…>` carries and every `define…`'s parameter is such a type, or `@contributed`. A new member a
  provider must give is optional, or it is a major;
- **a type or a run-time export gone**, or a function an old component calls changed so that its call no longer fits;
- **a manifest the last release took that may be refused now**: a name `may` took gone, a field gone or newly required,
  its values, pattern or bounds narrowed (the authors' JSON Schema of the manifest, kept beside the declarations, the old
  against the new), told and refused as feature-kit's.

And, published or not, **a member marked newer than its point**: a `@since <point> <major>.<minor>` above the version its
kit's table (`POINTS`) says, which `check` would ask a component to name where no Kuraa serves it. Raise the point's
minor with the member.

A break is let through only at a kit's major, for an old declaration whose point's old major is still served through
its translation. A component's own point taking a new major is refused whether its package is published or not: a new
point instead. Dropping a component's own point is let through, told and not refused, with what of its contract is
marked `@since` that point: it is its owner's to drop. Until a kit is first published, its breaks are told, not refused. The JSON Schemas of the manifest, a theme, a language pack and a workspace's
`features.json` are in `@kuraa-writer/component-test/schemas`.
