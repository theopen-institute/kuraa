---
status: done
area: components
changes: [0403, 0417, 0426, 0428]
---
# 0434 · feature-kit split by part; a point's majors side by side, and old majors served

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0808](0808-every-published-contract-held-to-the-last-release.md).
<!-- /made -->

**Status: decided by the owner (2026-12-06); steps 1 and 2 built ("Step 1, as built" and "Step 2, as built", at the
end); the point splits proposed in §5 and §6 are merges of their own, `kuraa.drag` the first built ("§5 split:
`kuraa.drag`, as built") and `shell.providers` the second ("§5 split: `shell.providers`, as built"), the rest of
`kuraa.page` the third ("§5 split: `kuraa.page.files` and `kuraa.page.window`, as built"), `kuraa.host` the fourth
("§5 split: `kuraa.host`, as built") and `shell.tabs` the fifth ("§5 split: `shell.tabs` and `shell.document-surface`,
as built"): all five of §5's proposed splits built (`kuraa.code` left whole, as §5 says); and, as `shell.tabs`' note
recommended, the editor's views moved out of `shell.surfaces` and `shell.menus` into `kuraa.prosemirror` ("§5 split: the
editor views of `shell.surfaces` and `shell.menus`, as built"), which leaves page-kit's points free of ProseMirror's
types but by `kuraa.prosemirror`'s members.** The owner decided
on 6 December, before the kits are first published to npm, that feature-kit is split by part, that its theme, language
and platform entries become kits of their own, that a point's new major is an addition and not a replacement, and that
once the kits are published an old major keeps working through a translation. This record says how. It changes:

- [0403](0403-one-manifest-versioned-points.md): one package for each family of points (now eight kits, not three);
  `shared-modules.json` leaves feature-kit; a peer range no longer decides whether a component runs;
- [0417](0417-feature-5-shell-and-surfaces.md) §3 and §4: `defineHost` and `definePage` move to their own kits;
- [0428](0428-format-4-a-formats-meaning-the-editors-look.md) §7: format-kit's `/prosemirror` entry becomes a kit of its own;
- [0426](0426-every-component-sealed.md) H6: `kuraa.formats` on the host becomes a point of its own.

Everything here is free to break until the first publish ("merit over compatibility"); after it, §4 holds.

## 1. The kits

| Kit | Version | What it holds | Who uses it |
|---|---|---|---|
| `@kuraa-writer/feature-kit` (the base) | 6.0.0 | the manifest's words (`FEATURE_ID`, `FeatureStatus`, scopes), points (`extensionPoint`, `contribute`, `serves`, `versionParts`), routes (`defineRoute`, shared by a component's two halves), slots, the device's budget, notices, the marks a tablet makes on a PDF, browser storage (`/storage`), the workspace's conventions (`/workspace`) | every component |
| `@kuraa-writer/host-kit` | 1.0.0 | the host part's context (`defineHost`, `kuraa.host`), person parts, credentials, downloads, kept files, the core's host points (`kuraa.compile-folder` … `kuraa.backup-kinds`) and the host's services | host halves, including host-only providers (engines, environments, tools, renderers, sync-git, voices, Zotero's host half) |
| `@kuraa-writer/page-kit` | 1.0.0 | the page context (`definePage`, `kuraa.page`), the shell (surfaces, tabs, menus, settings, views, providers), the page's services, `ctx.drag`, the window | page halves |
| `@kuraa-writer/theme-kit` | 1.0.0 | a theme's file (`kuraa.theme`), a style (`kuraa.style`), the bundled faces | theme authors, the theme editor |
| `@kuraa-writer/language-kit` | 1.0.0 | a language pack's file (`kuraa.language`), messages and their checks | translators |
| `@kuraa-writer/platform-kit` | 1.0.0 | the device's services (`platform.*`), the catalog | device work, page halves asking `ctx.platform` |
| `@kuraa-writer/prosemirror-kit` | 1.0.0 | a format's editor module on ProseMirror (`FormatEditor`, `EditorContext`, `defineFormat` for an editing format, `kuraa.prosemirror`) | editing formats' page halves, the text editor |
| `@kuraa-writer/format-kit` | 5.0.0 | as 0428 left it, without `/prosemirror` | formats |

`run-kit` is unchanged. A host-only component depends on feature-kit and host-kit alone: no change to the shell, the
page or the platform reaches it. A theme author or a translator depends on theme-kit or language-kit alone, neither of
which depends on feature-kit (each carries its own `versionParts`, three lines). The shell and the services are not
split out on their own: nearly every page half uses the shell, and the core's services belong with the half that asks
for them, so each service's types go with that half's kit.

**What moves, by file.** feature-kit's `host.ts`, `credentials.ts` and `downloads.ts` become host-kit's; its
`client.ts`, `page.ts`, `shell.ts`, `surfaces.ts`, `window.ts`, `rooms.ts`, `formats.ts`, `marks.ts`, `matches.ts` and
`sync.ts` page-kit's; `theme.ts`, `language.ts` and `platform.ts` each their kit's `index.ts`. format-kit's
`prosemirror.ts` becomes prosemirror-kit's. The rest stays in feature-kit.

**Re-exports.** host-kit re-exports feature-kit's main entry, and page-kit re-exports it and `/storage`, as `/host` and
`/client` did: a half imports from its part's kit, as it imported from `/host` or `/client`. feature-kit does **not**
re-export what moved (no `/host`, `/client`, `/theme`, `/language` or `/platform` left behind for a while): every
importer is in this repository, so each is renamed in this step.

**The budget's facts.** The device's budget (`budgetOf`) is both halves', and read the platform's `DeviceFacts`. It now
takes the facts it reads (`BudgetFacts`: low power, expensive, constrained, online), which `DeviceFacts` satisfies, so
feature-kit depends on no other kit.

### Which points each kit owns

Each kit has its own table (`POINTS`, in its `points.ts`), the versions moved from feature-kit's as they were:

| Kit | Points |
|---|---|
| feature-kit | none: what every point's kit builds on. Versioned by hand, like text-type; a member added to it is marked with the point that first needs it |
| host-kit | `kuraa.host` 5.0 (6.0 since its split into the base, `kuraa.host.person`, `.credentials` and `.downloads`: "§5 split: `kuraa.host`", at the end); the host's services `kuraa.linked-documents`, `kuraa.workspace-index`, `kuraa.runs`, `kuraa.rendered` (1.0), `kuraa.document-types` 1.0 (new: §5); the core's host points `kuraa.compile-folder`, `.new-document`, `.send-back`, `.draft-text`, `.render-links`, `.outside-links`, `.folder-text`, `.commit-line`, `kuraa.backup-kinds` (1.0, new: §5) |
| page-kit | `kuraa.page` 5.0; `shell.surfaces` 1.1, `shell.menus`, `shell.settings`, `shell.tabs` 1.0, `shell.views` 1.1, `shell.providers` 1.0 (split into a point per provider, its 1.0 retired: "§5 split: `shell.providers`", at the end); `editor.footer`, `shown.places` 1.0, `shown.view` 1.1; `kuraa.file-marks` 1.0; the page's services `kuraa.documents`, `.renders`, `.tools`, `.publications`, `.sync-state`, `.rooms`, `.blocks` (1.0), `kuraa.code` 1.1, `kuraa.formats` 1.1, `kuraa.backups` 1.0 (§5) |
| theme-kit | `kuraa.theme` 1.7, `kuraa.style` 1.0 |
| language-kit | `kuraa.language` 1.0 |
| platform-kit | `platform.*`, each as it was (`popupMenus` and `notify` 1.1, the rest 1.0) |
| prosemirror-kit | `kuraa.prosemirror` 1.0 (new: §6) |
| format-kit | `kuraa.format` 4.0, `kuraa.block` 1.1, unchanged |

Manifests' `requires` are unchanged by the move: point ids stay the same. The two points split in §5 and the new
`kuraa.prosemirror` change the manifests that name them.

