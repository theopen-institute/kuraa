# 0417 · Feature 5.0: a feature's parts by place, its contexts by what they may do

**Status: proposed (2026-12-05), for the owner to decide.** The second of the majors the component review of
4 December led to (its §2.1, §2.2 and §3.1; "Kuraa component review — 4 December 2026" in the field notes), after
[0403](0403-one-manifest-versioned-points.md) (the manifest and its points, built). Decided already, on 5 December:
the majors now, before the kits are published; Vue a required peer; the kits published as `@kuraa-writer/*` once this
is built. Revises [0146](0146-components-own-extension-points.md) (the core offering points of its own, not only
components), [0196](0196-components-from-elsewhere.md) §5 (what the core gives one component, now a point a feature
contributes to and a slot chosen in Settings) and [0369](0369-what-the-platform-offers.md) (the page's own menus
drawn through the platform's pop-up menus).

## Why

A feature is one point, `kuraa.feature`, now at 4.21. Everything a feature can be or use is a member of it, and three
things follow:

- **Every addition raises the one minor.** A menu item added to the menu bar makes a component that only draws a
  panel ask for a newer host, if it is rebuilt. Nothing can say "I use panels 1.0 and nothing else".
- **The contexts are grab-bags.** The page's `FeatureClientContext` has 49 members, and the navigation, layout,
  editor, panel, folder view, page and under-title contexts extend it with more. Some say the same thing twice:
  `files`, `showFolder`, `order`, `place` and `newFile` again on `NavigationContext`; `moveFile` and `deleteFile`
  beside the editor's `ui.openFile` and `ui.notify` and the context's own `openFile` and `notify`; `systemSpeech`,
  deprecated, beside `platform('speech')`; `host.documents` beside `service('kuraa.documents')`. A fake of it, for a
  component's own tests, would be as large as the app.
- **What a feature may do is not checked.** 0403 put `may` in the manifest. Only `workspace.edit` is read, and only
  for `edit`: `write`, `setHeader`, `move`, `create`, a page's `moveFile`, `deleteFile` and `newFile` are open to any
  feature.

Beside those, the review found:

- **Hooks with one implementor each, the first answer winning.** On the host: `compileFolder`, `newDocument`,
  `sendBack`, `draftText`, `renderLinks`, `outsideLinks` and `folderText` (§2.1 H9). On the page: `popupMenus`,
  `citing`, `search`, `openLink`, `folderText` and `themeEditor` (§2.2 P10).
- **Static, unused host services.** No host half sets `services`; features cooperate by reading each other's files
  (§2.1 H2).
- **A thin person part.** It has `kept`, but no `notice`, settings or credentials (§2.1 H3).
- **Untyped routes.** About 150 `as unknown as` casts, and two error shapes. There are no bytes, `signal` or path
  parameters, and a person route silently shadows a workspace route (§2.1 H6).
- **No UI primitives** beyond `askText` and `askConfirm`, so menus, popovers and dialogs are made again in six places
  (§2.2 P2).
- **No stylesheet contract**: four copies of `injectStyle` (§2.2 P3).
- **The PDF viewer reached by importing format-pdf's Vue file** (§2.2 P6).
- **Device-level features switched on for a whole workspace**: popup menus and haptics, the latter with a host half
  that only stands in (§2.2 P9).

Feature 5.0 is where these change, while every feature is Kuraa's own and nothing is published: the owner's rule that
backwards compatibility has very low value here.

## The proposal

### 1. The feature point split by place

`kuraa.feature` goes. In its place, one point for each half's base and one for each place a page half contributes
to, each with its own minor:

| Point | What it covers | From today's |
|---|---|---|
| `kuraa.host` 5.0 | A host half: its definition (data and parts), the base context every part gets, the workspace and person contexts, routes, events, services | `HostFeature`, `FeatureContext`, `PersonContext`, `FeatureSession` |
| `kuraa.page` 5.0 | A page half: its definition, the base context, the capability objects (`files`, `window`, `editors`), typed routes from the page | `ClientFeature`'s frame, `FeatureClientContext` |
| `kuraa.page.editor` 1.0 | Editor plugins, at-cursor, the margin | `editor`, `FeatureEditorContext` |
| `kuraa.page.shown` 1.0 | What is drawn over shown files (PDFs, images) | `shown`, `FeatureShownContext` |
| `kuraa.page.navigation` 1.0 | Sidebar views, folder views, pages, the layout | `views`, `folderViews`, `pages`, `layout` |
| `kuraa.page.panels` 1.0 | Panels, above and below the title, the document's foot | `panels`, `overTitle`, `underTitle`, `documentFooter` |
| `kuraa.page.menus` 1.0 | Commands (with where in the menu bar), the document's menu, a file's menu, file marks, help | `commands`, `helpGroup`, `help`, `documentMenu`, `fileMenu`, `marks` |
| `kuraa.page.settings` 1.0 | Settings panels: workspace, you, **this device** (new) | `settings` |
| `kuraa.page.providers` 1.0 | The slots one feature fills at a time (§5) | `popupMenus`, `citing`, `search`, `openLink`, `folderText`, `themeEditor` |

The places start at 1.0: they are new points, and their majors move on their own from now on. A component's
manifest names `kuraa.host` or `kuraa.page` and each place it uses; `kuraa-component check` works out which from
its code, as it does today. feature-kit's version goes to 5.0.0 at the release after this, by 0403's rule (a point
gone).

### 2. A host half: data, then parts

`defineFeature` takes data and parts, apart:

```ts
export default defineFeature({
  // Data: read without running anything.
  id: 'acme.wordcloud', label: 'Word cloud',
  types: [...], companions: [...], files: (settings) => [...], names: [...], room: {...}, deviceData: {...},
  settings: schema,          // new: what its settings are, checked
  credentials: [...],        // new: any feature may declare one (today only run components)
  contributes: [...],
  // Parts: made per open workspace, per person.
  workspace(ctx) { return { routes: [...], services: {...}, close() {} }; },
  person(ctx) { return { routes: [...], services: {...}, close() {} }; },
});
```

- `open` becomes `workspace`, and its session is routes, services and `close`, nothing else.
- **Every part's context starts from one base**:
  - `log`, `cacheDir` and `kept(name)` (JSON and bytes);
  - `budget`, `onBudget` and `onMemoryLow`;
  - `notice`, `tell` and `service`;
  - `contributions` and `onContributions`;
  - `settings` and `onSettings`;
  - `credential(name)`;
  - new: `every({ ms, due })`, `nudge()` and `serial()`, owned by the host and aware of the budget (§2.1 H7: the
    near-identical loops in library and devices, the seven private queues).

  The workspace context adds the workspace's own: reading, writing, history, the store, companions, events. The person
  context adds nothing of a workspace.
- **Services are made, not listed.** `services: { 'acme.wordcloud.shapes': (ctx) => impl }`, made per workspace or
  per person as the part is. Another feature gets one with `ctx.service('acme.wordcloud.shapes')`, only where its
  manifest names it (as the page does since 0403), and versioned. Today's static `services` field, set by nobody,
  goes. The run components' services (references, devices, voices, runs) stay as they are until the service kit's
  own record.
- `describe`, `workspaceFormat` (declared by nobody) and `folderText` leave the definition. `folderText` becomes a
  provider (§5). `migrate(from)` takes `workspaceFormat`'s place: what a feature does when its kept files' format is
  older than its own (search's `KEPT_FORMAT` today).

### 3. The core's one-implementor hooks become points it offers

Each hook a single feature fills today becomes a point offered by the core, with a feature contributing to it as to
any point (`contribute(COMPILE_FOLDER, impl)`). The core asks whichever is chosen (§5), not the first to answer:

| Point | Today's hook | Filled by |
|---|---|---|
| `kuraa.compile-folder` 1.0 | `FeatureSession.compileFolder` | compile |
| `kuraa.new-document` 1.0 | `newDocument` | links, sidebar, import-notion, import-obsidian (several: each adds its fields, in turn) |
| `kuraa.send-back` 1.0 | `sendBack` | annotations |
| `kuraa.draft-text` 1.0 | `draftText` | templates |
| `kuraa.render-links` 1.0 | `renderLinks` | links |
| `kuraa.outside-links` 1.0 | `outsideLinks` | devices, library, links (several: each its own links) |
| `kuraa.folder-text` 1.0 | `folderText` (both halves) | subdocuments, compile, corkboard, files |

Where several fill one today and all are asked (`newDocument`, `outsideLinks`), they still are. Where one answer is
taken, it is a provider slot (§5).

### 4. Typed routes, one error shape

```ts
const shapes = defineRoute({ method: 'GET', path: '/shapes/:name', query, reply });
// host: routes: [route(shapes, async ({ params, query, signal }) => …)]
// page: const r = await ctx.route(shapes, { params: { name } });   // typed, from the same definition
```

- Bodies and replies as **schemas**: any validator that speaks [Standard Schema](https://standardschema.dev)
  (zod, valibot, arktype). Kuraa's own use zod, already a host dependency. No validator becomes a shared module.
- **Bytes and streams** as bodies and replies. This replaces base64 in JSON (import's chunks) and the page's separate
  `fetch`.
- `signal` on every handler, and `:param` in paths.
- **One error shape**, `{ error: { code, message } }`, thrown from a handler as `routeError(code, message)` and
  arriving at the page as one error class. `fail`, `str` and `route`, copied into six files, go. So do the two shapes
  (`{ error }`, `{ message }`).
- A person route and a workspace route on the same path are refused when the feature loads, not left to shadow.

### 5. Provider slots, chosen in Settings

`kuraa.page.providers` and the host's one-answer points (`kuraa.compile-folder`, `kuraa.send-back`,
`kuraa.draft-text`, `kuraa.render-links`, `kuraa.folder-text`) are **slots**: one feature fills each at a time.
Today it is whichever feature in use comes first. In 5.0, it is the one chosen in Settings › Workspace (or Settings ›
This device, for a device's own: popup menus), with Kuraa's own the default. A slot with one candidate shows no
choice.

The slots: `popupMenus`, `citing`, `search`, `openLink`, `folderText`, `themeEditor`, `compileFolder`, `sendBack`,
`draftText`, `renderLinks`.

### 6. The page half by place

`ClientFeature` keeps `id`, `activate`, `contributes`, `services` and `onMoment`. Everything else moves into the place
it contributes to, each place its point (§1):

```ts
export default defineClientFeature({
  id: 'acme.wordcloud',
  panels: { panels: [...], underTitle: [...] },
  menus: { commands: [...], documentMenu: (ctx) => [...], help: [...] },
  settings: { workspace: {...}, device: {...} },
  providers: { search: {...} },
  styles: css,          // new: added and taken away with the feature
});
```

`styles` replaces the four copies of `injectStyle`, and the styles composition and read-aloud keep in the core's
style.css. A feature's styles are on the page while it is on and gone when it is turned off.

### 7. The page context: a small base, and capability objects

The base context is identity and what every place needs. Three objects carry the rest, each named in `may` where it
writes:

| Today | 5.0 |
|---|---|
| `person`, `people`, `status`, `you.get/set/onChanged`, `saveSettings` | base: `person`, `people`, `status`, `you`, `settings` (get, save, onChanged) |
| `request`, `fetch` | base: `route` (typed, §4); `request` kept for a route given by path |
| `notify`, `ui.notify` | base: `notify` |
| `platform`, `systemSpeech` | base: `platform` (`systemSpeech` goes) |
| `service`, `host.renders/tools/code/documents/publications` | base: `service` (`service('kuraa.documents')`; `host` goes, 0403 made them points) |
| `budget`, `onBudget`, `moment`, `explain`, `keyLabel`, `onMessage`, `onCredentialsChange`, `contributions`, `onContributions` | base, as they are |
| `files`, `onFilesChange`, `typeOf`, `order`, `folderText`, `elsewhere` | `ctx.files`: `list`, `onChange`, `typeOf`, `order`, `folderText`, `elsewhere` |
| `openFile`, `ui.openFile`, `openMatch` | `ctx.files.open(path, at?, { in })` and `ctx.files.openMatch` |
| `moveFile`, `deleteFile`, `newFile`, `place` | `ctx.files.move`, `delete`, `create`, `place`: gated by `may` |
| `filesChanged`, `marksChanged` | `ctx.files.changed()`, `ctx.files.marksChanged()` |
| `openPanel(id)`, `closePanel` | `ctx.window.openPanel(id, arg?)` (and `ctx.window.arg()` in the panel: §2.2 P5), `closePanel` |
| `showFolder`, `showPage`, `shownPage`, `openSettings` | `ctx.window.showFolder`, `showPage`, `shownPage`, `openSettings` |
| `setPageAlone`, `pageAlone`, `onPageAlone`, `commandList`, `onCommandListChange` | `ctx.window`, as they are |
| `ui.askText`, `ui.askConfirm`, `ui.chooseImages` | `ctx.window.ask`, `confirm`, `chooseImages` |
| new | `ctx.window.menu(at, items)`, `popover(at, mount)`, `dialog(mount)`, `choose(items)`: the System's pop-up menus where offered (0369), haptics with them (§2.2 P2) |
| `mountEditor`, `mountTextEditor` | `ctx.editors.mountEditor`, `mountTextEditor` |
| new | `ctx.editors.mountShown(el, { path } \| { bytes, name })`: the PDF viewer without importing format-pdf (§2.2 P6) |
| new | `ctx.files.dragFile(el, path)`, `ctx.files.dropTarget(el, fn)`: file drags without Pragmatic drag-and-drop's in-page data (§2.2 P7) |

The places' own contexts (navigation, layout, editor, panel, folder view, page, under the title) keep only what is
theirs: the folder a folder view shows, the editor's view, the panel's place. They stop repeating the base.

### 8. `may`, checked

Each write in a host context and each gated member of `ctx.files` checks the manifest's `may`. Where it is missing,
the call fails and says which entry the feature needs. The list:

| `may` | Gates |
|---|---|
| `workspace.edit` | host: `write`, `edit`; page: `files.place` |
| `workspace.header` | host: `setHeader` |
| `workspace.create` | host: `create`, `convert` into the workspace; page: `files.create` |
| `workspace.move` | host: `move`; page: `files.move` |
| `workspace.delete` | host: `write(path, null)`; page: `files.delete` |
| `notify` | host: `notice`; page: `notify` and the platform's `notify` |
| `network` | host: `fetch` to anywhere but the component's declared hosts (`credentials`' and a new `hosts` list) |

Kuraa's 52 manifests are given theirs by a script that reads what each calls, as 0403's were. `check` works out
`may` from the code as it works out the points.

### 9. Scope: device, person, workspace

The manifest says where a feature is switched on: `"scope": "workspace"` (the default, as today), `"person"` (on
for you in every workspace), or `"device"` (on for this device, in Settings › This device). A device or person
feature needs no host half. Popup menus, haptics and the menu bar become device features, and haptics' host half,
which only stands in, goes.

### 10. Fakes, for a component's own tests

`@kuraa/component-test` gets a fake of each context, against these shapes. This is the review's §4 step 6, which
comes after 5.0 so that it does not freeze 4.x:

- **`fakeHostContext`**: events emitted, notices and commits captured, the budget settable, the clock fake.
- **`fakePersonContext`.**
- **`fakePageContext`**: files in memory; `notify`, `window` and `menu` recorded; any `may` refused on request.
- **`fakePlatform`**: services recorded, each one removable to try "this device lacks it".

Each is a page of code or near it. One that cannot be is a sign its context is still too big. The template's test
uses them, and Kuraa's own components' tests may.

## What stays

- **The `mount(el, ctx)` boundary** of every page contribution. Vue is a required peer (the owner, 5 December), so
  feature-ui's components are Vue's. A feature may still draw with plain DOM inside its `mount`.
- **Contributions to points** (0146, 0403) and the manifest (0403), unchanged but for `scope` and the longer `may`
  list.
- **The person and workspace routes' paths**, and how the page reaches them.

## How it would be built

One major, in steps, each a merge. Nothing is published until the last, so `main` may carry a half-moved contract
between steps, with every feature moved in the step that changes its part. No compatibility layer
(merit over compatibility).

1. **The host half.** Data and parts, the base context (with `every`, `nudge`, `serial`, `kept`, `settings`,
   `credential`), services made per part, the hooks as core points (§3). All 37 host halves moved. `kuraa.host` 5.0
   in the table.
2. **Typed routes.** `defineRoute`, the one error shape, bytes and `signal`; every route and every page call to it
   moved. The duplicated helpers go.
3. **The page half by place.** The places and their points (§1, §6), `styles`, the context split (§7). All page
   halves moved. `kuraa.feature` leaves the table.
4. **Provider slots and scope.** The chooser in Settings (§5), Settings › This device, device and person features
   (§9).
5. **`may`, checked** (§8), with the manifests' lists written by script and `check` working them out.
6. **The window's primitives**: `menu`, `popover`, `dialog`, `choose`, `mountShown`, file drags. Each of the six
   home-made menus moved to them.
7. **Fakes, template and docs** (§10). The template, the feature example, the wiki's component pages, and the
   manifest's JSON Schema.

## What it costs

- **All of it is touched.** Every feature, in both halves: 37 host halves, 37 page halves, and the tests that reach
  into their contexts. Steps 1 and 3 are the large ones.
- **A half-moved contract on `main`** between steps. Other chats working on a feature meanwhile meet the new shapes
  part way. Each step says in its record which shapes are new.
- **The release after step 7 is a whole-app update.**

## For the owner to decide

1. **The places as points of their own** (§1), or one point for each half (`kuraa.host`, `kuraa.page`). Places are
   finer (a component asks only for what it draws) at the cost of ten points instead of two. *Recommended: places.*
2. **Provider slots chosen in Settings** (§5), or first-in-use wins as today. *Recommended: chosen, Kuraa's own the
   default.*
3. **Standard Schema for routes** (§4), or zod as a shared module every component gets. *Recommended: Standard
   Schema: no validator shared, and authors choose their own.*
4. **`scope`** (§9): device and person features, Settings › This device. *Recommended: yes. It is what popup menus
   and haptics are, and 0384's seats keep a device's settings already.*
5. **The order of the steps.** Typed routes (2) could come before the host half (1), as it is the smaller and touches
   both halves. *Recommended: as listed, as the host half's services and hooks decide what routes still carry.*
