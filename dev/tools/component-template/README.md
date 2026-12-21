# A Kuraa component

The start of a component of your own: a feature that says hello, with a command and a line in a document's ⋯ menu
(its page part, `src/client.ts`), and a typed route on the host (its host part, `src/host.ts`, the route's shape in
`src/routes.ts`). How components work, and
why, is [decision 0196](../../../docs/decisions/0196-components-from-elsewhere.md).

## Making it yours

1. Copy this folder out of Kuraa's repository.
2. In `package.json`, give it your own name, and an id with **your publisher's name** first: `"id": "acme.wordcount"`
   in its `kuraa` manifest, and the same id in `src/host.ts` and `src/client.ts`. Kuraa's own ids are single words;
   a component from elsewhere may not take one.
3. Take the four `workspace:*` lines out of its `devDependencies`, and install the kits: they are not on npm yet, so
   each Kuraa release carries them, packed as npm will serve them
   ([0928](../../../docs/decisions/0928-the-kits-in-each-release.md)), with `kits.txt` listing their addresses there.
   From the release your component is for:

   ```sh
   npm install --save-dev $(curl -fsSL https://github.com/theopen-institute/kuraa/releases/download/v0.35.0/kits.txt) vitest
   ```

   Your `package.json` then names each kit by its address in that release, so anyone who clones your component (and
   its CI) installs the same. A release before the first that carries them, or a commit between releases: pack them
   from a clone of Kuraa at that commit, `pnpm kits --out ../kuraa-kits`, and `npm install --save-dev
   ../kuraa-kits/*.tgz vitest` ([0926](../../../docs/decisions/0926-the-kits-from-kuraas-source.md)). Once the kits
   are on npm, the same packages at the same versions, install them from there instead (`npm install --save-dev
   @kuraa-writer/host-kit@2.7.0 …`): nothing in your code changes.