**The editor's seven points.** The brief said 0423 step 4 took the editor's seven points out of feature-kit's table.
It took four (`editor.plugins`, `editor.overTitle`, `editor.underTitle`, `editor.embed`, now in the editor's contract's
`POINTS`, provided by text-editor's manifest). The other three, `editor.footer`, `shown.places` and `shown.view`, are
declared in `@kuraa-writer/editor/contract` but offered by the core: the client reads their contributions
(`pointsInUse.ts`), and no manifest provides them. Moved into the editor's contract's table, the host would take them
for text-editor's points and turn off every feature using them, as nothing provides them. So their versions go to
page-kit's table, the shell's, which 0423 says they become.

### `shared-modules.json`

The app's own list of what it shares with components (plumbing, not contract) leaves feature-kit for **the host**:
`packages/host/shared-modules.json`, exported as `@kuraa-writer/host/shared-modules.json`.

- The host is what shares: its resolve hook and Bare's table give host halves the modules, and it serves the page whose
  import map gives page halves theirs. It already imported the table at run time (`host-shared.ts`).
- Every reader can reach it: the web app and host-bare depend on the host; component-test carries the host built in;
  the scripts read it by path.
- component-test, which an outside author installs, could not be its home: it depends on the host, which imports the
  table. A small internal package would be one more package to keep for one file.

An outside author still needs the table (the template's build leaves out what each side shares). component-test, which
the template already depends on, carries a copy, `packages/component-test/shared-modules.json`, exported as
`@kuraa-writer/component-test/shared-modules.json` and published with it. The copy is made by `node
scripts/shared-lists.mjs --write`, as typedoc's entry points and `build:contracts` are, and checked by it and by
`packages/host/test/shared-modules.test.ts`. Every list still comes from the one file: the host's and Bare's builds,
the page's import map, the template's build (through component-test's copy), the kits' declarations, the contracts'
builds, `build:contracts` and component-test's peer check. The template resolves the table from its own `build.mjs`'s
folder, not the component's, so that it is found for an author (whose package has component-test) and for Kuraa's own
sealed components (whose packages do not).

### The tools

- **`check` and component-test.** `sources.ts` knows every kit by its package (each kit's bare `@since` tags are of no
  point: every tag names its point) and merges every kit's table; a service asked for (`ctx.service`, `ctx.platform`)
  is read from host-kit's and page-kit's contexts. `checkComponent`'s table of which kit declares a point covers the
  eight kits. Its peer check is §3's.
- **`build:contracts`, typedoc and `contract-types.mjs`**: made from the table, which names the new kits' modules.
- **`kit-versions.mjs`** lists host-kit, page-kit, theme-kit, language-kit, platform-kit and prosemirror-kit beside
  format-kit and run-kit; feature-kit, with no table, leaves it, versioned by hand. A kit that was not there at the last
  release is released at its own version (1.0.0), not its next minor. `version-only.mjs` names their packages.
- **The component template** depends on feature-kit, host-kit and page-kit, each `>=` the major it is built with (§3),
  and imports from host-kit and page-kit.
- **The host's shared build** (`host-shared.mjs`) says again at host-kit's top what it re-exports of feature-kit, as it
  did for `/host`.
- **The wiki's *Making components*** names the kits, their points, the peer ranges and the policy in §2–§4.

## 2. A point's majors side by side

A point's new major is an addition, not a replacement.

- **In a release, the kit exports the old and new declarations together** (`SHELL_TABS` for `shell.tabs` 1 and
  `SHELL_TABS_2` for 2, with their types: `Tab` and `Tab2`, or a namespace per major), and a manifest's `requires` picks
  one. The new major's members carry no `@since`; the old one's keep theirs, each naming its major (`@since shell.tabs
  1.2`).
- **The kit's table says every major it serves**: `POINTS` keeps the newest, and `SERVED` (beside it, in the same
  `points.ts`) the older majors still served, each at its last minor (`'shell.tabs': ['1.3']`). `serves` is asked of
  each: a manifest asking `shell.tabs 1.2` is served by 1.3 while 1.3 is in `SERVED`.
- **The old declarations leave the kit's types only at a planned major of that kit**, so kit majors stay rare and
  scheduled. The host goes on serving the old major after that, through its translation (§4): leaving the kit's types
  means new code is not written against it, not that built components stop working.
- **How the host serves a component asking for the old major.** The host and the page speak only the newest major
  inside. A component whose manifest names the old major is given what the translation (§4) makes from the new: its
  context, the services it asks for and the contributions it reads in the old shape; its contributions to the point
  wrapped into the new contract. Settings shows the major it was given. The host refuses a manifest naming a major it
  neither offers nor serves, as now.
- **How `check` reads it.** A tag counts for the major it names: a component naming `shell.tabs 1.2` is checked against
  the old declarations' tags (`@since shell.tabs 1.n`), one naming 2.0 against the new. `check` says where a component
  imports members of a major its manifest does not name (the old `SHELL_TABS` while it requires `shell.tabs 2.0`), and
  where it requires a major the kit only serves (`SERVED`), suggesting the newest.

## 3. Points alone gate compatibility

A component declares the kits it imports among its `peerDependencies` with loose ranges: **`>=` the major it was built
with** (`"@kuraa-writer/page-kit": ">=1.0.0"`). Whether it runs is decided by the points its manifest names, served or
not by the Kuraa it meets, never by the kit's number.

- **`check`** verifies, from the `@since` tags, that every member a component's sources use exists at the point versions
  its manifest names (0403 step 6, unchanged), and no longer holds a kit's major to a point's (`KIT_MAJOR` goes). It
  says where a kit's peer range has an upper bound (`^1.0.0`), which would keep the component off a later kit that
  still serves its points.
- **`sealed.test`'s peers** for Kuraa's own components are `>=` each kit's major.
- **The component template** says `>=` for each kit.
- **component-test**'s own peers on the kits say `>=`.
- **`kit-versions.mjs`'s** refusal of a major while a peer range does not take it stays: a `>=` range always takes it.

## 4. Old majors served, once the kits are published

For an outside author a kit major is labour, not an automated update, and an abandoned component cannot be fixed at
all. So breaking changes are as few as possible, and once the kits are published an old major keeps working.

**The host speaks the newest; translations give the old.** The host and the brokers speak only a point's newest major
inside. A point's new major ships with a translation from the previous one, written in the same merge, and a component
requiring the old major is loaded through it, needing no change.

- **A point that gives things to components** (a context, a service, events): the translation offers the old shape over
  the new, a function from the new object to the old one (`(ctx: PageContext6) => PageContext5`), applied where the
  host gives the component its context or its service.
- **A provider contract** (a format, a device kind, a voice, a contribution a broker reads): the translation wraps an old
  provider into the new contract, with defaults where the new one wants what the old provider cannot give (`(old:
  Voice1) => Voice2`), applied where the broker reads contributions.
- **Translations chain**: each is written only against the next major (1→2, 2→3), and the host composes them.
- **Old majors are served as long as anything uses them.** The only exceptions, each announced and explained in the
  release's notes and on the wiki:
  - a capability removed for safety;
  - a semantic change with no faithful translation, where the old component works with less (its translation gives
    what it can, and Settings says what it lacks).
- **Where translations live.** Each with its point's newest declarations, in the kit (`page-kit/src/translate/shell-tabs-1.ts`):
  pure functions over the kits' own types, so a test reads them as the host does. The harness that applies them by a
  manifest's named major is the host's and the page's.

**Kits are shared at run time, so an old component gets the app's copy of its kit.** Two ways were weighed:

1. **The kits' run-time exports stay backward compatible across majors.** The kits are almost all types; what runs is
   small (ids and patterns, `extensionPoint`, `contribute`, `define*` that give back what they are given, a few pure
   helpers). What changes between majors lives in types, which do not run, and in the objects the host gives, which the
   translation shapes. A run-time export is never removed or changed in meaning; a new behaviour is a new export.
2. **The app keeps frozen old kit run-times** and maps each component to the major it asked for: import-map scopes on
   the page (`"scopes": { "/components/acme.old/": { "@kuraa-writer/page-kit": "./shared/page-kit@1.js" } }`), the
   same in the host's resolve hook and Bare's table.

**Recommended and chosen: the first**, with the second kept as the fallback. The first costs a rule (`check`'s release
comparison, §7, sees a run-time export removed) and nothing at run time; the second ships every old kit run-time,
complicates both resolvers and Bare's table, and splits the page's one copy of what must be one (a drag that starts in
an old component and ends in a new one). The second is the only answer to a Vue major (Vue's run-time is not ours to
keep compatible) or a ProseMirror major: when one comes, the page keeps the old Vue for components that name the old
`kuraa.page` major, by scopes, and this record's fallback is built then.

**Reconciled with §2.** §2 says how a major starts: both declarations in the kit, both served. This section says what
happens at the old major's planned removal from the kit: the translation serves it instead, unless it is one of the
exceptions. So "removed" in §2 means removed from the kit's types, never from what the host serves.

**Before the first publish, "merit over compatibility" still holds**: breaking our own contracts until then is free,
and this step is the last chance to fix shapes cheaply. No translation is written for a change made before then.

## 5. The point audit

`requires` works per point, so a break in one member majors the whole point. The points that bundle unrelated members,
and what is done:

**Split in this step** (cheap, and each crossed the new kits' line):

- **`kuraa.formats`** was one service on both halves (0426 H6). The host's half, a document type by its id, is now
  **`kuraa.document-types`** 1.0 (host-kit; `DOCUMENT_TYPES_SERVICE`, `ctx.service('document-types')`); the page's
  keeps `kuraa.formats` 1.1 (page-kit). references-zotero's manifest names the new point.
- **`kuraa.backups`** was the host's point for kinds of backup and the page's service of your backups. The page's
  service keeps `kuraa.backups` 1.0 (page-kit; `ctx.service('kuraa.backups')`, `CoreHost.backups`, as the page names a
  core service by its member); the host's point is **`kuraa.backup-kinds`** 1.0 (host-kit, `BACKUPS`). sync-git's
  manifest names both.

**Proposed, not split here** (each changes many manifests and the host's and page's gating, so each is a merge of its
own, best before the first publish):

| Point | Unrelated members | Proposed |
|---|---|---|
| `kuraa.page` | the base context (settings, you, routes, services), `files` (tree, drops, file drags), `window` (dialogs, popovers), `styles`, `drag` (Pragmatic's shapes), the budget | `kuraa.page` for the base; `kuraa.page.files`, `kuraa.page.window`, `kuraa.drag` (a third-party library's shape: the likeliest to break) |
| `kuraa.host` | the base context (settings, storage, routes, edit), kept files, person parts, credentials, downloads, rounds | `kuraa.host` for the base; `kuraa.host.person`, `kuraa.host.credentials`, `kuraa.host.downloads` (built, kept files and rounds left in the base: "§5 split: `kuraa.host`") |
| `shell.providers` | citing, search, opening a link, popup menus, a folder's text, the theme editor: one answer each, unrelated | a point per provider (`shell.citing`, `shell.search`, …), each a slot already (built: "§5 split: `shell.providers`") |
| `shell.tabs` | a folder's tab, a page's, a document's surface with its frame and version commits | `shell.tabs` for folder and page tabs; `shell.document-surface` for what draws a document |
| `kuraa.code` | a document's code and its runner (the room's) | apart only if the runner changes on its own |

Each split needs every member of the new point tagged (`@since page.files 5.0`, so that `check` sees its use; today a
point's .0 members carry none), and the host and the page to gate each by the manifest.

## 6. ProseMirror out of format-kit

format-kit's `/prosemirror` entry carried ProseMirror's editor types (`prosemirror-state`, `prosemirror-view`), so a
ProseMirror major would major format-kit for every format, PDF, image and office among them. It becomes
**`@kuraa-writer/prosemirror-kit`** 1.0.0, its point **`kuraa.prosemirror`** 1.0 (a format's editor module on
ProseMirror), named in the manifests of the formats with an editor module (format-pandoc, format-rmarkdown) and the
text editor. Named by the library, so that a second editor engine gets a kit of its own beside it.

**The rule: a third-party library's types appear only in the kit whose users need them.** Vue only in page-kit and
feature-ui, never in feature-kit or host-kit; ProseMirror only in prosemirror-kit.

Where the code still breaks the rule, to be fixed in the point splits above:

- **`prosemirror-model` in format-kit.** A document type is a ProseMirror schema, the room's shape (0428 §1): every
  format's type and every reader of documents meets `Node` and `Schema`. It stays; a `prosemirror-model` major is a
  `kuraa.format` major.
- **page-kit**: the open document's and a surface's editor view (`EditorView`), a room's ProseMirror binding
  (`ProseMirrorRoom`), and `kuraa.formats`' `FormatEditor` reached ProseMirror's types. Built: each member carrying them
  is `kuraa.prosemirror` 1.2's (the window's, the rooms' and the formats' by `kuraa.page`'s split; the open document's
  by `shell.tabs`'; a surface's frame's, the open document's beside it and the ⋯ menu's by the split of `shell.surfaces`
  and `shell.menus`), and page-kit imports nothing of ProseMirror's packages. Left naming prosemirror-kit: `shell.menus`'
  `help` (`HelpItem`, a line of the shortcuts sheet, plain data of the kit's own, not ProseMirror's), until page-kit
  took a `HelpItem` of its own ("`HelpItem`, the shell's own, as built", at the end).
- **host-kit**: a parsed document's `doc` (`prosemirror-model`'s `Node`), as format-kit's.
- **feature-kit**: `/workspace` re-exports the kernel's `proseWords` and `liveWords`, which count a ProseMirror `Node`'s
  words, so the base names `prosemirror-model` too (a peer). The same reason as format-kit's: what a workspace's
  documents are is a ProseMirror document. Moving the words to format-kit, which every reader of documents has, would
  leave the base free of it; proposed with the splits.

Vue is in no kit today but feature-ui.

## 7. The release-time compatibility check (designed here, built in step 2)

At a release, each point's declarations are compared with the last release's:

- **An old consumer's view must still fit**: for what the host gives (contexts, services, events), the new type is
  assignable to the old one.
- **An old provider's contribution must still satisfy the contract**: for what components give (contributions, provider
  contracts), the old type is assignable to the new one. This enforces the direction rule: a new member a provider must
  implement is optional, or it is a major.
