---
status: done
area: components
changes: [0146, 0196, 0326, 0369]
---
# 0403 · A component said by its manifest alone; everything it meets a point with a version

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0427](0427-run-kits-kinds-become-brokers-points.md) and [0434](0434-feature-kit-split-by-part-old-majors-served.md).
<!-- /made -->

**Status: decided by the owner (2026-12-05). Built (steps 1 to 7).** The first of the majors the
component review of 4 December led to (its §3.0; "Kuraa component review — 4 December 2026" in the field notes),
decided by the owner on 5 December: the majors now, this model, services moved to a kit of their own, style folded
into theme, Vue a required peer, platform services from components too, the kits published to npm as
`@kuraa-writer/*` with every release, once this and feature 5.0 are built. Revises 0146 (points' versions), 0196 §1
and §3 (the manifest and the stamp checked against each other; package versions following their contract), 0326 (a
version for each run kind) and 0369 (the platform as a contract a manifest names).

## Why

A component's version is said in three places, and none of them protects anyone:

- **The stamp.** `defineFeature`, `defineClientFeature` and `defineRunComponent` put the kit's own version into the
  component (`apiVersion`, `apiMinor`, a run component's `kinds`). A component from elsewhere leaves the kits out of
  its build (they are shared, 0196 step 6), so at run time it is given the host's copy, and the stamp is always the
  host's own version: the check that reads it can never refuse anything.
- **The manifest's `contracts`.** Optional, written by hand, and never compared with what the code uses. 26 of
  Kuraa's own say `feature 4.3` while the kit is at 4.15; theme-editor uses `platform.save` (a 4.4 member) and names
  no platform contract.
- **Points and services.** Components' extension points are `files.rows@1`, whole numbers (0146); the services
  features give each other (`library.cite`, `devices.pdf-links`) have no version at all; the platform's services each
  have a whole number the app must match exactly, while the manifest's `platform` minor is checked against the
  host's constant, which says nothing of the app.

And what a component brings is found by running it: the loader imports a host half to learn whether it is a run
component (`name` and no `id`) or a feature, so Settings cannot say what a component is before its code has run.
What it uses is said in its code (`uses`, `needs`, `requires`, `provides`), where only running it can read it.

Beside that, the packages: `feature-kit@4.0.0` carries feature 4.15, theme 1.6, style 1.0, language 1.0 and
platform 1.12, so no version of it is any contract's, and the rule `kuraa-component check` once asked (a peer at the
contract's version) could not be met. And the modules the host and the page share with components are listed by
hand in seven places, already out of step until 4 December.

## The model

### A component is its manifest

Everything a host needs to know about a component, before any of its code runs, is in its manifest (`"kuraa"` in its
`package.json`). Its code is checked against it once loaded. Settings › Components shows it as it is written.

```json
"kuraa": {
  "id": "acme.wordcloud",
  "label": "Word cloud",
  "host": "./dist/host.js",
  "page": "./dist/page.js",
  "runtimes": ["node", "bare"],
  "brings": { "features": ["acme.wordcloud"] },
  "requires": { "kuraa.feature": "5.0" },
  "uses": { "files.rows": "1.0", "search.properties": "1.2", "platform.save": "1.0" },
  "provides": { "acme.wordcloud.shapes": "1.0" },
  "may": ["workspace.create"]
}
```

| Field | What it says | Replaces |
|---|---|---|
| `id`, `label` | As now | — |
| `host`, `page` | Its modules: the host's half, the page's half (`page` was `client`) | `host`, `client` |
| `theme`, `languages` | Its data, read and checked, never run. A theme may name a `css` file of its own: full access, no version, no promise (the owner, 5 December: style folded into theme for now) | `theme`, `style`, `languages` |
| `runtimes` | Where its host half can run: `node`, `bare`. A phone (Bare) loads only one that says `bare`; `kuraa-component check` reads its built host half for Node modules Bare lacks | nothing: unsaid |
| `brings` | What it brings, by kind and id: `features`, `formats`, `shownTypes`, `blocks`, `engines`, `environments`, `renderers`, `tools`, `syncs`, `references`, `devices`, `voices`, `themes`, `languages` | duck typing after loading; Settings' `brings` |
| `requires` | Points it is nothing without, each `major.minor`: off where any is missing or too old, and Settings says which | `contracts`; a host half's `requires` (components); a page half's `needs` (platform) |
| `uses` | Points it uses where they are there, each `major.minor`: a service it asks for, a point it contributes to, a platform service it can do without. Where one is missing it is still on; the service is null, the contribution not asked for | a host half's and a page half's `uses`; the points `contributes` names |
| `provides` | Its own points (extension points and services), each `major.minor` | `provides` (tokens), `services`' names |
| `may` | What it may do to the workspace and the world, apart from points: `workspace.edit`, `workspace.create`, `workspace.header`, `notify`, … (the list is feature 5.0's, which checks every one) | `workspace.edit` among `uses`; the rest unchecked today |

Nothing of this is said in code any more. The definitions keep what only code can be (a route's handler, a panel's
`mount`, a contribution's value); `uses`, `needs`, `requires`, `provides` and the services' names leave
`HostFeature` and `ClientFeature`. A contribution still names its point's token (`contribute(ROWS, …)`), for its
type; the host gives it only where the manifest names the point.

A module named without a manifest is no longer a component (`--component ./engine.mjs`, the tests' fixtures): one
way of being a component, not two. The fixtures get a `package.json` each.

### Everything a component meets is a point

A point has an id and a version, `major.minor`, and whoever offers it says which it offers. A component asking for
`x 1.2` is served by an offer of `x 1.n` with n ≥ 2: the same major, a minor no older. One rule for all of them:

| Points | Offered by | Ids (today's version, where it maps one to one) |
|---|---|---|
| The core's, for what a component brings | The host and the page | `kuraa.feature` (4.15), `kuraa.format` (3.2), `kuraa.block` (1.1), `kuraa.theme` (1.6), `kuraa.language` (1.0), `kuraa.run.code` (1.0), `kuraa.run.syncs` (1.0), `kuraa.run.references` (1.0), `kuraa.run.devices` (1.1), `kuraa.run.voices` (1.1), `kuraa.run.formats` (1.0) |
| The core's services | The host and the page | `kuraa.documents`, `kuraa.renders`, `kuraa.code`, `kuraa.publications`, … (today's `CoreHost` members, page side), each 1.0 |
| The device's | The app (and, where it has none, a host component: the owner, 5 December) | `platform.notify`, `platform.save`, `platform.menuBar`, … each from its whole number today (1 → 1.0) |
| Components' own | The component that `provides` it | `files.rows`, `search.properties`, `library.cite`, `devices.pdf-links`, … (`@1` → 1.0) |

What goes:

- **The run contract's own version** (`run 4.0`). Each kind has one already (0326); the shapes they share (a
  credential declared, an acknowledgment) go with whichever kit they belong in. The service kinds
  (`kuraa.run.syncs`, `references`, `devices`, `voices`) keep these ids until the services' own record moves each to
  its consumer's points (`library.sources`, `devices.kinds`, `read-aloud.voices`).
- **Style as a contract** (`style 1.0`): a theme's `css`, unversioned.
- **The platform as a contract** (`platform 1.12`): each service a point of its own. An app says, for each service
  it offers, the versions it speaks (`{ "notify": "1.0", "popupMenus": "1.1" }`); a page asking for a service it
  speaks a newer minor of, or another major of, is not given it, and Settings says so. Members added within a minor
  (popup menus' `keys`, 1.7 of today's platform) are a minor of their service, so a page can ask for them.
- **Whole-number points** (`extensionPoint('files.rows', 1)`): `'1.0'`. `pointKey` and Settings show `files.rows 1.0`.

`kuraa.feature` stays one point until feature 5.0 splits it by place (its own record: `kuraa.host`,
`kuraa.page.panels`, `kuraa.page.menus`, …), each then with its own minor, so a menu added does not make every
component that draws a panel ask for a newer host.

### No stamps

`defineFeature` and the rest stamp nothing; the host reads no version from a component's code. The manifest is the
one place a version is said. So that authors do not keep it by hand, `kuraa-component check` works it out: it reads
the component's sources with TypeScript's own checker, finds every member it uses of each point's types, and takes
the newest `@since` among them. It says where `requires` and `uses` name less than that, or a point the code never
touches. Kuraa's own components are checked the same way, by a test over all of them, so a member added at 5.3 and
used by a component still saying 5.1 fails before it merges.

Kuraa's own components are bundled into the app and the server (their lists are imports, 0333), so the host has
their manifests from those lists: each list imports its components' `package.json` beside their modules, and the host
checks them as it checks any other.

### Packages follow their points

A kit is types and pure helpers: at run time the host's and the page's copy is always the one used. So a kit's
version is only for its authors, and says which points it describes:

- **One package for each family of points**, its major the family's: `feature-kit` (`kuraa.feature`, the core's
  services, the platform's services, `kuraa.theme`, `kuraa.language`), `editor-kit` (`kuraa.format`,
  `kuraa.block`), `run-kit` (`kuraa.run.*`), and the services' kit when it comes. `text-type` and `feature-ui` carry
  no point: helpers, versioned on their own.
- **Its minor goes up whenever any of its points' does.** A peer range `^5.3.0` then means "a kit that has what I
  use", as npm means it.
- **Each kit carries a table of its points' versions** (`POINTS`, exported), so `check`, Settings and the docs read
  one table. The constants that say a version today (`FEATURE_API_*`, `FORMAT_API_*`, `BLOCK_API_*`, `RUN_API_*`,
  `RUN_KINDS`, `THEME_API_*`, `STYLE_API_*`, `LANGUAGE_API_*`, `PLATFORM_API_*`, the platform catalog's numbers) are
  read from it or go.
- **The packages' versions are set at a release**, from the tables: a family whose points changed since the last
  release tag gets the next minor (a new major where a point's did). When the kits are published (the owner, 5
  December: with every release, as `@kuraa-writer/*`, not before feature 5.0), they go out at those versions.

### One table of what is shared

One file, `shared-modules.json` (in feature-kit, published with it), lists every module the host and the page share
with components: its name, the version range shared, and whether the host, the page or both share it. Vue is in it
with its range (the owner, 5 December: Vue a required peer; Vue's major becomes part of what the page offers, and a
new one a new major of the page's points). The seven lists made by hand today are made from it, and a test fails
where one differs:

1. the host's (`packages/host/src/shared-modules.json` until step 1, which the shipped host's build and Bare's read);
2. the page's import map (`apps/web/shared-modules.ts`);
3. what the component template's build leaves out (`templates/component/build.mjs`);
4. the kits whose declarations are built and what they may import (`scripts/contract-types.mjs`);
5. the reference's entry points (`typedoc.json`);
6. the contracts' packages `check` compares peers with (`packages/component-test`);
7. the kits `pnpm build:contracts` builds.

The host serves the table (`GET /api/shared`), so `check` compares an author's peer ranges with the Kuraa they test
against. Renaming the scope to `@kuraa-writer` then changes the table's names in one place; the imports across the
repository change with publishing, its own step.

## What the owner sees

- Settings › Components shows each component's `brings`, `requires`, `uses` and `may` from its manifest, before any
  code of it runs; *Add from a folder* no longer runs a component to say what it is.
- A component that needs a newer Kuraa says which point (`needs search.properties 1.2; this Kuraa has 1.1`), not
  "feature API 4.15".
- A component that can do without a missing point is on, and says what it lacks.

## What it costs

- Every manifest is rewritten (52 of Kuraa's own, by a script: their `contracts` become `requires`, their code's
  `uses`, `needs`, `requires` and `provides` move into them).
- The fixtures that are bare modules get a `package.json` each.
- Points' versions in code become strings (`extensionPoint('files.rows', '1.0')`), and a point's owner says a minor
  when it adds to one.
- The version check in `check` needs TypeScript's checker over an author's sources: slower than today's, run on
  demand, not by the host.

## Steps, each a merge of its own

1. **The tables.** `POINTS` in each kit, today's versions mapped one to one; `shared-modules.json` and the seven lists
   made from it, with the test that they agree. Nothing a component sees changes.

   *Built:* `packages/feature-kit/src/points.ts`, `packages/editor-kit/src/points.ts` and `POINTS` in run-kit's
   `base.ts`, each constant read from them (`versionParts`). The table is `packages/feature-kit/shared-modules.json`
   (exported as `@kuraa/feature-kit/shared-modules.json`; the host's own copy gone), read by `scripts/shared-table.mjs`
   for the repository's builds. Lists 1–4 read it as they run: the host's and Bare's builds, the page's import map
   (and which source files are shared modules, from each package's `exports`: feature-kit's platform, editor-kit and
   text-type, imported from within their packages, were copies in the app until now), the template's build (now a
   build per half, each leaving out its side's list exactly, by name rather than pattern) and contract-types' kits. 5
   and 7 are files, made by `node scripts/shared-lists.mjs --write`. 6 is not made (it names a contract's package, not
   a module); `packages/host/test/shared-modules.test.ts` checks it is a kit of the table, the table against each kit's
   published `exports` and the app's dependency ranges, and 5 and 7 against what the script makes. The table names
   each module's `range` for the modules from elsewhere (the app's own range); `GET /api/shared` waits for `check`'s
   step.
2. **The manifest.** The schema above (zod, and its JSON Schema), the loader reading `brings` rather than duck
   typing, Settings showing it. Kuraa's 52 manifests rewritten by a script; a manifest of the old shape refused, as
   is a module without one; the fixtures given theirs.

   *Built:* the schema in `packages/host/src/manifest-schema.ts` (zod; its JSON Schema published as before), its
   checks before any code runs: each kind `brings` names needs its half (`host`, or `page` for `blocks`) and its point
   required (`kuraa.feature` for features, `kuraa.format` or `kuraa.feature` for formats, a feature's own file types
   coming with it, `kuraa.run.code` for engines, …; a theme `kuraa.theme`, language packs `kuraa.language`); a module
   named needs `brings`; `requires` of the core's and the device's points checked by the one rule against the kits'
   `POINTS`, others left to step 3; `provides` its publisher's (or `platform.…`), never `kuraa.…`; `may` from a known
   list, `workspace.edit` alone until feature 5.0. The loader (`component-packages.ts`) takes a host half only where it
   gives everything `brings` says and nothing more, and only under a runtime its `runtimes` names (the host-half
   loader says which, `setHostHalfLoader(…, 'bare')`; unsaid, Node alone). Settings › Components shows the manifest as
   written, loaded or not: what it brings, requires, uses, provides and may do, and where it runs. The 52 manifests
   rewritten by a one-off script that loaded each with the old loader to learn its `brings` (`runtimes` with `bare`
   for what the phone's host runs: the features, the formats, Markdown rendered, backup); the four platform features
   say their device services (`requires` `platform.haptics`, `platform.menuBar`, `platform.popupMenus`; `uses`
   `platform.notify`). A manifest of the old shape (`client`, `contracts`) refused, saying what each is now; a module
   without a manifest refused; the tests' module fixtures made packages (`fixtures/echo-engine/` and the rest).
   `checkComponent` reads the points: the kit of each (from the kits' tables) among its `peerDependencies`.

   Where it departs from the table above: `brings` has `formats` for document and shown types alike (one registry, as
   the host keeps them), `formatServices` for a run component's format services, and no `themes` or `languages` (a
   theme or language pack is said by its own field, the component's id its id). `style` stays a field of its own until
   the theme's next major folds it into a theme's `css`; it requires no point.

3. **Declarations out of code.** `uses`, `needs`, `requires`, `provides` and services' names read from the manifest;
   the host gives services, contributions and platform services only as the manifest names them, checking versions
   by the rule above. Removed from the definitions.

   In three merges, as each reaches what other chats work on: **3a**, every feature's manifest reaches the host and
   the page with its declarations written in it; **3b**, the host reads them from it and gives only what it names;
   **3c**, the page does, and the fields leave `HostFeature` and `ClientFeature`. What the code says maps to points so:
   a component it requires (`requires: ['annotations']`) is a point of that component's it requires
   (`annotations.kinds`), on only while the component that provides it is; a core service is the core's point
   (`kuraa.runs`, `kuraa.references`, `kuraa.documents`, …, each 1.0, in feature-kit's `POINTS`); `workspace.edit` is
   `may`; a service of another feature's (`devices.devices`) and a point it contributes to (`inspector.sections`) are
   points it uses, or requires; its own extension points and services are what it provides, a token's whole number its
   major (`files.rows` 1 → 1.0); what the device must offer (`needs`) it requires (`platform.menuBar`).

   *3a built:* Kuraa's 25 features that declare anything have it in their manifests; feature-kit's `POINTS` has the
   core's services; each feature package exports its `package.json`, and `@kuraa/features` gives `standardManifests`
   beside `standardFeatures`, which every program starting a host passes (`manifests`), as loaded components pass
   theirs; the host keeps each feature's points from the manifest that brings it and says them in its status
   (`FeatureStatus.points`, feature 4.17). Tests hold the code's declarations to the manifests until they go
   (`own-declarations.test.ts`, the host's and the page's).

   *3b built:* the host reads a feature's declarations from its manifest alone. A service is given only where the
   manifest names its point (`kuraa.runs`, `library.references`), and from a feature on whose manifest provides it at a
   version serving the one named; `ctx.edit` only with `"may": ["workspace.edit"]`; the contributions to a point only to
   the feature whose manifest provides it in the token's major, and only from features whose manifests name it. A
   feature requires the features that provide the points of others' it requires: off while none is on, and never on
   where no feature here provides one (said in the log); loops among them refuse the host. A person's parts take the
   core's services by the same reading. A feature without a manifest gets none of this. The tests' own features carry
   manifests (`test/manifest-of.ts`), and the tests starting Kuraa's features pass `standardManifests`.

   *3c built:* the page reads them from the manifest too, as the host says it (`FeatureStatus.points`): the host's
   services (`kuraa.documents`, …), other features' (`devices.pdf-links`) and the device's (`platform.save`) only where
   it names them; not started on a device lacking a `platform.…` point it requires; the contributions to a point only
   to the feature providing it in the token's major, and only from features naming it (`contributionsFor`). Settings'
   relations take a feature's points from its manifest, each half taken to offer them, as the manifest does not say
   which. `uses`, `needs`, `requires` and `provides` are gone from `HostFeature` and `ClientFeature`, and
   `FeatureStatus.provides` with them (its `points` say it); no new minor, as nothing is added. A point a manifest
   provides is under its id or one it brings (`files.rows` is files'), Kuraa's own too, as the code's tokens were.
   The tests holding the code to the manifests (`own-declarations.test.ts`) went with the fields.
4. **No stamps.** The definitions stamp nothing; `otherVersion`, `apiVersion`, `apiMinor` and a run component's
   `kinds` go. Kuraa's own lists carry their manifests.

   *Built:* `defineFeature`, `defineClientFeature`, `defineFormat`, `defineBlockRenderer` and `defineRunComponent`
   give back what they are given (a block renderer still marked `kind: 'block-renderer'`); `apiVersion`, `apiMinor`,
   `kinds` and `otherVersion` are gone, and nothing reads a version from a component's code. What a module gives is
   told by its shape: a run component by its name and no id, a format by its type and no id. Versions are the
   manifest's alone: the host's, as a package is loaded (step 2); the page's, which may be another version than its
   host (the app's showing a server's), before it loads a component's page module (`/api/component-clients` gives
   each its `requires`, and one requiring a core point this page does not serve is not loaded, saying which), and in
   Settings, where a feature whose manifest requires a feature contract this page does not serve says so (from
   `FeatureStatus.points`). The rule `serves` is feature-kit's. Kuraa's own lists: the features' manifests reach the
   host (`standardManifests`, 3a); the run components', formats', languages' and block renderers' give the host
   nothing to read at run time (no points to give), so a test holds all 52 of Kuraa's manifests to what the host asks
   of any component's, and every feature the app starts to having its manifest (`kuraa-manifests.test.ts`).
5. **The platform's services as points.** Apps say each service's versions; `platform` leaves the manifest's
   points; members added within today's platform minors become their services' minors.

   *Built:* the platform has no version of its own (`PLATFORM_API_*` gone); each service is its point in feature-kit's
   `POINTS`, and what was added within the old minors is its service's minor: `platform.popupMenus` 1.1 (an item's
   `keys`, 0394), `platform.notify` 1.1 (`clear`, 0402), each such member marked `@since platform.<name> 1.n`. Apps
   report each service at `major.minor` (the desktop app popupMenus and notify 1.1, the iPhone notify 1.1, the rest
   1.0); a whole number from an app before this is read as its `.0`. The catalog takes the app's where its major is
   the catalog's (`Platform.version`, `serves`), the page's own at the catalog's version; a feature is given a service
   (`ctx.platform`) only where the offer serves the version its manifest names, and one whose manifest requires a
   service the device does not offer so is not started, Settings naming the version needed ("the system's menus
   1.1"). The host reads the app's report (`KURAA_PLATFORM`) the same way. Kuraa's own manifests keep 1.0: popup menus
   pass `keys` through (an older app ignores them), and the core, not a feature, calls `clear`.
6. **`check` grown.** The least minor from `@since`, over TypeScript's checker; Bare's modules for `runtimes`; built
   imports against the shared table; peers by the kits' `POINTS`. A test runs it over Kuraa's own components.

   *Built:* `checkComponent` reads a component's sources (`src`, its .ts files and its .vue files' scripts, each read
   as TypeScript at its lines, with Vue's macros) with TypeScript's checker (`sources.ts`: a dependency of
   component-test, left out of its bundle). Each name that is a kit's member, or gives one (a property of an object
   written where a kit's type is asked for: a feature's `person`), counts its `@since`: bare for the kit's own point
   (feature-kit's `kuraa.feature`, editor-kit's `kuraa.format`; run-kit's bare tags are its base's, no point), else
   the point it names (`@since platform.notify 1.1`, `@since run.devices 1.1`; the theme's and the block renderer's
   tags now name theirs, `kuraa.theme`, `kuraa.block`); a tag of an older major asks for nothing. It says where the
   manifest names a point at an older minor than its code uses, or not at all (but a data file's: a theme's, a
   style's, a language pack's); a service its code asks for by name (`ctx.service(RUNS_SERVICE)`,
   `ctx.platform('menuBar')`, each name's literal type) that its manifest does not name; and a platform service or a
   host's core service it names that its code never asks for (only where every name it asks by is known). What a
   built half imports (`built.ts`, following its chunks) is held to the table: a page half to the page's shared
   modules alone; a host half to the host's, Node's (Bare's, the table's new `bare` list, which Bare's build reads
   too, where `runtimes` names bare), and its own `dependencies`; each shared package it imports among its
   `peerDependencies`, at a range meeting the table's. The kits' peers by their `POINTS` were step 2's. A test runs the
   source check over Kuraa's 52 components in one program (`versions.test.ts`, three seconds), with a fixture saying
   less than it uses. Run on them, it found twelve that said less than their code used: six features calling
   `ctx.platform` (4.4) while saying 4.3, search (`onMemoryLow`, 4.15), sets (4.7), the sidebar (4.12), Pandoc's format
   (the formatting bar, format 3.2), Kokoro (`letGo`, voices 1.1), and Devices using a device library's `makeFolder`
   (`kuraa.run.devices` 1.1, now in its `uses`); and the component template (`notify`, 4.3). Each manifest now says
   what its code uses. Not seen: a .vue file's template, and a service asked for by a name its type does not know.
7. **Package versions from the tables**, set by `pnpm release`; nothing published yet.

   *Built:* `scripts/kit-versions.mjs` compares each kit's table (`POINTS`) at the last release's tag with the commit
   released: a point's major up, or a point gone, gives the kit's next major; a point added or a minor up, its next
   minor; else it stays. From the kit's version at that release, or its version now where that is newer (a major set
   by hand). `pnpm release` puts them in the release commit beside the app's version, saying which moved and why, and
   refuses a major while the repository's peer ranges of the kit (its packages', the templates') do not take it;
   `version-only.mjs` takes a commit of those versions alone for a release commit still, so CI skips it as before.
   The first release after this gives each kit its next minor (v0.23.1 has no tables): feature-kit 4.1.0, editor-kit
   3.1.0, run-kit 4.1.0. text-type, feature-ui and component-test carry no point, versioned by hand. Nothing is
   published: that is with feature 5.0.

`may` is named here and recorded from step 2, but checked for every write in feature 5.0, whose contexts are split by
what they may do.

## Left for later

- Feature 5.0: the feature contract split into points by place, the contexts by what they may do, `may` checked. *Done in [0417](0417-feature-5-shell-and-surfaces.md).*
- The services' kit, moving `kuraa.run.syncs`, `references`, `devices` and `voices` to their consumers' points. *Settled by [0427](0427-run-kits-kinds-become-brokers-points.md).*
- Publishing as `@kuraa-writer/*`, and the rename with it.
  *Settled: renamed ([0425](0425-packages-named-kuraa-writer.md)); publishing is
  [0926](0926-the-kits-from-kuraas-source.md)'s.*
- Outside components on phones: `runtimes` is said from step 2, so they can be loaded later without asking anything
  more of their authors.
