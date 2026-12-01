# 0190 · Components from elsewhere

**Status: proposed.** Nothing built. A design for what [0091](0091-the-feature-runtime-commands-and-places.md)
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

## The proposal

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

## Steps

Each step is useful alone; later steps assume the earlier ones.

1. **Versions as `major.minor`**, and the "absent in a core from before it" members made required at
   the minor that added them. Internal; nothing loads differently.
2. **Ids with a publisher** accepted and checked everywhere an id goes; first-party ids reserved.
3. **Contracts built and publishable** (not yet published); the kernel's needed parts re-exported;
   the example feature built apart from the app, from those builds alone.
4. **The manifest, and host halves loaded at run time** for every kind (`--component`).
5. **Client halves loaded at run time**: the shared modules and import map, served halves, the e2e
   test above.
6. **The desktop app's Components folder** and **Add from a folder…**.
7. **Published**, with the test kit, the template, and a reference generated from the contracts'
   comments.
8. Later, each when its occasion comes: services from components (§5), `uses` on the host half,
   people's own keys.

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

## Open, for the owner

- **The shared modules.** Sharing Vue and `feature-ui` makes components small and look like the app,
  but ties the page's Vue major version to the contract. Sharing only ProseMirror and Yjs leaves each
  component to bring its own UI.