- If either fails at the same major, or a run-time export is gone or changed (§4), the release stops, saying the type
  and member, unless the point's major went up with a translation (§4).

**How: a type-assignability test against the last release's declarations**, not api-extractor's reports. The kits'
`.d.ts` at the last release (from npm once published; built at the release's tag before then) and today's are put side
by side in a generated TypeScript file, one assignment per type in each direction its point's kind asks
(`const given: Old.PageContext = null! as New.PageContext`), and `tsc` reads it. Which direction a type takes is said
in its declaration (`@given`, `@contributed`; both: invariant), the default by its point's kind (a service given, a
contribution point's type contributed). api-extractor's reports say a type changed, not whether the change breaks an
old consumer or an old provider, and need a person to read them; the assignment says exactly that, and fails a
release by itself.

**Frozen test components (the follow-up).** For each major of each point, component-test keeps a small component built
against it, its built output committed; CI runs every one against today's host, so "the old major still works" is a
tested claim. One per kit at its current major to start.

## Steps

1. **This step**: the record; the kits split, with feature-kit's leftovers moved out; the ProseMirror kit; the two
   cheap point splits; loose peer ranges and `check` to match.
2. **The follow-up merge**: the release check (§7), the frozen test components, and the first translation harness (§4),
   exercised by a test point (`test.example` 1 and 2) until a real major needs one.

## Step 1, as built

Built on `worktree-kits-split`, as §1, §3, §5 and §6 say, with these particulars:

- **The kits.** `packages/host-kit`, `page-kit`, `theme-kit`, `language-kit`, `platform-kit` and `prosemirror-kit`,
  each 1.0.0, made by moving the files `git mv` (so their history follows them); each has its `points.ts` and exports
  `POINTS`. feature-kit is 6.0.0 with `.`, `/storage` and `/workspace`; its `points.ts` keeps `PointVersion`, `serves`
  and `versionParts` alone. format-kit is 5.0.0, its peers `prosemirror-model` alone. theme-kit's and language-kit's
  `points.ts` carry their own `versionParts` and import nothing of Kuraa's.
- **The renames.** Every import of `feature-kit/host`, `/client`, `/theme`, `/language`, `/platform`, of
  `format-kit/prosemirror` and of `feature-kit/shared-modules.json` renamed, in 424 files; what moved from feature-kit's
  main entry (credentials, downloads: host-kit; sync: page-kit) imported from its kit where it was imported from
  feature-kit. Each package's dependencies follow what it imports; every kit peer is `>=` its major.
- **The tests' tables.** feature-kit's tests of the theme, the language pack, the platform and `foldCase` moved with
  their files. The host's table of points offered (`manifest-schema.ts`, `OFFERED`) is the union of the kits';
  component-test's is `src/kits.ts` (`KIT_POINTS`, `KITS`), and its peer check names, for a `platform.*` point,
  platform-kit or page-kit (which gives it as `ctx.platform`).
- **The lint.** feature-kit imports only the kernel; host-kit only feature-kit and the kernel, and no
  `prosemirror-state` or `-view`; theme-kit and language-kit nothing of Kuraa's; page-kit no Vue; format-kit no
  `prosemirror-state` or `-view`; prosemirror-kit only format-kit and the kernel.
- **The brief, against the code.** The editor's seven points: four had left, three stay (§1). `kuraa.backups` could not
  move whole to the host's name: the page names a core service by its member (`CoreHost.backups` →
  `kuraa.backups`), so the host's point took the new name (§5). Local `main` had nothing new when the renames were
  checked again before this step was finished: the formats' seals had not landed, so none of their files needed them.
- **The host takes `prosemirror-state` itself.** It shares it with host halves, and had it through feature-kit, which
  no longer depends on it; its shared build (`host-shared.mjs`) and Bare's look through page-kit too.