4. Set its `test` script to `vitest run` (the one here runs inside Kuraa's repository), then `npm run build` and
   `npm test`.

A component's manifest says what it is before anything of it runs:

```json
"kuraa": {
  "id": "acme.wordcount",
  "label": "Word count",
  "description": "The open document's words, live.",
  "onByDefault": true,
  "host": "./dist/host.js",
  "page": "./dist/client.js",
  "runtimes": ["node", "bare"],
  "brings": { "features": ["acme.wordcount"] },
  "requires": { "kuraa.host": "6.0", "kuraa.page": "6.0", "shell.menus": "2.0" }
}
```

`label`, `description` and `onByDefault` say what people see of a feature in Settings: its name, a sentence on what
it does, and whether a workspace has it on until someone turns it off. `host` and `page` are its two halves; a feature
whose work is all in the page has no `host`, and is known by its manifest alone. `runtimes` says where its host part
runs: `node` (computers and servers), and
`bare` (phones) where it uses nothing of Node's that Bare lacks; unsaid, Node alone. `brings` names what its code
brings (`features`, `formats`, `blocks`, and `devices` until devices are features too) and id: a host loads it only
where its host half gives all of that and nothing more. A language code runs in, an environment, a tool or a renderer
is a feature's, contributed to the core's point for it (`kuraa.run.engines`, `kuraa.run.environments`,
`kuraa.run.tools`, `kuraa.run.renderers`). `requires` names each point it is nothing without, `major.minor`
(`kuraa.host` for a feature's host part, `kuraa.page` for its page part, and `kuraa.page.files`, `kuraa.page.window`,
`kuraa.drag` where it uses `ctx.files`, `ctx.window`, `ctx.drag`; each shell's or editor's point it contributes
to (`shell.menus`), `kuraa.format` for a format, `kuraa.run.engines` for a feature giving a language, …): the minor is
the newest whose additions (`@since`) it
uses, and a host older than that refuses it. `uses` names points it uses where they are there (another component's
`files.rows`, a device's `platform.save`), `provides` its own, `may` what it may do (`workspace.edit`). Its
`peerDependencies` name the kits of its points (`"@kuraa-writer/host-kit": ">=1.0.0"` for `kuraa.host`,
`"@kuraa-writer/page-kit": ">=1.0.0"` for `kuraa.page` and the shell's, `"@kuraa-writer/editor": ">=1.0.0"` for the
editor's), each from the major whose types it was written against and with no upper bound: whether a Kuraa runs it is
for its points to say, not a kit's major (0434 §3). A theme, a style or a language pack is data and names no package.

## A server's part

A feature of a server's own (`"scope": "server"`, [decision 1001](../../../docs/decisions/1001-a-server-takes-components.md))
has no part for a workspace: `src/host.ts`'s `server(ctx)`, commented out there, is its part, made once as the server
starts, with routes anyone may ask (`server.web`, under `/c/<id>/` on the server) and requests its owner, admins or
people with an account there ask over the paired channel (`server.requests`). What whoever runs the server sets of it is
its manifest's `"options"` (a JSON Schema of an object, each a string, number, integer or boolean; a secret, `"secret":
"file"`, the path of a file holding it), read as `ctx.options()` and set by `kuraa server components <id>
<option>=<value>`. Its manifest names each point it uses in `requires` (`"kuraa.server": "1.0"`, `"server.web": "1.1"`,
`"server.requests": "1.0"`) and in `may` (`"may": ["server.web", "server.requests"]`), or the server answers none of it,
and says why. [Making components](../../../docs/wiki/Making-components.md#a-servers-part) says the rest.

## Building

`build.mjs` makes each half one module in `dist/`, with Vite (and Vue's plugin, so a page part may draw with
single-file components, `.vue`). It leaves out what Kuraa shares, as the host's table, of which
`@kuraa-writer/component-test/shared-modules.json` is a copy, says for each side (the contracts, ProseMirror, and in the page Yjs, Vue and
CodeMirror's core): the host and the page give their own copies, one of each, so that what your component makes (a
ProseMirror plugin, a document's nodes, a format's Source view) is the app's own kind. Anything else you use is built
in, a module of Kuraa's that is not shared too. Kuraa's own components are built by this same `build.mjs` in their
test, so what Kuraa checks of its own is what you get.

## Its look

A page part's look is its own, in one stylesheet, `src/styles.css`, imported as a string and returned as the part's
`styles` (the page puts it on while the part runs, and takes it away as it stops):

```ts
import STYLES from './styles.css?inline';   // Vite gives its text (src/env.d.ts tells TypeScript so)

export default definePage('acme.wordcount', (ctx) => ({ contributes: [/* … */], styles: STYLES }));
```

No `<style>` blocks in its `.vue` files: built so, they would be a stylesheet the page never loads. The page's class
names are one namespace, shared with the app and every other component, so:

- **every class it draws starts with its id and `-`**, a dot in the id made a dash: `acme-wordcount-total`;
- **every selector in its styles names one of its own classes**: `.acme-wordcount-panel button` is its own, a bare
  `button {}` or `.ProseMirror p` would restyle what others draw. A class only inside `:not()`, `:has()` or `:is()` does
  not count;
- the theme's CSS variables (`--text`, `--muted`, `--accent`, `--sp-8`, …) and the page's common classes, which
  `@kuraa-writer/feature-ui` lists (`COMMON_CLASSES`: `muted`, `primary`, `banner`, `field`, `dot`, `sr-only`, …), are free
  to draw and to use under a class of its own;
- **what it draws in a document's text** (an `editor.plugins` decoration, a mark in the margin) is its own classes too.
  The editor's are `editor-…` (`editor-prose` its text, `editor-title` the title): name one only beside one of yours,
  `.editor-prose .acme-wordcount-mark`. Kuraa's editor is sealed as yours is, its look in its own `styles.css`.

`checkComponent` checks both: it reads the classes your built page half draws (Vue's compiled templates: a `class`
attribute's names, and the static names in a `:class`), and it starts your page part with the fakes to read its
`styles`. A class made as it runs (`` `${kind}-row` ``) is checked by its start alone, so give it your prefix first
(`` `acme-wordcount-${kind}` ``).

The page allows a page part no Web Workers, no frames and no WebAssembly (its Content-Security-Policy: `worker-src
'none'`, `frame-src 'none'`, no `'wasm-unsafe-eval'`), kept for sandboxed kinds of component later (0196): do such work
in the host half, and ask it through a typed route (`ctx.route(HELLO)`, the route defined once with `defineRoute`
and a schema, as `src/routes.ts` does).

## Testing

`@kuraa-writer/component-test` gives:

- `checkComponent(dir)`: what is wrong with the built package, before anyone adds it: its manifest, its points
  against its `peerDependencies`, its files, what its built halves import against what Kuraa shares (and, where
  `runtimes` names `bare`, against Node's modules Bare gives), the versions its manifest says against the members its
  sources use (`src`, read with TypeScript's checker: the newest `@since` of each point, the services it asks for by
  name), its class names (each its own, every selector of its `styles` under one of them: above), and whether a host
  can load it. `npx kuraa-component check` says the same.
- `startTestHost({ components: [dir], files })`: a real Kuraa host on a workspace of its own, with your component
  and nothing else of Kuraa's but its formats. Ask its API as the app does (`host.json('/api/features')`, your
  routes at `/api/features/<id>/…`), turn your feature on (`host.turnOn(id)`), write files into its workspace.

And `@kuraa-writer/component-test/fakes`, each context your code is given, in memory, to test a part by calling it, with no
host and no page (nothing of Node's in them: they run in a test with a page too):

- `fakePageContext(o)`: a page part's. Start your part with it (`ctx.start(page)`) and read what it contributes to a
  point with `contributionsOf(part, SHELL_MENUS_2)`. Its files are a list in memory, its settings too; what it says
  (`ctx.notified`), opens (`opened`), asks of its routes (`asked`) and of the window (`menus`, `transients`,
  `questions`, `surfaces`) is recorded. Its routes are answered by the handlers you give
  (`routes: [route(HELLO, () => …)]`, or your host part's own `routes`), what is sent and what comes back checked by
  the route's schemas as the host checks them. The window's questions are answered as you say (`answers`), else
  cancelled. Leave an entry out of `may` and the member needing it refuses, as in the app. `test/hello.test.ts` tests
  the template's command and its ⋯ menu line so.
- `fakeHostContext(o)` and `fakePersonContext(o)`: a host part's, for a workspace or its person. Its files are in
  memory; its commits, notices and what it tells its page are captured; you emit what happens (`host.emit('rename',
  …)`), set the budget, and move its clock (`host.advance(ms)`, `host.tick()`) for its `every` rounds. Ask its routes
  with `callRoute(part.routes, HELLO)` from `@kuraa-writer/host-kit`.
- One for each point's own context: `fakeSurfaceFrame` (and `fakeSurfaceDocument`, the document beside it),
  `fakeNavigation` (a view of `shell.views`), `fakeFooterDocument` (the ⋯ menu's document, `editor.footer`), and
  `fakeEditorDocument` (an open document for `editor.plugins`, with a view over a few paragraphs: `open` your
  contribution in it; `fakeRoomState` is its room's).
- `fakeServer(feature, o)`: a server's part (`"scope": "server"`), made as a server makes it: its folder (`kept`, a
  test's own), its options as whoever runs the server set them (`setOptions` changes them, as they would), the network
  as you answer it, its clock. Ask its routes (`server.route('GET', 'hello/Ada')`) and its requests
  (`server.ask(kind, body, { role: 'owner' })`), each checked by its schemas, who may ask a request checked first.
- `fakePlatform(o)`: the device's services, each call recorded; give one of your own, or leave one out (`lacks`) to
  try a device without it.

What a fake does not check is the host's own: which files are your feature's to write, who may change one, a document
open in a room. `startTestHost` does.

## Adding it to Kuraa

Settings › Components › Your components (on the Device tab) adds one three ways ([0925](../../../docs/decisions/0925-your-components-from-a-git-repository-or-a-zip.md)):

- **Add from a git repository…**: its address, a branch (`main`, else `master`) and the folder in it, where it is not at
  the top. The branch holds the component **built**, `dist/` included, as you release it: Kuraa copies its files as
  they are and runs nothing from it (no `npm install`, no build), leaving `node_modules` and `.git` out. Keep your
  source on `main` and commit each build to a branch of its own (`release`, say) for people to follow. Kuraa checks
  the branch when Your components opens and on **Check for updates**, and offers a newer commit as **Update to
  &lt;version&gt;**, where its `package.json` is the same component (`kuraa.id`) at a version no lower. A private
  repository is fetched with the token Kuraa keeps for its site (Personal backup).
- **Add from a zip file…**: the built folder zipped, at the zip's top or in its one top folder (at most 48 MB);
  **Update from a zip file…** takes the next.
- **Add from a folder…**: this folder (built), copied in.

An update, like a removal, is in use when Kuraa starts again. A host from the command line takes
`--component <folder>`, or loads what is in its Components folder as it starts. A component can read every document
and act as whoever uses the app: only its owner adds one.

## Guidelines

What a component should do, so that people can trust it and it keeps working as Kuraa changes:

- **Reach Kuraa only through the contracts** (`@kuraa-writer/feature-kit` and its parts' kits, `host-kit`, `page-kit`, `theme-kit`, `language-kit`,
  `platform-kit`; `@kuraa-writer/run-kit`, `@kuraa-writer/format-kit`, `@kuraa-writer/prosemirror-kit`,
  `@kuraa-writer/feature-ui`, the editor's points, `@kuraa-writer/editor/contract`, and Kuraa's components' published
  contracts, `@kuraa-writer/inspector/contract` and the others the wiki's *Making components* lists): never Kuraa's own modules, nor the page's
  or the host's insides, nor a library the page has a copy of that it does not share (a file dragged within the page
  goes through `ctx.files.dragFile` and `dropTarget`). What a contract lacks is
  asked for as an extension point or a service, not reached around.
- **Say what you use.** A page part lists the host's services it uses (`uses`); it is given only those.
- **Take keys only where they are free.** The app's own, the browser's and other components' come first; one taken
  is given to no one, and said in the console.
- **Say when you go on the network**, in your description and where it happens. A component that sends a
  document anywhere says so before it does.
- **Keep what you make in your own files** (your companions, the names you declare), never in someone's document.
- **Answer at once.** A host part's `workspace()` returns its part for the workspace, not a promise; a page part's
  function returns its contributions, and its `close` undoes what it started.
- **Be quiet when off.** Turned off, a feature is closed: nothing of it runs, nothing it listened to is told. A
  person's feature (`"scope": "person"`) turned off for someone is closed for them wherever a host serves them alone
  (their computer, their phone, their server device): its part for the workspace and its part for them are not started,
  its routes are refused, its rounds do not run and its contributions are left out. A server's own host serves many
  people at once, so there a person's feature that is loaded runs for everyone, whoever turned it off.
- **Version honestly.** A change a component built for your last version could break on is a new major version of
  your package, as Kuraa's contracts are versioned. Your own points (`provides`) are the exception: one never takes a
  new major, as every component naming the old would be turned off. What would break it is a new point beside it, the
  old one served while you care to; `npx kuraa-component check --published <the published version's folder>` refuses a
  point of yours at a higher major.
