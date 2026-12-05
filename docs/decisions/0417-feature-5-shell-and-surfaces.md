# 0417 · Feature 5.0: a thin shell, surfaces that own their points, features as bundles

**Status: proposed (2026-12-05), for the owner to decide.** Rewritten the same day after the owner's two questions,
below. The first draft split `kuraa.feature` by place but kept one kind that reaches everywhere.

This is the second of the majors that the component review of 4 December led to (its §2.1, §2.2 and §3.1; "Kuraa
component review — 4 December 2026" in the field notes). It follows [0403](0403-one-manifest-versioned-points.md),
the manifest and its points, which is built.

Decided already, on 5 December:

- the majors now, before the kits are published;
- Vue a required peer;
- the kits published as `@kuraa-writer/*` once this is built.

It revises:

- [0087](0087-navigation-is-made-of-components.md): a layout becomes the navigation slot's filler, and views become
  the sidebar's point;
- [0146](0146-components-own-extension-points.md): the core offers points of its own, and a surface may offer a
  point another component's contract declares;
- [0196](0196-components-from-elsewhere.md) §5: what the core gives one component becomes a slot chosen in Settings;
- [0369](0369-what-the-platform-offers.md): the page's own menus are drawn through the platform's pop-up menus.

The owner, of the first draft:

> "Is it possible that the feature component type has gotten to massive? Is there a coherent way to break it into
> parts?"

And, offered a split by the job a part does:

> "Right now, the two major interface elements are the sidebar and the document editor. Others are definitely
> possible. Should these interface elements be components, and should they define types of components that can
> interface with or modify them? In other words, is "feature" too broad because it is designed to interface with
> anything?"

Asked whether 0417 should be rewritten in this shape: *"Yes."*

## Why

A feature is defined by having the whole app to reach into. It is not defined by what it plugs into. Everything a
feature can be or use is a member of one point, `kuraa.feature`, now at 4.21. Kuraa's own 37 features show what
follows.

**Most of the kind goes unused by any one feature.**

- At least 13 host halves are only a name, a description and whether the feature is on by default: composition,
  files, find, haptics, history, import-notion, import-obsidian, menu-bar, notifications, onetext, popup-menus,
  sidebar and theme-editor. They exist because a feature must have one.
- A page half uses two to five of about 25 places.
- Even so, every page half is handed `FeatureClientContext`, which has 49 members. The navigation, layout, editor,
  panel, folder view, page and under-title contexts extend it with more, and some say the same thing twice:
  - `files`, `showFolder`, `order`, `place` and `newFile` again on `NavigationContext`;
  - `moveFile` and `deleteFile` beside the editor's `ui.openFile` and `ui.notify`, and the context's own `openFile`
    and `notify`;
  - `systemSpeech`, deprecated, beside `platform('speech')`;
  - `host.documents` beside `service('kuraa.documents')`.
- A fake of it, for a component's own tests, would be as large as the app.

**Every addition raises the one minor.** A menu item added to the menu bar makes a component that only draws a
panel ask for a newer host, if it is rebuilt. Nothing can say "I use the sidebar's views 1.0 and nothing else".

**The window's two big parts belong to different owners.**

- The sidebar is already a component (0087), but only as the filler of the core's `layout`. The views drawn in it
  plug into a core place.
- The document editor is the core's (`Editor.vue`). So are the places around it: editor plugins, over and under the
  title, and the document's foot.
- Meanwhile six components already offer points of their own, on 0146's mechanism. Each is a small surface that
  others plug into:
  - the file tree's `files.rows`;
  - the inspector's `inspector.sections`;
  - import's `import.sources` and `import.plans`;
  - one text's `onetext.seams`;
  - search's `search.properties`;
  - annotations' `annotations.kinds`.

**What a feature may do is not checked.** 0403 put `may` in the manifest. Only `workspace.edit` is read, and only for
`edit`. These are open to any feature: `write`, `setHeader`, `move`, `create`, and a page's `moveFile`, `deleteFile`
and `newFile`.

The review found more besides:

- **Hooks with one implementor each, the first answer winning.**
  - On the host: `compileFolder`, `newDocument`, `sendBack`, `draftText`, `renderLinks`, `outsideLinks` and
    `folderText` (§2.1 H9).
  - On the page: `popupMenus`, `citing`, `search`, `openLink`, `folderText` and `themeEditor` (§2.2 P10).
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

Feature 5.0 is where these change, while every feature is Kuraa's own and nothing is published. The owner's rule
applies: backwards compatibility has very low value here.

## The proposal

### 1. Three layers: the shell, surfaces, contributions

**The shell is the core, kept thin.** It is:

- the window, its panes and tabs;
- commands and the menu bar;
- the Settings window;
- the window's primitives: menus, popovers, dialogs, choosing;
- the workspace's data and its background work;
- the platform's services (0369).

It offers points for what belongs to the whole window. It draws no navigation and no document.

**A surface is a component that draws a major part of the window and offers points of its own** (0146's
mechanism). There are three at first:

- **The sidebar** (`@kuraa/sidebar`) fills the shell's navigation slot and offers `sidebar.views`.
- **The editor** draws a document's text and offers `editor.*`.
  - Its points are named and versioned as the editor's from the start, in a contract module of their own
    (`@kuraa/editor/contract`: types and tokens, as 0146's `/contract` entries are).
  - Its code stays in the client for now. Moving it into `@kuraa/editor` is a later record's, and changes no
    contributor.
- **The views of shown files** (the PDF's today) offer `shown.places`, through each format's view that names places
  in its file (0202).

Others may come later: a canvas, a timeline, a reading view. The inspector, import and the file tree are already
small surfaces, and stay as they are. Surfaces nest: the inspector is a panel that offers `inspector.sections`.

**Everything else on the page is a contribution to one point**, the shell's or a surface's. A contribution gets what
its point gives it, and no more. A word count contributes to `editor.footer`, and is handed what the document's foot
has to give. The file tree contributes to `sidebar.views`.

**A point may be offered by any surface that keeps to it.** A point is declared once, in a contract module. A second
navigation surface may offer `sidebar.views` as well as the sidebar does, so that the views carry over, or it may
offer points of its own. Settings shows which surface carries which contributions.

### 2. The points

`kuraa.feature` goes. In its place come the shell's points and the surfaces'. Each has its own minor and moves on
its own from now on.

| Point | Owner | What it covers | From today's |
|---|---|---|---|
| `kuraa.host` 5.0 | shell | A host part: data and parts (§4), the base context, the workspace and person contexts, routes, events, services | `HostFeature`, `FeatureContext`, `PersonContext`, `FeatureSession` |
| `kuraa.page` 5.0 | shell | A page part (§3): its base context, `ctx.files`, `ctx.window`, typed routes from the page, `styles` | `ClientFeature`'s frame, `FeatureClientContext` |
| `shell.navigation` 1.0 | shell | The slot for what draws navigation: the sidebar, or another | `layout` |
| `shell.tabs` 1.0 | shell | What opens in a tab other than a document: folder views and pages | `folderViews`, `pages` |
| `shell.panels` 1.0 | shell | Panels beside the document, over it, as a dialog, in the right-hand column | `panels` |
| `shell.menus` 1.0 | shell | Commands (with where in the menu bar), help, the document's menu, a file's menu, file marks | `commands`, `helpGroup`, `help`, `documentMenu`, `fileMenu`, `marks` |
| `shell.settings` 1.0 | shell | Settings panels: workspace, you, **this device** (new) | `settings` |
| `shell.providers` 1.0 | shell | The page's slots one contribution fills at a time (§6) | `popupMenus`, `citing`, `search`, `openLink`, `folderText`, `themeEditor` |
| `sidebar.views` 1.0 | sidebar | Ways of seeing the workspace's files in navigation | `views` |
| `editor.plugins` 1.0 | editor | Editor plugins, at-cursor, the margin | `editor`, `FeatureEditorContext` |
| `editor.overTitle` 1.0 | editor | The band over the title, and the row of offers above it | `overTitle` |
| `editor.underTitle` 1.0 | editor | The line under the title | `underTitle` |
| `editor.footer` 1.0 | editor | The document's foot | `documentFooter` |
| `shown.places` 1.0 | views of shown files | What is drawn on places in a shown file (a PDF's passages) | `shown`, `FeatureShownContext` |

The core's own host points (§5) and the services that 0403 made points stay beside these.

A component's manifest names each point it uses. `kuraa-component check` works them out from its code, as it does
today. feature-kit's version goes to 5.0.0 at the release after this, by 0403's rule (a point gone).

### 3. A page part: the base, and contributions

A page part is a function of the base context. It returns its contributions, and how to stop:

```ts
export default definePage((ctx) => {
  const counts = wordCounts(ctx);            // state shared by its contributions lives here
  return {
    contributes: [
      contribute(EDITOR_FOOTER, { mount: (el, foot) => drawCount(el, foot, counts) }),
      contribute(SHELL_MENUS, { commands: [...] }),
      contribute(INSPECTOR_SECTIONS, { ... }),
    ],
    styles: css,                             // added and taken away with the feature
    close() { counts.stop(); },
  };
});
```

- **`definePage` replaces `defineClientFeature`.** Its 25 optional members become contributions to the points in §2.
  `activate` is the function itself.
- **`mount(el, pointContext)` stays the boundary of every drawn contribution.** Each point's context gives only what
  is that point's own: the folder a folder view shows, the editor's view, the panel's place, the foot's document. It
  does not repeat the base.
- **`styles`** replaces the four copies of `injectStyle`, and the styles that composition and read-aloud keep in the
  core's style.css. A feature's styles are on the page while it is on, and gone when it is turned off.

The base context is identity and what every contribution needs. Three objects carry the rest, each named in `may`
where it writes:

| Today | 5.0 |
|---|---|
| `person`, `people`, `status`, `you.get/set/onChanged`, `saveSettings` | base: `person`, `people`, `status`, `you`, `settings` (get, save, onChanged) |
| `request`, `fetch` | base: `route` (typed, §7); `request` kept for a route given by path |
| `notify`, `ui.notify` | base: `notify` |
| `platform`, `systemSpeech` | base: `platform` (`systemSpeech` goes) |
| `service`, `host.renders/tools/code/documents/publications` | base: `service` (`service('kuraa.documents')`; `host` goes, as 0403 made them points) |
| `budget`, `onBudget`, `moment`, `explain`, `keyLabel`, `onMessage`, `onCredentialsChange`, `contributions`, `onContributions` | base, as they are |
| `files`, `onFilesChange`, `typeOf`, `order`, `folderText`, `elsewhere` | `ctx.files`: `list`, `onChange`, `typeOf`, `order`, `folderText`, `elsewhere` |
| `openFile`, `ui.openFile`, `openMatch` | `ctx.files.open(path, at?, { in })` and `ctx.files.openMatch` |
| `moveFile`, `deleteFile`, `newFile`, `place` | `ctx.files.move`, `delete`, `create`, `place`: gated by `may` |
| `filesChanged`, `marksChanged` | `ctx.files.changed()`, `ctx.files.marksChanged()` |
| new | `ctx.files.dragFile(el, path)`, `ctx.files.dropTarget(el, fn)`: file drags without Pragmatic drag-and-drop's in-page data (§2.2 P7) |
| `openPanel(id)`, `closePanel` | `ctx.window.openPanel(id, arg?)` (and the panel's `arg()`: §2.2 P5), `closePanel` |
| `showFolder`, `showPage`, `shownPage`, `openSettings` | `ctx.window.showFolder`, `showPage`, `shownPage`, `openSettings` |
| `setPageAlone`, `pageAlone`, `onPageAlone`, `commandList`, `onCommandListChange` | `ctx.window`, as they are |
| `ui.askText`, `ui.askConfirm`, `ui.chooseImages` | `ctx.window.ask`, `confirm`, `chooseImages` |
| new | `ctx.window.menu(at, items)`, `popover(at, mount)`, `dialog(mount)`, `choose(items)`: the System's pop-up menus where offered (0369), haptics with them (§2.2 P2) |
| `mountEditor`, `mountTextEditor` | `service('editor.embed')`: the editor's, an editor inside a contribution |
| new | `service('shown.view')`: a shown file's view by its format, `{ path }` or `{ bytes, name }` (the PDF viewer without importing format-pdf: §2.2 P6) |

### 4. A host part: data, then parts

A feature has a host part only where it has work in the background. Its label, description and whether it is on by
default move to the manifest, beside `scope` (§9). So the host halves that are only a name go.

```ts
export default defineHost({
  // Data: read without running anything.
  types: [...], companions: [...], files: (settings) => [...], names: [...], room: {...}, deviceData: {...},
  settings: schema,          // new: what its settings are, checked
  credentials: [...],        // new: any feature may declare one (today only run components)
  // Parts: made per open workspace, per person.
  workspace(ctx) { return { routes: [...], services: {...}, contributes: [...], close() {} }; },
  person(ctx) { return { routes: [...], services: {...}, close() {} }; },
});
```

- **`defineFeature` becomes `defineHost`.** `open` becomes `workspace`, and its session is routes, services,
  contributions and `close`, nothing else.
- **Every part's context starts from one base**:
  - `log`, `cacheDir` and `kept(name)` (JSON and bytes);
  - `budget`, `onBudget` and `onMemoryLow`;
  - `notice`, `tell` and `service`;
  - `contributions` and `onContributions`;
  - `settings` and `onSettings`;
  - `credential(name)`;
  - new: `every({ ms, due })`, `nudge()` and `serial()`, owned by the host and aware of the budget. These replace
    the near-identical loops in library and devices, and the seven private queues (§2.1 H7).

  The workspace context adds the workspace's own: reading, writing, history, the store, companions, events. The
  person context adds nothing of a workspace.
- **Services are made, not listed.** `services: { 'acme.wordcloud.shapes': (ctx) => impl }`, made per workspace or
  per person as the part is.
  - Another feature gets one with `ctx.service('acme.wordcloud.shapes')`, only where its manifest names it (as the
    page does since 0403), and versioned.
  - Today's static `services` field, set by nobody, goes.
  - The run components' services (references, devices, voices, runs) stay as they are until the service kit's own
    record.
- **`describe`, `workspaceFormat` (declared by nobody) and `folderText` leave the definition.** `folderText` becomes
  a provider (§6). `migrate(from)` takes `workspaceFormat`'s place: what a feature does when its kept files' format
  is older than its own (search's `KEPT_FORMAT` today).

### 5. The core's one-implementor hooks become points the shell offers

Each hook that a single feature fills today becomes a point the shell offers. A feature contributes to it as to any
point (`contribute(COMPILE_FOLDER, impl)`). The core asks whichever is chosen (§6), not the first to answer:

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
taken, the point is a slot (§6).

### 6. Slots, chosen in Settings

Some points take one contribution at a time. These are **slots**:

- the shell's navigation (`shell.navigation`);
- the page's providers: `popupMenus`, `citing`, `search`, `openLink`, `folderText`, `themeEditor`;
- the host's one-answer points: `compileFolder`, `sendBack`, `draftText`, `renderLinks`, `folderText`.

Today it is whichever feature in use comes first. In 5.0, it is the one chosen in Settings › Workspace, or in
Settings › This device for a device's own (navigation, popup menus). Kuraa's own is the default. A slot with one
candidate shows no choice. Choosing between navigation layouts, which 0087 left until there was a second, is this
choice.

### 7. Typed routes, one error shape

```ts
const shapes = defineRoute({ method: 'GET', path: '/shapes/:name', query, reply });
// host: routes: [route(shapes, async ({ params, query, signal }) => …)]
// page: const r = await ctx.route(shapes, { params: { name } });   // typed, from the same definition
```

- **Bodies and replies as schemas**: any validator that speaks [Standard Schema](https://standardschema.dev) (zod,
  valibot, arktype). Kuraa's own use zod, already a host dependency. No validator becomes a shared module.
- **Bytes and streams** as bodies and replies. This replaces base64 in JSON (import's chunks) and the page's separate
  `fetch`.
- **`signal`** on every handler, and **`:param`** in paths.
- **One error shape**, `{ error: { code, message } }`. It is thrown from a handler as `routeError(code, message)` and
  arrives at the page as one error class.
  - `fail`, `str` and `route`, copied into six files, go.
  - So do the two shapes in use today (`{ error }` and `{ message }`).
- **A person route and a workspace route on the same path are refused** when the feature loads, not left to shadow.

### 8. `may`, checked

Each write in a host context, and each gated member of `ctx.files`, checks the manifest's `may`. Where the entry is
missing, the call fails and says which entry the feature needs. The list:

| `may` | Gates |
|---|---|
| `workspace.edit` | host: `write`, `edit`; page: `files.place` |
| `workspace.header` | host: `setHeader` |
| `workspace.create` | host: `create`, `convert` into the workspace; page: `files.create` |
| `workspace.move` | host: `move`; page: `files.move` |
| `workspace.delete` | host: `write(path, null)`; page: `files.delete` |
| `notify` | host: `notice`; page: `notify` and the platform's `notify` |
| `network` | host: `fetch` to anywhere but the component's declared hosts (`credentials`' and a new `hosts` list) |

Kuraa's manifests are given theirs by a script that reads what each calls, as 0403's were. `check` works out `may`
from the code, as it works out the points.

### 9. Scope: device, person, workspace

The manifest says where a feature is switched on:

- `"scope": "workspace"`: the default, as today;
- `"person"`: on for you in every workspace;
- `"device"`: on for this device, in Settings › This device.

A device or person feature needs no host part. Popup menus, haptics, notifications and the menu bar become device
features. Haptics' host half, which only stands in, goes.

### 10. A feature is a bundle

What you switch on stays a **feature**: a manifest with an id, a label, a description, whether it is on by default,
its scope and its `may`. It brings parts, and leaves out any part it doesn't need: a page part, a host part, or both.
Kuraa's own fall into recognisable shapes. These are not separate kinds to learn; each is a feature with the parts
its job needs.

| Shape | Its parts | Kuraa's own |
|---|---|---|
| **Surface** | A page part that fills a slot or draws a major part of the window, and offers points | sidebar, inspector, the editor (its points now, its code later) |
| **View** | Page only: contributions to `sidebar.views`, `shell.tabs` or the editor's points | files, find, history, outline, quick open, one text, composition, words |
| **Provider** | A contribution to one slot | popup menus, theme editor, compile, templates, search, library's citing |
| **Background work** | A host part, with a page part only to show what it does | search's index, library, devices, links, annotations; the run components beside them |
| **Device add-on** | `scope: device`, no host part | menu bar, popup menus, haptics, notifications |
| **Extension** | Contributions to another component's point, and nothing else | import-notion, import-obsidian |

Most of Kuraa's larger features are several shapes at once. Comments are background work (keeping the comments),
contributions to `editor.plugins` and `shown.places` (the marks), a panel and menu items.

### 11. Fakes, for a component's own tests

`@kuraa/component-test` gets a fake for each context. This is the review's §4 step 6, which comes after 5.0 so that
it does not freeze 4.x:

- **`fakeHostContext`**: events emitted, notices and commits captured, the budget settable, the clock fake.
- **`fakePersonContext`.**
- **`fakePageContext`**: files in memory; `notify`, `window` and `menu` recorded; any `may` refused on request.
- **One fake for each point's context**: a view's folder, a foot's document, the editor's view.
- **`fakePlatform`**: services recorded, each one removable to try "this device lacks it".

Each is a page of code or near it. One that cannot be is a sign its context is still too big. The template's test
uses them, and Kuraa's own components' tests may.

## What stays

- **The `mount(el, ctx)` boundary** of every drawn contribution. Vue is a required peer (the owner, 5 December), so
  feature-ui's components are Vue's. A contribution may still draw with plain DOM inside its `mount`.
- **Contributions to points** (0146, 0403) and the manifest (0403). The manifest gains `label`, `description`,
  `onByDefault`, `scope` and the longer `may` list.
- **Formats** (`kuraa.format`): a document type's editor module and a shown type's view, until format 4.0's record.
- **The person and workspace routes' paths**, and how the page reaches them.

## How it would be built

One major, in steps, each a merge. Nothing is published until the last, so `main` may carry a half-moved contract
between steps, with every feature moved in the step that changes its part. There is no compatibility layer
(merit over compatibility).

1. **The host part.**
   - Data and parts, the base context (with `every`, `nudge`, `serial`, `kept`, `settings`, `credential`), services
     made per part, and the hooks as the shell's points (§5).
   - Label, description and on-by-default move to the manifest. The name-only host halves go.
   - The other host halves are moved. `kuraa.host` 5.0 goes in the table.
2. **Typed routes.** `defineRoute`, the one error shape, bytes and `signal`. Every route, and every page call to one,
   is moved. The duplicated helpers go.
3. **The page by points.**
   - `definePage`, the base context and `styles`.
   - The shell's points, and the surfaces' points: `sidebar.views` from the sidebar, `editor.*` in
     `@kuraa/editor/contract`, and `shown.places`.
   - Each page half is moved once, to all of them together. It may be merged feature by feature, the core reading
     both frames until the last is moved. `kuraa.feature` then leaves the table.
4. **Slots and scope.** The chooser in Settings (§6), Settings › This device, and device and person features (§9).
5. **`may`, checked** (§8), with the manifests' lists written by script and `check` working them out.
6. **The window's primitives**: `menu`, `popover`, `dialog`, `choose`, `shown.view`, and file drags. Each of the six
   home-made menus is moved to them.
7. **Fakes, template and docs** (§11): the template, the feature example, the wiki's component pages, and the
   manifest's JSON Schema.

Later, in a record of its own: the editor's code moved out of the client into `@kuraa/editor`, behind the points it
already offers.

## What it costs

- **All of it is touched.** Every feature, in both halves, and the tests that reach into their contexts. Steps 1 and
  3 are the large ones.
- **A half-moved contract on `main`** between steps. Other chats working on a feature meanwhile meet the new shapes
  part way. Each step says in its record which shapes are new.
- **One more idea for authors**: a contribution plugs into a surface's point or the shell's, and must know which. In
  exchange, each point is small enough to explain on a page.
- **A surface turned off leaves its contributors with nowhere to show.** That is already true of the sidebar. Settings
  says which components depend on which surface.
- **The release after step 7 is a whole-app update.**

## For the owner to decide

1. **Surfaces as components that own their points.** The sidebar and the views of shown files offer theirs now. The
   editor's points are named as the editor's now, and its code moves later. *Recommended: yes. Each contribution's
   contract is then as small as the surface it plugs into.*
2. **A point that any surface may offer** (§1). A second sidebar could then carry the same views. *Recommended: yes.*
3. **Panels, menus and Settings kept in the shell**, not made surfaces of their own. Every surface's contributions
   use them. *Recommended: the shell's.*
4. **Slots chosen in Settings** (§6), including which navigation, or the first in use wins, as today. *Recommended:
   chosen, with Kuraa's own the default.*
5. **Standard Schema for routes** (§7), or zod as a shared module every component gets. *Recommended: Standard
   Schema. No validator is shared, and authors choose their own.*
6. **`scope`** (§9): device and person features, and Settings › This device. *Recommended: yes. It is what popup
   menus and haptics are, and 0384's seats keep a device's settings already.*