- **Not built here**: `SERVED` and the side-by-side majors (§2, needed only at a point's first major after publishing),
  the translations and their harness (§4), the release check (§7), the frozen test components, and the point splits
  proposed in §5 and §6; all in step 2 or merges of their own.

## Step 2, as built

Built on `worktree-434-step2`, as §2, §4 and §7 say, with these particulars:

- **`SERVED` and the translations, in every kit.** Each kit's `points.ts` (run-kit's `base.ts`) exports `SERVED` beside
  `POINTS`, empty, and each kit's `src/translate/index.ts` its `TRANSLATIONS`, empty: no point has had a major since a
  publish. feature-kit's `translate.ts` is what they share: `ServedPoints`, `translation()` (a step from a major to the
  next, `given` and/or `contributed`), `pointsServed()` (the kits' tables merged), `servedBy()` (the newest or the older
  major that serves a version asked), `givenAs()` (what the host gives, down through each step's `given`),
  `contributionAsNewest()` (a contribution of an older major wrapped up through each `contributed`, its token the
  newest's, the same object each time so that what is made from it is made once) and `servedProblems()` (each older major
  below its point's newest, once, with a step for each major up to it). theme-kit, language-kit, format-kit and
  prosemirror-kit depend on no other kit, so their `TRANSLATIONS` write the step's shape out.
- **The harness, the host's and the page's.** The host's tables are `CORE_POINTS` (`manifest-schema.ts`, exported from
  the host; `OFFERED` is its `offered`); `manifestProblem` takes a version an older major serves; `HostFeatures` takes
  the tables (a test gives its own: the host's `points` option) and gives a host half its context (`kuraa.host`) and a
  core service in the major its manifest names, and reads the contributions to the core's points (`toCore`, now
  public), to a component's own (`contributions`) and to the code points (`run-providers.ts`) wrapped into the newest.
  Person parts the same. On the page, `packages/client/src/pointsServed.ts`: `PAGE_SERVED`, `unservedOnPage` (the
  loader's refusal) and `pageAsServed`, which wraps a page half whose manifest names an older major: its context, each
  core service it asks for, and its contributions. The component clients the host lists say what each `uses` (where it
  names any), so the page knows the major of a service asked for.
- **Not built: a component's own points' majors.** A broker that is a component (`files.rows`) has no `SERVED` or
  translations: its manifest says one version it provides. The kits' points are what outside authors meet first; a
  broker's majors side by side would need its manifest to say what it serves and its contract to carry the steps (its
  `extensionPoint` token is where they would go), a step of its own when the first one needs it.
- **The test point.** `test.example` 1 and 2 is in the tests, not in a kit: feature-kit's `translate.test.ts` (three
  majors, both directions, a chain, the problems) and the host's `points-served.test.ts` (a component naming
  `test.example` 1 given the core's service in the old shape, its contribution read in the new with its default; and
  `kuraa.host` made 6.0 for the test, a host half naming 5.0 given its context through a step).
- **Kits' run-time exports stay backward compatible (§4, the first way).** Nothing here needed a frozen old run-time:
  the harness shapes the objects the host gives and reads, and the release check (below) refuses a run-time export gone.
- **`check` knows it.** A tag naming an older major still served is a member of that major's declarations (the old
  declarations beside the new, each member tagged with its major, its .0 ones too, as §2 says); a component using
  members of a major its manifest does not name is told so, and one naming a major only served is told to build against
  the newest (`sources.ts`, `KITS_SERVED` in `kits.ts`; its tables injectable, `PointTables`).
- **The release check: `pnpm compat` (`scripts/compat.ts`).** The kits' declarations are committed in
  `compat/declarations/`: each kit's bundled declarations as its build writes them (`scripts/contract-types.mjs`, whose
  bundling is now a function, `bundleDeclarations`, its shared chunks named without a hash), their imports of other kits
  made relative, and `kits.json`, each kit's `POINTS` and `SERVED`. `pnpm compat --write` writes them, and `pnpm compat`
  refuses where they are not the kits' own, so every change to a kit's declarations or points commits them, as
  `pnpm schemas` does the schemas. **The baseline** is that folder at the last release (the newest tag `v*` that has
  it), and until a release carries it, at the first commit that has it: this step's, the kits' declarations as they
  are now. Versions and whether a kit is published are each side's `package.json`'s, so a release commit, which sets
  versions alone, leaves the folder as it is. The comparison is tsc's over a generated file of assignments (§7): what the
  host gives (the default, or `@given`) new to old, what components give (`@contributed`, a type an exported
  `ExtensionPoint<…>` carries, a `define…`'s parameter: theme-kit's `Theme` and language-kit's `LanguagePack` are tagged)
  old to new, a function's or a constant's type new to old; every point offered or served still served; no exported
  type or run-time export gone. A unique symbol both sides declare alike is made one, as two declarations of it never
  fit. **A break is refused**, saying the kit, the declaration and tsc's words, unless its kit was not yet published in
  the baseline (`"private": true`: told, not refused, as merit over compatibility holds until then; `--strict` refuses
  those too), or its kit's major went up and the declaration names (`@since`) a point whose old major is served (let
  through, and told). **Wired** in CI's Check workflow (after the typecheck, with the history and tags fetched) and in
  `pnpm release` (`--release <last> <commit>`: both as git has them, nothing built). Tested by
  `packages/component-test/test/compat.test.ts`: the committed folder the kits' own and fitting itself, and a small
  kit's breaks of each kind refused, what is no break let be, an unpublished kit's told, a kit major's let through.
- **Frozen test components.** `packages/component-test/frozen/<kit>-<major>/`, one for each kit with points at its
  current major: `host-kit-1` (a host half's route, with feature-kit 6's `defineRoute`), `page-kit-1` (the shell's
  menus), `platform-kit-1` (the device's haptics), `theme-kit-1`, `language-kit-1`, `format-kit-5` (a type of lines),
  `prosemirror-kit-1` (an editor module's plugin) and `run-kit-1` (a device's tool). Each built once by the template's
  build into `built/` (`frozen/build.mjs`, which refuses one built already), committed, and run by
  `packages/component-test/test/frozen.test.ts` against today's host (loaded, checked, its route, types, theme,
  language, tool) and today's page (each page half through `pageAsServed`, on the fakes). At a point's major a new one
  is built beside the old, and the old kept. feature-kit, the base, has none of its own: every one with code uses it.
- **The point audit (§5, §6): no split here.** None is cheap, and none of the proposed is needed by this step. Each with
  a recommendation:
  - `kuraa.page` into the base, `kuraa.page.files`, `kuraa.page.window` and `kuraa.drag`: before the first publish, a
    merge of its own (large: every member tagged, the page gating each point, every page half's manifest);
    `kuraa.drag` first, as a third-party library's shape is the likeliest to break.
  - `kuraa.host` into the base, `kuraa.host.person`, `.credentials`, `.downloads`: before the first publish, a merge of
    its own (large, as `kuraa.page`'s).
  - `shell.providers` into a point per provider (each a slot already): before the first publish, a medium merge (the
    page's provider lookup gating by point, the six providers' manifests).
  - `shell.tabs` into `shell.tabs` and `shell.document-surface`: before the first publish, a medium merge.
  - `kuraa.code`: left whole, as §5 says, until its runner changes on its own. A split after publishing need not be a
    major where the old point keeps its members: the new points are additions.
  - ProseMirror's types in page-kit (§6): with `kuraa.page`'s split, into prosemirror-kit's point.
  - **The brief, against the code: the base's ProseMirror.** §6 says feature-kit names `prosemirror-model` because
    `/workspace` re-exports the word counts. Its main entry names it too: the document types it re-exports from the
    kernel (`DocumentType`, `ParsedDocument`, `MergeResult`, …) are ProseMirror's schemas and nodes. Moving the words
    alone would leave the base naming it; freeing the base means moving those types to format-kit as well, which
    host-kit and page-kit would then depend on (host-kit imports only feature-kit and the kernel today). Not cheap: a
    merge of its own, before the first publish if at all.
- **Beside this step**: 0426's end (`worktree-426-end`, `worktree-seal-format-rmarkdown`) removes the `unsealed` mark's
  machinery from the lint and component-test; whichever merges second resolves. A merge that changes a kit's
  declarations runs `pnpm compat --write`, and a conflict in `compat/declarations/` is resolved by running it again.


## §5 split: `kuraa.drag`, as built

Built on `worktree-split-drag`, the first of §5's splits in the owner's order (`kuraa.drag`, `shell.providers`, the rest
of `kuraa.page`, `kuraa.host`), with these particulars:

- **The point.** `kuraa.drag` 1.0 in page-kit's `POINTS`: `PageContext.drag` and the types it exposes (`PageDrag`,
  `DragItem`, `DragTarget`, `Dragged`, `DragProgress`, `DropPlace`, `DragHitbox`, `DragEdge`, `TreeInstruction`,
  `TreeItemMode`), each tagged `@since kuraa.drag 1.0`, its .0 members too, so that `check` sees their use.
- **File drags stay with `files`** (`kuraa.page` now, `kuraa.page.files` once the next split makes it), as §5's table
  has them: `files.dragFile`, `files.dropTarget`, `FileDrag`, `FileDropTarget`, `FILE_DRAG`, and what was dropped from
  the computer (`DroppedItem`, `droppedItems`, `droppedFiles`). They are the core's own shapes (a path, ⌥, where the
  pointer is), made with the page's drags but showing none of Pragmatic's, so a break in Pragmatic's does not reach
  them; and a component that drags files to the panes alone (the sidebar's header, the links' and the editor's ⌥-drops)
  then needs no `kuraa.drag`. On the page they are made with the part's drags whatever its manifest names.
- **The gate, on the page** (`packages/client/src/features.ts`, `gatedDrag`): each of `ctx.drag`'s members refuses,
  saying so, where the part's manifest does not name `kuraa.drag`. Asked as each is used, not as the context is made
  (a context is made for every part), and passed where the host has not said the manifest yet: files' tree is a
  navigation part, which draws (its rows made items and targets) before the host has said how features stand, as its
  own services are given then. The host gives nothing of drags, so it gates nothing. component-fakes'
  `fakePageContext` gives `ctx.drag` to any part, as it gates nothing by points but services and `may`.
- **The manifests.** corkboard, files, sets and theme-editor require `kuraa.drag` 1.0 (theme-editor beside the drag
  seals: its fonts are dropped through `ctx.drag`); found by a search for `ctx.drag` and the drag types. Every one of
  Kuraa's own manifests, the template's and the tests' fixtures name `kuraa.page` 6.0; the frozen components keep 5.0,
  as they were built.
- **`kuraa.page` 6.0, 5.0 served.** page-kit's `SERVED` is `{ 'kuraa.page': ['5.0'] }`, and its first translation is
  `src/translate/kuraa-page-5.ts`. 6's context has the same shape as 5's (`PageContext5` is an alias of `PageContext`,
  tagged `@since kuraa.page 5.0`): what changed is who is given `drag`, not what it is. So the step's `given` is the same
  object, and the step says which points 6 left 5's members to: **`names`**, a field this split adds to a step
  (`PointTranslation.names`, `{ 'kuraa.drag': '1.0' }`). A `given` function could not do it alone: it maps the newest
  context, whose `drag` refuses a part that names no `kuraa.drag`. feature-kit's **`namedAs`** gives what a manifest
  names as the newest reads it, the points its older majors' steps name added; the page asks it wherever it asks
  whether a manifest names a point (`namesPoint`), and `check` reads it (`versionProblems`), so a component built
  against `kuraa.page` 5 that uses `ctx.drag` is given it and is told only to build against the newest.
  `servedProblems` says where a step names a point no kit offers.
- **How the next split extends it.** `kuraa.page` 6.0 has not been in a release (the last, v0.24.0, carries 5.0 in
  `compat/declarations/`), so the rest of `kuraa.page`'s split amends 6.0 and this step rather than making 7.0: it adds
  its points (`kuraa.page.files`, `kuraa.page.window`) to the step's `MOVED`, tags their members, gates them on the page
  as `drag` is gated, and changes `given` only where 6's shape stops being 5's (a member renamed or reshaped, not just
  moved). A part naming 5 is then given all of them; one naming 6 names each it uses.
- **`definePage`** was tagged `@since kuraa.page 5.0`; it is now `@since kuraa.page 6.0`. With 5.0 served, a 5.0 tag
  makes it a member of 5's declarations alone (§2), and `check` would tell every component naming 6.0 that it uses a
  member of 5.
- **The kit's version** is the release's: `kit-versions.mjs` takes page-kit to its next major (2.0.0) for `kuraa.page`'s,
  so the frozen `page-kit-1` is the component built against `kuraa.page` 5. No frozen component is built for 6.0 here:
  6.0 is amended by the next split before a release carries it; one is built once it has (§7: one for each major).
- **`pnpm compat`**: the declarations written again (page-kit's tags and `PageContext5`, feature-kit's `names` and
  `namedAs`, `kits.json`'s `kuraa.page` 6.0, `kuraa.drag` 1.0 and `SERVED`); page-kit's `POINTS` changing is told, not
  refused, as page-kit is not yet published.

## §5 split: `shell.providers`, as built

Built on `worktree-split-providers`, the second of the owner's ordered splits (after `kuraa.drag`, merged into it
before it was finished), as §5 proposed:

- **A point per provider, each 1.0 in page-kit**, named by what each does, each a slot as before (0417 §7):
  `shell.popup-menus` (the page's menus drawn another way, a device's slot), `shell.citing` (the editors' @),
  `shell.search` (the workspace's search), `shell.open-link` (a link followed in a document), `shell.folder-text` (a
  folder's text, one choice with the host's `kuraa.folder-text`) and `shell.theme-editor` (no slot: each in use is
  offered in Settings › You). The list in §5 matched the code: six members, nothing missed.
- **Each contract an object**, so a later member can be optional rather than a major (§7's direction rule): the search
  and the theme editor are what they were (`ShellSearch`, `ThemeEditorPanel`), the pop-up menus `{ draw }`, and the
  three functions keep their names inside one (`{ citing }`, `{ openLink }`, `{ folderText }`), so an old contribution
  maps across member for member. Tokens and interfaces tagged `@since shell.<point> 1.0`. `SearchField` and the theme
  editor's context stay untagged as they were: navigation (the sidebar) gives the first, and tagging it would ask the
  sidebar to name `shell.search`.
- **The page gates by point**: it reads each slot from its point (`SLOT_POINTS`, `packages/client/src/pointsInUse.ts`),
  a contribution used only where its manifest names that point, else refused and said in Settings › Components, as for
  the shell's other points. Library, links, popup-menus, search, subdocuments and the theme editor name theirs.
- **`shell.providers` is retired, not majored.** All six members left, so a 2.0 would be a point with nothing in it,
  offered in the schema and Settings for no use and inviting new code to name it. Instead it leaves `POINTS` and stays
  in `SERVED` at 1.0. 0434's machinery had nothing for a point served but no longer offered (`servedProblems` called it
  a fault; a translation went from a point's major to its next; the drag split's `names` says the points a major's
  members left for, but of a point still offered, and moves no contribution), so it gained one, in feature-kit's
  `translate.ts` beside the rest: **a retirement** (`retirement(point, from, into, split)`), a retired point's last
  step. Its `names` are the points its members went into, read by `namedAs` as the drag split's are (so the page's
  `namesPoint` takes a manifest naming `shell.providers` 1.0 to name `shell.citing` and the rest, with no gate of its
  own); its `split` makes an old contribution into contributions to them. `contributionsAsNewest` reads a contribution
  to a retired point as those (each then as `contributionAsNewest` makes it), `retiredInto` lists the points, and
  `servedProblems` checks a retirement.
  page-kit's is `src/translate/shell-providers-1.ts`. It is a provider contract alone: a retired point gives nothing to
  translate down to. A contribution to it made from a context (`contributeOpened`) is passed over, as the page takes
  none.
- **Where it is read**: the page's harness (`pageAsServed`) wraps a page half naming `shell.providers` 1.0, and its
  refusal reads the points a retired one went into as named (`namesPoint`, through `namedAs`); the host's `manifestProblem` takes
  `shell.providers` 1.0 and refuses another major, saying what it was split into; `check` reads `@since shell.providers
  1.0` as the retired major's members, says a manifest naming it should build against the new points, and wants
  page-kit among its peers.
- **The old declarations stay** (`SHELL_PROVIDERS`, `ShellProviders`, `ProviderSlot`, tagged `@since shell.providers
  1.0`), until a planned major of page-kit (§2). `ctx.provider(slot)`, a member of `kuraa.page`, keeps its type over
  `ShellProviders`: retyped now, the page's context would no longer fit an old component's view of it (`pnpm compat`
  said so of `Page` and `definePage`), so it is retyped at that major.
- **Tested** by a frozen page half built against page-kit 1 before the split (`frozen/page-kit-1-providers`: a
  folder's text and links it opens, through `shell.providers` 1.0), run through today's page harness; feature-kit's
  translate tests (a retired test point, stepped up and split); the page's slot tests; the host's manifest test.
- **One major per release**: `shell.providers` had no major since v0.24.0, so this split made none; a later split in
  this round has nothing of it to amend. `pnpm compat` tells (page-kit is unpublished) that page-kit's `POINTS` lost
  `shell.providers`; once published, such a change is let through only with the kit's major and the point served.

## §5 split: `kuraa.page.files` and `kuraa.page.window`, as built (with §6's ProseMirror out of page-kit)

Built on `worktree-split-page`, the third of the owner's ordered splits (after `kuraa.drag` and `shell.providers`, the
second merged into it before it was finished), as §5 and §6 proposed:

- **The points.** `kuraa.page.files` 1.0 and `kuraa.page.window` 1.0 in page-kit's `POINTS`. Files: `PageContext.files`
  and `PageFiles`, `DocumentFiles`, `FileDrag`, `FileDropTarget`, `FILE_DRAG`, `Elsewhere` (only `files.elsewhere()`
  gives it), and what was dropped from the computer (`DroppedItem`, `DroppedFile`, `droppedItems`, `droppedFiles`), as
  the drag split left them with files. Window: `PageContext.window` and `PageWindow`, `FeatureWindow` and its types
  (`WindowAnchor`, `WindowMenuItem`, `WindowChoice`, `WindowClosing`, `WindowTransient`, `WindowMount`,
  `PopoverOptions`, `DialogOptions`), `EditorCommand`, `PaletteCommand` and `SettingsPlace` (only the window's
  `commandList()` and `openSettings()` take them). Each tagged `@since <point> 1.0`. Types the shell's points share
  (`NavigationFile`, `MatchTarget`, `OpenIn`, `FileMark`, `ComponentKind`) stay the base's.
- **`kuraa.page` 6.0 keeps the base**: who, how it stands, its settings for the workspace and for you, its routes,
  notices, the services and providers it names, the device's budget and moments, contributions, `styles`. §5's table
  was right about `styles` and the budget: `styles` is what a part gives back (`PagePart.styles`), not a member of its
  context, and the budget (`budget()`, `onBudget`) is two members every part may read, unrelated to files or the window,
  too small for a point of its own.
- **The gate, on the page**: drag's (`gatedDrag`) made general, `ofPoint(id, point, doing, points, part)`
  (`packages/client/src/features.ts`), which wraps each function of `ctx.drag`, `ctx.files` and `ctx.window` to refuse,
  saying so, where the manifest does not name the point; asked as each is used, passed where the host has not said the
  manifest yet (navigation parts), as drag's was. `fakePageContext` gives them to any part, as it gives `ctx.drag`.
- **The manifests.** Found by `check` itself (every component's sources read with the new tags), and a search of `.vue`
  templates, which `check` does not see (none used them there without the script too): 33 components name one or both
  (`requires`), the e2e marks example (`tests/e2e/serve.ts`, feature-example) the window. And annotations, which
  `check` could not see: it hands its whole context to the kinds of annotation (`{ ...ctx, ...document }`), and
  comments and coding open cards and files through it (the browser tests found it: comments' box refused). find names `kuraa.prosemirror`
  too (below), with prosemirror-kit among its dependencies.
- **`kuraa.page` 6.0 amended, not 7.0.** No release has carried 6.0 (v0.24.0's `compat/declarations/` has 5.0), so its
  step (`translate/kuraa-page-5.ts`) gained the points in `MOVED`: a component naming 5 is given `files`, `window` and
  the window's ProseMirror members as before. `PageContext5` stays an alias of `PageContext`, as 6's shape did not change.
- **§6, ProseMirror out of page-kit.** page-kit imports nothing of ProseMirror's packages now (lint: `restrictRegex
  ('^prosemirror-')` on page-kit), and its `package.json` names none of them; its ProseMirror types come through
  prosemirror-kit, so a ProseMirror major is that kit's alone (its peers), not page-kit's. prosemirror-kit gained
  `EditorView` (prosemirror-view's, by the kit's name) and `ProseMirrorRoom` (moved from page-kit, gone from its exports:
  only the client and the fakes imported it), both `@since kuraa.prosemirror 1.2`; `kuraa.prosemirror` is 1.2. The
  members that carry them were moved into the point by their tags, each `@since kuraa.prosemirror 1.2`: the window's
  `overEditor` and `open`'s `editor` option (part of `kuraa.page`'s amended major), a room's `prosemirror`, and the
  formats' `editor` (`FormatEditor` was prosemirror-kit's already). The last two took members from points that were not
  being majored, so **`kuraa.rooms` 2.0 and `kuraa.formats` 2.0**, 1.0 and 1.1 served, each with a step
  (`translate/kuraa-rooms-1.ts`, `kuraa-formats-1.ts`) whose `names` give a component naming the old major
  `kuraa.prosemirror` 1.2, its service the same object; their other members retagged 2.0 (a 1.x tag would make them
  members of the served major alone), their old declarations aliases (`RoomsService1`, `FormatsService1`). Only
  text-editor uses either; its manifest names `kuraa.rooms` 2.0, `kuraa.formats` 2.0 and `kuraa.prosemirror` 1.2 (it
  named 1.0 while using 1.1's `glyph`: fixed). The page gates none of the ProseMirror members by `kuraa.prosemirror`:
  the point is not new, and each is reached through a member already gated (the window, the rooms', the formats').
- **Left, for `shell.surfaces`, `shell.menus` and `shell.tabs`**: the open document's view (`SurfaceDocument.view()`),
  a surface's (`SurfaceFrame.editor`), the ⋯ menu's (`DocumentMenuContext.view()`) and a document tab's
  (`OpenDocument.view()`, which the other two read) stay their points' members, typed with prosemirror-kit's `EditorView`. Moving them
  is a major of each of those points and would have every surface beside the document (words, outline, inspector,
  comments, read-aloud, onetext, …) name `kuraa.prosemirror`: the document tab's is for `shell.tabs`' split
  (`shell.document-surface`), and the surfaces' and menus' with it or a merge of their own.
- **`check` sees an optional parameter's properties.** A property written in an object literal given where a kit's
  type is asked for is a use of it; the type of an optional parameter (`o?: { editor?: EditorView }`) includes
  `undefined`, so its properties were not found. `contextualMember` reads the type without it (`getNonNullableType`):
  that found find's `editor`, and nothing else in the repository.
- **`pnpm compat`**: the declarations written again; told, not refused (page-kit and prosemirror-kit unpublished):
  page-kit's `POINTS`, `ProseMirrorRoom` gone from page-kit, prosemirror-kit's `POINTS`.

## §5 split: `kuraa.host`, as built

Built on `worktree-split-host`, the fourth of the owner's ordered splits (after `kuraa.drag`, `shell.providers` and the
rest of `kuraa.page`, the last merged into it before it was finished), as §5 proposed and the drag split built it, on
the host's side:

- **Three points, each 1.0 in host-kit**: `kuraa.host.person` (a feature's part for its person: `HostFeature.person`,
  `PersonContext` and its own members, `PersonPart` with its routes, services and contributions, 0427 §5's H8a),
  `kuraa.host.credentials` (`HostFeature.credentials`, `FeatureCredential` with `seat`, `GivenCredential`,
  `credential(name)`, `onCredentialsChange`, and `credentials.ts`'s `CredentialAccount`, `CredentialContext`,
  `CredentialDeclaration`, `CREDENTIAL_NAME`) and `kuraa.host.downloads` (`HostFeature.downloads`, `download(id)`, and
  `downloads.ts`' `Download`, `DOWNLOAD_ID`, `DownloadState`, `GivenDownload`). Each member and type tagged `@since
  <point> 1.0`, so that `check` sees its use. §5's list matched the code.
- **Kept files and rounds stay `kuraa.host`'s.** §5 placed neither. By the rule (a break in one member majors the whole
  point) and by who uses them: `kept` (both of a workspace part's, `{ yours: true }` among them, and a person part's),
  `Kept`, `KEPT_NAME`, `format` and `migrate`, and `every`, `serial`, `Round`, `RoundOptions`, are used by workspace parts
  and person parts alike, in most of Kuraa's host halves (rounds: annotations, code, coding, compile, devices, library,
  links, read-aloud, search; kept files more still). They are the core's own small shapes, carrying no library's, as
  stable as the rest of the base (settings, `service`, `tell`); a point of their own would be named by nearly every host
  manifest and keep nothing apart. So the base is settings, storage and kept files, routes, edits and rounds.
- **Left in the base**: `HOST_PATTERN` and `hostListed`, in `credentials.ts` but what a manifest's `hosts` are read by
  too (`may: network`); and `defineHost`, untagged (unlike `definePage`, it carried no `@since kuraa.host 5.0` to move).
- **The declarations' shapes are the points'.** `CredentialDeclaration` is also what a kind of device and a kind of
  backup declare, and `Download` what a renderer declares (run-kit's `downloads`): tagged with their points, so a
  component writing them names the point. render-pandoc's renderer writes `Download`, so it requires
  `kuraa.host.downloads` though the host gates no renderer's downloads by it (they come through `kuraa.run.renderers`):
  named for its versions, as a break in `Download` majors that point.
- **The gate, on the host** (`packages/host/src/features.ts`), the smallest that mirrors the page's `gatedDrag`:
  `HostFeatures.names` reads what a manifest names through feature-kit's `namedAs`, as the page's `namesPoint` does (so
  `kuraa.host` 5 names the three); `gives(id, point)` passes a host half the host has no manifest for (a test's), as
  `gatedDrag` passes where the host has not said a manifest yet; `refuseUnnamed` throws, saying which point to name. The
  host knows every manifest as it loads the features, unlike the page, which makes a context for every part first, so
  what a host half declares is gated there: a `person`, `credentials` or `downloads` declared without its point is left
  out of the feature as loaded, said in the log (no part for the person, no credential row, no download listed, none of
  its credentials' `hosts`). What a context gives is gated as it is used: `credential`, `onCredentialsChange` and
  `download` refuse, in a workspace part's context and a person part's, before saying the name is not declared.
  component-fakes' host contexts give them to any part, as its page contexts give `ctx.drag`.
- **The manifests.** Every host manifest names `kuraa.host` 6.0; `check`, run over every component, said which use the
  three: `kuraa.host.person` cover, device-remarkable, devices, library, read-aloud, references, references-zotero,
  voice-cloud, voice-kokoro (and references-file's own `MANIFEST`); `kuraa.host.credentials` cover, device-remarkable,
  references-zotero, voice-cloud (references-file); `kuraa.host.downloads` read-aloud (its contract's `GivenDownload`),
  render-pandoc, voice-kokoro. Loading each component's host half with its manifest left nothing out. sync-git declares a
  kind of backup's credential through `BackupKind.credential`, writing no tagged name, so `check` asked nothing of it
  (since fixed: below); devices' contract carries a kind's `CredentialDeclaration` the same way (wrong: a kind of device
  has had no credential since 0427's Devices step, 1e6e61eb, its pairing its provider's own `HostFeature.credentials`).
  The template, the fixtures, the tests' and the e2e specs' manifests name 6.0, and the three where their features use
  them.
- **`check` sees a type reached through another type's member** (after the review of 0.24.0's follow-ups): a member
  used, read or written where a kit's type is asked for, is a use of the types its declared type names too
  (`BackupKind.credential?: CredentialDeclaration`), so a point a type is tagged with is asked for where only its
  members are written (`credential: { label, check }`). It found sync-git alone, which names `kuraa.host.credentials`
  1.0 now (component-test's `acme-backup-kind` fixture checks it).
- **`kuraa.host` 6.0, 5.0 served.** host-kit's `SERVED` is `{ 'kuraa.host': ['5.0'] }`, its first translation
  `src/translate/kuraa-host-5.ts` (`KURAA_HOST_5`): the same context (`WorkspaceContext5`, an alias of `WorkspaceContext`
  tagged `@since kuraa.host 5.0`), its `names` (`MOVED`) the three points at 1.0. No machinery was added: the drag
  split's `names` and `namedAs` were enough. The host's `points-served.test` puts its own marking step for
  `kuraa.host` 5 before the kit's (the first step found is taken), and tests the split: a feature naming the three, one
  naming `kuraa.host` 6 alone (left out, said, refused) and one naming 5 (given all).
- **The frozen component**: `frozen/host-kit-1-person`, built against host-kit 1 before this change (its own commit): a
  person part, a credential and a download through `kuraa.host` 5.0 alone, run by `frozen.test` against today's host,
  its workspace part on component-test's host and its person part on one that manages its person.
- **One major per release**: `kuraa.host` 6.0 has not been in a release (v0.24.0 carries 5.0), so a later change before
  the next release amends 6.0 and this step rather than making 7.0. `kit-versions.mjs` takes host-kit to its next major
  (2.0.0) for it, so the frozen `host-kit-1` and `host-kit-1-person` are the components built against `kuraa.host` 5.
- **`pnpm compat`**: the declarations written again (the tags, `WorkspaceContext5`, `kits.json`'s `kuraa.host` 6.0, the
  three points and `SERVED`); host-kit's `POINTS` changing is told, not refused, as host-kit is not yet published.

## §5 split: `shell.tabs` and `shell.document-surface`, as built

Built on `worktree-split-tabs`, the fifth and last of the owner's ordered splits (after `kuraa.drag`, `shell.providers`,
the rest of `kuraa.page` and `kuraa.host`, the last merged before it was begun), as §5 proposed:

- **`shell.document-surface` 1.0, in page-kit**: what draws a document in its tab. A surface is now a contribution to
  `SHELL_DOCUMENT_SURFACE` (`DocumentSurface`: `id`, `label`, `opens`, `mount`, `version`, without 1's `shows:
  'document'`); with it the frame the shell gives it (`DocumentTabFrame`), the open document it gives back
  (`OpenDocument`), what to reveal (`Reveal`) and a past version (`DocumentVersionFrame`, `DocumentVersionCommit`), each
  tagged `@since shell.document-surface 1.0`. The frames keep their names: they are still a tab's, and renaming them
  would have renamed component-test's fakes (`fakeDocumentTabFrame`) for nothing. §5's list matched the code; it did not
  say that the open document, which other surfaces read, goes with the surface: it does, as the surface makes it.
- **`OpenDocument.view()` is `kuraa.prosemirror` 1.2's** (§6), tagged so as the page split tagged the window's
  `overEditor`. The other members carrying ProseMirror's view were left where they are (the last item).
- **`shell.tabs` 2.0**: a folder's view and a page alone, `SHELL_TABS_2` and `Tab2`; `FolderTab`, `PageTab` and their
  frames retagged `@since shell.tabs 2.0` (a 1.x tag would make them members of the served major alone). 1's
  declarations stay beside them, tagged `@since shell.tabs 1.0` (`SHELL_TABS`, `Tab`, `DocumentTab`, now
  `DocumentSurface` with `shows: 'document'`, the same shape), until a planned major of page-kit (§2). **The new token
  takes the new name**, unlike the services' majors (`RoomsService`, `RoomsService1`), as §2 wrote it: `SHELL_TABS` is a
  run-time export, the token an old component imports from the page's one copy of page-kit, so it keeps meaning
  `shell.tabs` 1 (§4: a run-time export is never changed in meaning). `TabNavigation` stays untagged, as a navigation
  view is given it too.
- **The translation, a provider contract alone.** `shell.tabs` gives a component nothing but what `mount` is given, the
  same frames in both majors; no context reaches it. So its step (`src/translate/shell-tabs-1.ts`) is `contributed` (a
  folder's view and a page as they are) and, for the contributions that left, **`split` on an ordinary step**, which
  0434's machinery had only for a retirement: an old contribution either moves whole to the points the step names (a
  document tab made a contribution to `shell.document-surface`, each function asked as the old one's member) or stays
  and is wrapped up as any other (`movedAsNewest` in feature-kit's `translate.ts`, read by `contributionsAsNewest`, which
  every harness already calls). A retirement is told apart as a step that splits and wraps nothing up; `translation()`
  refuses a `split` without `contributed` or `names`. One made from its component's context (`contributeOpened`) is not
  looked into, as what it is is known only once made: it stays, so a document tab made that way under 1 is not read
  (none of Kuraa's is). The step's `names` (`shell.document-surface` 1.0) make a manifest naming `shell.tabs` 1 name the
  new point, so the page reads its surface (`namesPoint`, through `namedAs`) and `check` asks nothing more of it.
- **The other direction, the open document given.** Other surfaces are given the open document through members of
  points not majored here: `SurfaceDocument.opened()` (`shell.surfaces`), `DocumentMenuContext.opened()`
  (`shell.menus`), and a room is opened with a document's frame (`RoomsService.open`'s `tab`, `kuraa.rooms`). They stay
  their points' members and **are not gated at call time** by `shell.document-surface` (`ofPoint` was not needed): what
  moved is the type, not those members, and gating them would refuse, with no translation, a component built against
  `shell.surfaces` 1 that reads the open document without writing its type's name, which `check` never asked to name a
  point. A component writing `OpenDocument` or a frame's name is asked by `check` to name `shell.document-surface`, as it
  was asked to name `shell.tabs` 1 before; one built against 1 names `shell.tabs` 1 and so names the new point too.
- **The gate, on the page**: the page reads surfaces from `shell.document-surface` alone (`tabsOf`,
  `packages/client/src/pointsInUse.ts`; `READ_POINTS` lists both points), taking one only from a component whose
  manifest names it, and saying so in Settings › Components otherwise, as for every point it reads; folders' views and
  pages from `shell.tabs` 2.
- **Which components give or use a surface.** text-editor is the only one that gives one: the formats with a view of
  their own (format-pdf, format-image, format-office) give their format's view through `kuraa.format` (`defineFormat`'s
  `view`, drawn by `shown.view`), and format-pandoc and format-rmarkdown an editor module (`kuraa.prosemirror`), none a
  document surface; so their manifests are unchanged. text-editor gives `SHELL_DOCUMENT_SURFACE` and names it instead of
  `shell.tabs`. `check` over every component found the readers: composition and words, which count the open document's
  words (`OpenDocument`, and its `view()`), name `shell.document-surface` and `kuraa.prosemirror` 1.2 (prosemirror-kit
  among their dependencies), words in place of `shell.tabs` 1.0. corkboard, devices, library, onetext, search and sets
  contribute to `SHELL_TABS_2` and name `shell.tabs` 2.0.
- **One major per release**: `shell.tabs` was 1.0 in v0.24.0's `compat/declarations/`, and no earlier split in this
  round majored it, so 2.0 is new; page-kit already goes to its next major (2.0.0) for `kuraa.page`'s, so
  `kit-versions.mjs` needs nothing more. A later change before the next release amends 2.0 and this step.
- **The frozen component**: `frozen/page-kit-1-tabs`, built against page-kit 1 before this change (its own commit): a
  folder's view and a document surface through `shell.tabs` 1.0, run by `frozen.test` through today's page harness (its
  folder's view read as `shell.tabs` 2's, its surface as `shell.document-surface`'s, drawn with a frame and giving the
  open document back).
- **`pnpm compat`**: the declarations written again; nothing told of this split, as 1's declarations kept their shape
  (feature-kit's `split` on a translation is an optional addition).
- **Left, a recommendation for the owner: the surfaces' and the menu's views.** `SurfaceFrame.editor`,
  `SurfaceDocument.view()` (`shell.surfaces`) and `DocumentMenuContext.view()` (`shell.menus`) still hand out
  prosemirror-kit's `EditorView` as their points' members, so a ProseMirror major is still a major of those two points.
  Tagging them into `kuraa.prosemirror` 1.2, as `OpenDocument.view()` now is, would take `shell.surfaces` and
  `shell.menus` to 2.0, each with a step whose `names` give `kuraa.prosemirror` to a component naming 1 (as
  `kuraa.rooms`' does); move 25 manifests to the new majors (21 name `shell.surfaces`, 22 `shell.menus`); and have five
  more components name `kuraa.prosemirror`, each with prosemirror-kit among its dependencies (measured by tagging them
  and running `check`: comments, feature-example, inspector, outline and read-aloud; find, composition and words name it
  already); and two frozen components. Recommended: do it before the first publish, as one merge with both points, since
  it is cheap now and a major after publishing; or drop the three members for `opened()?.view()`, which carries the same
  view and is already `kuraa.prosemirror`'s, leaving `shell.surfaces` and `shell.menus` free of ProseMirror (the same
  majors, fewer members).

## §5 split: the editor views of `shell.surfaces` and `shell.menus`, as built

Built on `worktree-move-views`, after the five splits, as `shell.tabs`' note recommended and the owner chose ("do the
move", 7 December), with these particulars:

- **Why.** The shell is the broker of "the document beside you" (0418 §9): the text editor provides the document's
  surface, and side panels and menu items consume the shell's service of it through `shell.surfaces` and `shell.menus`.
  Those services handed out the provider's own shape, ProseMirror's `EditorView`, so every consumer was tied to that
  library, though only a few reach into the editor, and a ProseMirror major was a major of both points. The generic
  service stays in `shell.surfaces` and `shell.menus`; the ProseMirror-specific part is `kuraa.prosemirror`'s, named
  only by the consumers that use it.
- **Moved, not dropped.** `SurfaceFrame.editor`, `SurfaceDocument.view()` (`src/surfaces.ts`) and
  `DocumentMenuContext.view()` (`src/shell.ts`) keep their names and their meaning (the surface's own editor or the
  document beside it, not the open tab's), retagged `@since kuraa.prosemirror 1.2`, as `OpenDocument.view()` and the
  window's `overEditor` are. 1.2 is not yet in a release (v0.24.1 carries 1.1), so it takes them without a minor of its
  own. No other `EditorView` was left in page-kit's shell points; nor any other ProseMirror type: what is left naming
  prosemirror-kit is `ShellMenus.help`'s `HelpItem`, plain data of the kit's (§6).
- **`shell.surfaces` 2.0 and `shell.menus` 2.0, 1.2 and 1.0 served.** Neither had a major in a release (v0.24.1's
  `compat/declarations/` carry `shell.surfaces` 1.2 and `shell.menus` 1.0), so this makes them. Each 2's shape is 1's,
  as `kuraa.rooms` 2's is: what changed is which point the views are members of. The new tokens take the new names
  (`SHELL_SURFACES_2`, `SHELL_MENUS_2`), as `shell.tabs`' did: a token is a run-time export whose major the page reads
  (`refusal` takes a contribution of the point's major alone), so the old ones keep meaning 1 (§4). Their types keep
  their names for 2, as the services' majors did (`Surface`, `ShellMenus`, `SurfaceFrame`, `DocumentMenuContext`, …,
  retagged `@since shell.surfaces 2.0` and `shell.menus 2.0`: a 1.x tag would make them members of the served major
  alone), 1's an alias each (`Surface1`, `ShellMenus1`), the old tokens typed by them and tagged 1.0. The members
  1.1 and 1.2 added (`workspaceMenu`'s `o.chosen` and `o.workspacesOnly`) are 2.0's.
- **The translations, provider contracts alone.** The shell gives a surface nothing but its frame, and a menu's entries
  nothing but the document they are made for, the same objects in both majors; no context or service of either point
  reaches a component. So each step (`src/translate/shell-surfaces-1.ts`, `shell-menus-1.ts`) is `contributed` (the
  contribution as it is) with `names` giving `kuraa.prosemirror` 1.2, as `kuraa.rooms` 1's does: a component naming
  `shell.surfaces` 1 or `shell.menus` 1 is read through the page's harness (`pageAsServed`, `contributionsAsNewest`),
  its contribution wrapped to the 2.0 token, and its manifest taken to name `kuraa.prosemirror` (`namedAs`), so `check`
  asks nothing more of it. No machinery was added.
- **Not gated at call time** (`ofPoint` was not needed), as the page split decided for the window's, the rooms' and the
  formats' ProseMirror members. Each view is reached only through what is already gated: a surface's frame through a
  contribution to `shell.surfaces`, the ⋯ menu's document through a contribution to `shell.menus`, each refused by the
  page where the manifest does not name the point. `kuraa.prosemirror` is not a new point given only to those who name
  it, but a point named so that a ProseMirror major majors it alone: its gate is `check`'s, at build, which asks a
  component reading a view to name it. And a call-time gate would close nothing: the same view of the open document is
  `opened()?.view()` (`OpenDocument.view()`, `kuraa.prosemirror` 1.2's since `shell.tabs`' split), which that split
  left ungated; and `frame.editor` is a property, so a gate would be a getter that throws, breaking a surface that
  spreads or inspects its frame.
- **The manifests.** All 25 that named either point (21 `shell.surfaces`, 22 `shell.menus`) name 2.0 and contribute to
  the new tokens; the template, component-test's fixtures, the e2e marks example (`tests/e2e/serve.ts`) and the tests'
  manifests the same. `check`, run over every component with the views tagged, found the five `shell.tabs`' note
  measured: comments, feature-example, inspector, outline and read-aloud, each now naming `kuraa.prosemirror` 1.2 with
  prosemirror-kit among its dependencies (find, composition and words named it already). The e2e marks example names it
  too, as feature-example's manifest does.
- **The frozen components**, built against today's page-kit before any change (their own commit):
  `frozen/page-kit-1-surfaces` (`kuraa.page` 6.0, `shell.surfaces` 1.2: a surface beside the document drawing
  `frame.document.view()`'s text, one over an editor drawing `frame.editor`'s) and `frozen/page-kit-1-menus`
  (`kuraa.page` 6.0, `shell.menus` 1.0: a ⋯ menu line counting the words of `DocumentMenuContext.view()`), run by
  `frozen.test` through today's page harness, each read as 2's and named `kuraa.prosemirror` 1.2 through its step.
  page-kit's next major (2.0.0, for `kuraa.page`'s) already takes these; `kit-versions.mjs` needs nothing more.
- **`pnpm compat`**: the declarations written again; nothing told of this split (page-kit's `POINTS` told as before),
  as 1's declarations kept their shape.
- **One major per release**: a later change before the next release amends `shell.surfaces` 2.0, `shell.menus` 2.0 and
  their steps.

## `HelpItem`, the shell's own, as built

The last of page-kit's shell points naming prosemirror-kit for anything but `kuraa.prosemirror`'s members was
`ShellMenus.help`, a list of prosemirror-kit's `HelpItem` (plain data: a heading, what it is, what to type, keys, a
note). page-kit now declares its own `HelpItem`, of the same shape, in `src/shell.ts`, `@since shell.menus 2.0`, and
exports it; prosemirror-kit keeps its own for `FormatEditor.help` (`kuraa.prosemirror`'s), each saying the other's is
the same shape. The client's shortcuts sheet takes both as they are (a structural type), so nothing else changed.

- **No major of its own**: `shell.menus` 2.0 is in no release yet (v0.24.1 carries 1.0), so it takes the type, as it took
  the views' move. 1.0, served, keeps its shape: a 1.0 component's lines are the same plain data.
- **Why two, not one in a kit both use**: a point's types are its own, so that a change to one point's shape majors that
  point alone (§5). One `HelpItem` in format-kit or feature-kit would tie `shell.menus` to a point it has nothing to do
  with, which is what this ends.
- **page-kit still depends on prosemirror-kit**, for `kuraa.prosemirror`'s members alone (the editor's views).
- **`pnpm compat`**: the declarations written again; nothing new told.
