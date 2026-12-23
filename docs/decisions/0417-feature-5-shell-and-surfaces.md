---
status: done
area: components
changes: [0087, 0146, 0196, 0369]
---
# 0417 · Feature 5.0: the feature contract on the shell and its surfaces

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0424](0424-the-sidebar-a-component-its-point-the-shells.md), [0427](0427-run-kits-kinds-become-brokers-points.md), [0434](0434-feature-kit-split-by-part-old-majors-served.md), [0548](0548-a-device-lists-what-it-can-run.md), [0592](0592-components-say-where-they-are-relevant.md), [0835](0835-a-title-typed-told-of-its-file-alone.md), [0873](0873-a-site-linked-whole.md), [0907](0907-part-of-a-document-replaced-and-replies-streamed.md), [0970](0970-what-a-device-serves-and-what-it-takes-first.md), [1007](1007-a-components-settings-on-its-page.md) and [1014](1014-a-line-earns-its-place.md).
<!-- /made -->

**Status: decided (2026-12-05), built (2026-12-06); out with the next release, a whole-app update.** The owner, of its six questions and 0418's: *"Yes to all twelve."* Each step's merge says so here.
Step 1a (a feature's name, description and on-by-default in its manifest; a feature with a page half alone known by
its manifest; the 11 name-only host halves gone) merged (0896bd93). Step 1b (the core's seven one-implementor hooks
as its own points, `COMPILE_FOLDER` … `FOLDER_TEXT` in feature-kit, contributed from a session's `contributes` or the
feature's, each named in the contributor's manifest; the session's hook members and `HostFeature.folderText` gone)
merged (26473067). Step 3a (the window's primitives, `ctx.window`, feature 4.22; eight home-made menus, popovers
and dialogs moved onto them) merged (97e96395). Step 1c (`defineHost`, data and parts on one base context, `kept`,
services made per part, `migrate`, `kuraa.commit-line`, `kuraa.host` 5.0 in the table; every host part and test moved)
merged (c0d59532). Step 1d (`every` and `serial` on the base context, kept by the host; the library's and the
devices' loops and eight private queues moved onto them) merged (eca73fb8), and finishes step 1. Step 2a (typed
routes: the contract, the host's serving, `ctx.route`, feature 4.23; the example moved) merged (34472027).
Step 3b (the shell's frame and `shell.surfaces` 1.0, feature 4.24; the sidebar, quick open and find's
bar moved onto it) merged (e30c2dc4). Step 6 (`may`, checked), built ahead of steps 4 and 5 as it stands apart from
them, merged (13e3f5b4). Step 2b (every feature's routes typed, and their pages' calls) merged (1a24598f). Step 2c
(feature 4's frame gone: `FeatureRoute`, `request`, `fetch`; the template's route typed) merged (09c39c39), and
finishes step 2. Step 4a (`definePage` and the page's base context, `kuraa.page` 5.0; the menu bar and Notion
import moved) merged (17a96b2b). Step 4c (the editor's points in `@kuraa/editor/contract`, `shown.places`, `sidebar.views`,
`kuraa.file-marks` with `state`; their consumers read points alone, feature 4's members adapted; Document details'
marks moved) merged (66ae8b33). Step 4b (the shell's points: `shell.menus`, `shell.settings`, `shell.tabs`,
`shell.providers`; their consumers read points alone, feature 4's members adapted; search's moved) merged with this.
Step 4d (a page part's services, `editor.embed`, `shown.view`, `onMoment`, header fields in the manifest, navigation
drawn before the host answers; haptics, links, devices, library, inspector, onetext and the sidebar moved) merged with
this, after twelve other page halves (61cabc0e). Step 4's remaining merges moved the rest, and its last (feature 4's
page frame gone: `defineClientFeature`, its adapters and layouts; `kuraa.feature` refused by name; feature-kit 5.0.0)
merged with this, and finishes step 4. Step 5a (§10: `scope`, Settings › This device, the four device features, the theme editor a
person's feature on `definePage`) merged (a0de1794). Step 5b (the slots' chooser, §7; `kuraa.sync-state` 1.0, §6; a
settings schema on `defineHost`; a person part's `settings`) merged with this, and finishes step 5. Step 7's fakes
(`@kuraa/component-test/fakes`, §12; used by the template's test, the feature example's and four of Kuraa's own)
merged (aef5afe3), after the template's page part on `definePage` (78e44490); the wiki's page for a component's
author, *Making components*, merged (bc764f52); the manifest's JSON Schema, written by `pnpm schemas`, followed each
step. That finishes step 7. The credentials step (`credentials` on `defineHost`, `ctx.credential` and `ctx.fetch`,
`network` and `hosts`; Header art's key moved) merged (a140cab8). **Left after the build**: the kits are not yet on npm; `network` is enforced for a
feature's `ctx.fetch` only, a run component's declared until their own record (0418 §9).

After the build, the editor's contract is published and shared, as the kits are (the sidebar's was too, until
[0424](0424-the-sidebar-a-component-its-point-the-shells.md) moved its point to the shell, `shell.views` in
feature-kit, and took the sidebar's contract and its publishing away):

- **In the table of what is shared** (`shared-modules.json`), the page's alone: `@kuraa/editor/contract`. So the
  page's import map gives it, a component's build leaves it out, its declarations are written as the kits'
  (`contract-types.mjs`), `build:contracts` builds it, and the reference shows it. A component from elsewhere imports
  its tokens and types by name, as Kuraa's own do; the example and the fixtures make no tokens of their own any more.
- **The package publishes its `/contract` alone** (`publishConfig.exports`, `files: ["dist"]`), the kits and
  ProseMirror its peers. `@kuraa/editor` is nothing else.
- **`check` asks for it by point**: a component naming `editor.*` or `shown.places` names `@kuraa/editor` among its
  `peerDependencies`.

Moving the page halves showed what a surface lacked to stand in for a panel, and step 4 gave it, in
`shell.surfaces` 1.0 (merged before any release, so no minor), so:

- **A `foot` region**, beside §2's three: a low strip at the page's foot, for a count or a status (0120: words'
  count, read aloud's player), each beside the others, shown while the page is alone too.
- **A surface may be about the open document** (`about: 'document'`, and `shown`, `versions` as panels said): closed
  while none is open, its command offered only then. Its frame has the document (`frame.document`: `path`, `view`,
  `state`, `header`, `sync`, `onChange`, `showVersion`, `shownVersion`), null in navigation and over an editor.
- **A dialog may be held open** (`frame.hold(on)`) while something it started is under way: an import, a package
  installed, a template saved.
- **A surface in the navigation region may say it is not navigation** (`navigation: false`): a bar of its own, the
  core's menu staying at the upper left, as a layout could.
- **An icon** (`icon`): a workspace's surface beside the document offered as a button where navigation is, as panels
  were.
- **The keys of what ships are checked from the points** (keys.test): each page started with a context that does
  nothing (`moduleCommands`), its commands read as the shell reads them, as a 5.0 page's commands exist only while it
  runs.

Step 5b, as built, reads §7, §6's sync state and §4's `settings` so:

- **The slots** are the ones §7 lists but `themeEditor` (`WORKSPACE_SLOTS` and `DEVICE_SLOTS` in feature-kit's
  `slots.ts`): the workspace's are `citing`, `search`, `openLink`, `folderText`, `compileFolder`, `sendBack`,
  `draftText` and `renderLinks`; the device's are `navigation` and `popupMenus`. **`folderText` is one choice** for
  both halves, the page's provider and the host's `kuraa.folder-text`, as one answer serves the tree and Compile.
- **The workspace's choices are kept in `.kuraa/features.json`**, under `"$slots"` (a key no feature's id can be), each
  slot naming a feature's id. They are merged by slot, as a feature's settings are; kept as features are switched; in
  the file's JSON Schema; read with `GET /api/slots`, chosen with `PATCH /api/slots` (`{ slot, feature, by }`) and
  committed ("Choose Acme for compiling folders"). Whoever may change that file may choose: those who may not see the
  choices greyed, said why.
- **The device's are kept where its features are** (5a): by the hub, `deviceSlots` in its settings (`GET`/`PUT
  /hub/api/device-slots`), where the page is its owner's; else in the browser (`kuraa:slots-device`). Navigation is
  chosen by its surface's id, popup menus by a feature's. This replaces `kuraa:layout`; the panes' keys of that name
  (`kuraa:layout:<workspace>`) are another thing, and stay.
- **Kuraa's own is the first in use**, in the order the host lists features, which puts Kuraa's own first. It fills a
  slot where nothing is chosen, or the one chosen is not in use; choosing it again keeps nothing.
- **One contribution, not each in turn**: a link, a menu drawn, a folder's text, a draft's text and a render's links
  are asked of the slot's feature alone, where 4b still asked each until one answered. Its null is the core's own
  (the page draws the menu, the browser opens the link). `sendBack` chooses among those whose companion it is.
  `citing` reaches the editors from the slot (an `Editor` prop), no longer from the first that cites.
- **Settings shows a choice only where there is one**: "Which does it" in Settings › Workspace, "Which does it here"
  in Settings › This device, a slot listed only where more than one feature in use fills it (`offeredSlots`). Of
  Kuraa's own features, every slot has one candidate today, so neither section shows until a component adds one. The
  marks example's bar is the second navigation, and feature-hooks.spec chooses it there.
- **`themeEditor` is not a slot**: the theme editor is a person's feature (5a), used with no workspace open, so every
  one in use is offered in Settings › You › Theme by its name, as before.
- **`kuraa.sync-state` 1.0** is a point in `POINTS`, a page service asked for by name (`ctx.service('kuraa.sync-state')`,
  typed by its overload), its manifest naming it in `uses`. `now()` gives `{ removed, offline, noContactSince,
  standings }`, each standing a device or an online copy, `up-to-date`, `behind` or `failing`, with `why` (`sending`,
  `error` with its first line, `away`, `lacks-yours`, `newer-kuraa`, `older-kuraa`, `full`) and `since`;
  `onChange(fn)` tells each change, and null while there is no answer. The page makes it from what the host already
  says of its devices and online copies (`syncStateOf`), and the triangle's lines are made from it alone
  (`troubleOf`). **One `why` a standing**: a server both full and long behind now says only that it is full.
- **A settings schema on `defineHost`** (`settings`, any Standard Schema; Kuraa's own use zod): `defineHost<S>` types
  `ctx.settings()`, `onSettings` and `files(settings)` by it. A save it does not take is refused (400, "These are not
  settings Coding takes (codebook: …)", the first three issues); a part gets the value it gives back (defaults filled
  in). Settings kept that do not match (a hand edit, an older Kuraa) are said once in the host's log, and the part gets
  what the schema makes of none. The page's status still carries the settings as kept. **Moved**: Coding's
  `codebook`, Document details' `statuses`, `keywordColours` and `fields`, and the marks example's `label`.
- **A person part's `settings()` and `onSettings`** are its feature's entry in your settings (0205: `features[id]`), read
  as the part starts and told as your settings change, here or on another computer of yours. They are none where the
  hub keeps none of yours (a seat). No schema checks them: `settings` is a workspace's.
- **Fakes**: `fakeHostContext` gives its settings as the feature's schema makes them and refuses those it does not
  take. `fakePersonContext` has `settings` and `setSettings`. `fakePageContext` takes `settingsSchema` (a save
  refused) and `syncState` (the service, changed with `setSyncState`); `fakeSyncState(standings)` makes one.

Step 4's last merge, as built, takes feature 4's page frame away so:

- **One frame**: `defineClientFeature`, `ClientFeature` and every member and context only it had
  (`FeatureClientContext`, `FeaturePanelContext`, `LayoutContext`, `NavigationContext`, `FeatureEditor`, `FeatureShown`,
  …) are gone, and with them the adapters that read its members as contributions (`feature4Shell.ts`,
  `feature4Editor.ts`). A page module's export is a `definePage` part, a block renderer or a format, and nothing else.
- **No layouts**: a surface in the navigation region is the one way to draw navigation, mounted with its frame alone
  (the feature's context is in `definePage`'s closure). The narrow layout form (0180) and `LayoutContext.menu` went
  with them; `NavigationRegion` and the views' `TabNavigation` stand on their own.
- **One context, one record**: the core's record of a running feature is 5.0's shape, `{ id, navigation, contributes,
  services, start(ctx) }`, made once per part by `pageFeatures()`; `PageContext` is the one context, no longer made
  from feature 4's. A surface placed as a panel is the core's own type (`SurfacePanel`), and the buttons beside
  navigation are the workspace's surfaces beside the document with an icon.
- **One refusal reader**: `pointsInUse.ts` reads every point the core reads, the shell's among them (`shellPoints.ts`
  merged into it), and `surfaces.ts` asks it too. A shell's point is named in `requires`, any other in `uses`.
- **`kuraa.feature` leaves**: out of feature-kit's `POINTS`, `FEATURE_API_VERSION` and `FEATURE_API_MINOR` gone; a
  manifest naming it (in `requires` or `uses`) is refused by name, saying that a page part requires `kuraa.page` and
  names each point it contributes to; the JSON Schema says so too. Every manifest and fixture names `kuraa.page`.
- **What 5.0 keeps is untagged**: the window's primitives, `droppedItems`, `droppedFiles`, `FeatureWindow`, `Notice`,
  `Moment`, the menu entries and the rest lost their `@since 4.x`; feature-kit's later minors are tagged with their
  point (`@since page 5.1`), so `check` reads no bare tag of feature-kit's and asks nothing of a component for them.
- **feature-kit 5.0.0**: a point gone is a major. The template, run-kit, component-test and the fakes name it as
  `^5.0.0`, and `check`'s kit majors are `kuraa.host`, `kuraa.page` and `kuraa.format`.

Step 4a, as built, reads §3's `definePage`, its base context and `styles` so:

- **`definePage(id, fn)`**: the feature's id first, as the manifest's `brings` names it (a page module may bring
  several, as a list), then the function. It is a page module's default export, as `defineClientFeature` was. A
  manifest whose page half is one requires `kuraa.page` 5.0, which `check` works out from `definePage`
  (`@since kuraa.page 5.0`); the host takes `kuraa.page` or feature 4's `kuraa.feature` for a page half until the last
  is moved. Its minors will be marked `@since page 5.1`.
- **The function returns `{ contributes, styles, close }`, or nothing** (a part that only listens, as the menu bar's
  where the device has no menu bar).
- **Both frames, one runtime**: the core takes a page part as a page half whose `activate` calls the function and
  whose `contributes` are what it returned, while it runs. So it is started where `activate` was, tracked as
  `activate`'s context is (every subscription undone after its `close`), and what it contributes reaches
  `contributionsFor` and the shell's surfaces as any page half's does. Its context is made from the feature's own:
  when the last page half is moved, the two become one.
- **The base** is `person`, `people`, `status`, `you`, `settings` (`get`, `save`, `onChanged`: told when the host's
  answer has them other than they were), `route`, `notify`, `platform`, `service`, `budget`, `onBudget`, `moment`,
  `explain`, `keyLabel`, `onMessage`, `onCredentialsChange`, `contributions` and `onContributions`. `service` gives the
  core's by their points (`service('kuraa.documents')`, only where the manifest names it), so `host` is not in it.
  `onBudget` and `onCommandListChange` are now tracked in feature 4's context too.
- **`ctx.files`**: `list`, `onChange`, `typeOf`, `order`, `folderText`, `elsewhere`, `open`, `openMatch`, `move`,
  `delete`, `create`, `place`, `changed` and `marksChanged`. `move`, `delete`, `create` and `place` reject without
  `workspace.move`, `workspace.delete`, `workspace.create` and `workspace.edit` (§9's table), read from the manifest as
  the host says it now, and are tagged `@may` for `check`.
- **`ctx.window`** is the window's primitives with `showFolder`, `showPage` (`in`, not 0185's `keep`), `shownPage`,
  `openSettings`, the page alone, `commandList` and `onCommandListChange`.
- **`styles`** is put in a `<style data-feature>` in the page's head as the part starts, and taken away as it stops.
- **Moved**: the menu bar (only a function, closing what it set) and Notion import (only a contribution to
  `import.sources`).
- **Left for later**: `ctx.files.marks(path)` (with `kuraa.file-marks`, step 4c), `dragFile` and `dropTarget`, the
  `editor.embed` and `shown.view` services (`mountEditor`, `mountTextEditor`), and a part's `services` for other
  features. A part's contributions exist only while it runs, so one in the navigation region would not be drawn before
  the host has said how features stand, as the sidebar is: the sidebar moves once the assumed features start parts.

The credentials step, as built, reads §4's `credentials` and `credential(name)`, and §9's `network`, so:

- **One declaration, two kits**: `CredentialDeclaration`, `CredentialAccount` and `CredentialContext` moved to
  feature-kit (`credentials.ts`), and run-kit re-exports them (a peer of feature-kit now). A feature declares
  `credentials: [{ name, label, …, check }]` on `defineHost`, each by a name of its own. The declaration gains `hosts`,
  and the check's context `fetch`.
- **Kept as a run component's**: a feature's credential is one more asker (`features`) in the core's one family,
  kept in a folder for the feature beside the person's key (`features.cover/unsplash`, in the system's key store where
  there is one), entered and removed through `/api/credentials`, sealed for the person's other computers where it
  `travels` (0206), and listed and forgotten at sign-out (0402) as the rest. Never in a seat, nor on a server.
- **`ctx.credential(name)`** in both parts' base context: the secret and whose account it is, or null; it throws for a
  name the feature does not declare. **`onCredentialsChange`** beside it, told when one of its own is entered,
  removed, or comes or goes through the person's store, until the part closes. The page has no secret: Header art's
  learns whether a key is set from its own route.
- **Settings**: a feature's row in Components › You shows each of its credentials, whose account it is or *Not added
  yet*, and *Your access key ›*, which opens the subpanel a run component's opens: the same check, the same sharing.
  `openSettings({ section: 'components', kind: 'features', id })` opens it where the feature has no settings panel.
  No kind of component was added for it.
- **`network` in `may`, `hosts` in the manifest**: `ctx.fetch` is the platform's `fetch`, checked before anything is
  sent: `network` in `may`, https (http only to `localhost`), and a host the manifest's `hosts` or a credential's
  names (`*.example.org` for any below it, never the name itself). An answer whose final address is another host (a
  redirect) is refused too, its body not read. A refusal is `NotAllowed` (403 over a route), saying the entry or host
  it needs. What checks a feature's credential has the same `fetch`.
- **What is not checked**: the platform's own `fetch`, Node's `http`, `https`, `net` and `tls`, and anything else a
  part imports run in the host's process, where the host cannot see them. `kuraa-component check` says where a
  component's code uses the global `fetch` (`globalThis.fetch`, `WebSocket`, `EventSource`, `XMLHttpRequest`) or
  imports one of Node's modules that open connections without `network` in its `may`; `scripts/may-lists.ts` writes
  the same into Kuraa's manifests. Nor is a redirect stopped: the platform follows it, so the request to the other
  host is made and only its answer refused. Nor what a declared name resolves to.
- **Run components say `network`, unchecked**: Zotero, reMarkable, the cloud voices, Kokoro, office and Pandoc's
  renderer use the platform's `fetch`, so their manifests say `network` now; it is said, not enforced, and their
  `hosts` are left unsaid until their own record (0418 §9). What checks a run component's credential is given the
  platform's `fetch`.
- **Header art moved**: its Unsplash key is a declared credential (`unsplash`, `api.unsplash.com`, `travels`), and
  `images.unsplash.com` is its manifest's host; both parts ask Unsplash through `ctx.fetch`. The routes that kept and
  forgot the key are gone, and the picker sends the person to Settings, asking again as their credentials change. A key
  kept in the old file is let go of, with a line in the log, and entered again (merit over compatibility).
- **The fakes have them too**: `fakeHostContext` and `fakePersonContext` give the credentials the test gives
  (`setCredential` tells the part), and a `fetch` that refuses as the host's does and lets the rest through to the
  network the test answers with, each request recorded (`fetched`).
- **No other feature reaches the network itself**: the Library, the Devices and read aloud's cloud voices reach it
  through run components, whose network is theirs until 0418 §9; links, publishing and import reach none.

Step 6, as built, reads §9 so:

- **The kits say what each member needs**, by a tag on it (`@may workspace.create`); `write` says
  `@may workspace.edit; null: workspace.delete`, as `write(path, null)` deletes. `kuraa-component check` reads the
  tags as it reads `@since`, through the checker: an entry the code needs and the manifest lacks is said, and so is
  one the manifest says and the code never needs. Kuraa's manifests are written by `scripts/may-lists.ts` from the
  same reading, and component-test's test of Kuraa's own components fails while one differs.
- **Checked where the member runs**: the host's `write`, `edit`, `setHeader`, `create`, `convert`, `move` and
  `notice`, a person part's `notice`, and the page's `notify`. A call without its entry is refused (403 over a
  route), saying the entry it needs.
- **`network` waits**: a host part reaches the network with the platform's own `fetch`, which the host cannot see in
  the same process, and no context member stands for it. It comes with declared hosts, in the credentials step, where
  a feature's own `fetch` has a reason to exist.
- **The page's `files` gates wait for step 4**, whose base context brings `ctx.files`; `notify` is gated now. The
  platform's `notify` is a point the manifest names already.
- **What a test's feature does is in its manifest too**: the example's (`workspace.delete` for clearing a companion,
  `notify` for its page) and any a test defines (`manifestOf(id, { may })`).

Steps 2b and 2c, as built, read §8 so:

- **Every route is typed**, in a `routes.ts` of each feature's own, and each page asks with `ctx.route`: compile,
  templates, sets, subdocuments, cover, library, import, inspector, devices, read-aloud, links, search, coding,
  comments, annotations, words, details and corkboard. Their hand checks became schemas. Where people read the
  words (search's query, the devices' refusals), the check stays in the handler, with `routeError` and the old words,
  as a schema's are wrapped in the contract's own ("The body is not as the route says …").
- **A file is a reply of BYTES** (cover's image, the library's attachments, import's upload as a body of bytes with its
  place in the query). The devices' `document` is one route that answers a PDF, an EPUB or a notebook's pages as
  JSON bytes, as only the device knows which; that JSON is not checked by a schema. Read aloud's `say` stays JSON, as
  its audio comes with its rate and word marks, one shape with the system's voices.
- **A reply's schema keeps only what it names**: a field left out of it is not sent (the devices' captures lost
  `version` until it was named). Each schema names every field of its interface.
- **Plain errors are the feature's failure** (500, `failed`). A feature whose errors are written for people says so in
  its handlers (`routeError`), or maps them in one place, as the devices' `served()` does (to `unprocessable`, as
  their routes answered before).
- **No details beside the message**: cover's "needs a key" is `conflict`, which its page reads; a bad gateway is
  `unavailable`. A field for a reason a page acts on, and more codes, wait for a feature that needs them.
- **Feature 4's frame is gone** (2c): `FeatureRoute`, `FeatureRequest`, `FeatureResponse` and `FeatureFile` from the
  kit, `request` and `fetch` from the page's context, and the dispatcher's second way. A part's route is a typed one
  (`PartRoute`). `request` and `fetch` leave a minor of `kuraa.feature`, against 0403's rule: nothing outside Kuraa
  used them, the owner's rule puts compatibility low, and `kuraa.feature` leaves the table at step 4.
- **The template's route is typed** (`src/routes.ts`, zod a dependency of the template); its page half, the rest of
  the template and its README are step 7's.

Step 2a, as built, reads §8 so:

- **One definition, both halves**: `defineRoute({ method, path, query?, body?, reply? })` in `@kuraa/feature-kit`,
  in a module of the feature's own (`routes.ts`) that its host part and its page import. The host part serves it with
  `route(def, handler)`; the page asks it with `ctx.route(def, { params, query, body, signal })`, typed from it.
- **Standard Schema's interface is copied into the kit**, as its spec asks of libraries that accept schemas: the kit
  depends on no validator. Kuraa's own features use zod 4, a dependency of each that defines routes.
- **A query is text**: the page's values are written into the URL, and the host gives the schema each name's value
  (or values, where given more than once): `z.coerce` where a number is meant.
- **Who asked is a header** (`x-kuraa-by`), as a body of bytes has no room for it: sent with every request, GET too.
  A body of JSON says so (`application/json`) and one of bytes says `application/octet-stream`, as 0136 asks.
- **The reply is checked as it is sent**: one not as its route says is the feature's failure (500, `failed`), never
  the page's to puzzle over. A route without a reply answers `null`. Bytes are sent as feature 4's files were
  (`sendFeatureFile`: sandboxed, never sniffed), and the page has the response, to read as it comes.
- **Codes**: `bad-request`, `forbidden`, `not-found`, `conflict`, `too-large`, `unprocessable`, `failed`,
  `unavailable`, each with its status. The host's own refusals (a feature off, no such route) keep their shape,
  `{ error }`, and the page reads either as a `RouteError` (`failureOf`).
- **A person route and a workspace route that could be the same path** (`:params` overlap) are refused as the
  workspace part is made, logged and left out; where the person part starts after, it is said, and the person's is
  served, as before.
- **Both frames until the last feature is moved**: `PartRoute` is a typed route or feature 4's, the dispatcher
  serves each as it was written, and `request` and `fetch` are deprecated, not gone. This is the step's exception
  to "no compatibility layer", as §"How it would be built" allows.

Step 1d, as built, reads §4's `every({ ms, due })`, `nudge()` and `serial()` so:

- **`nudge` is a round's, not the context's**: `every({ ms, due, first?, paced?, soonMs? })` gives a `Round`, with
  `nudge()` (a round a moment from now, `soonMs`, 2 s where unsaid, whatever the budget; two asked for in that moment
  are one) and `stop()`. A part with two clocks nudges the one news is for.
- **Paced by the budget**, as `roundDue` paced them: none offline, at their resting pace while the device saves its
  battery. `paced: false` for a round that only looks (the library's: whether to watch Zotero for changes).
- **Never two rounds at once**: one asked for while another runs, runs after it. The library's and the devices' loops
  could run two syncs at once, a nudge's beside the clock's; they no longer can. A round that throws is logged.
- **`serial()` is a queue of the part's own**, as many as it asks for: each function once the one before has
  finished, failed or not. Work given after the part has closed is refused; what its `close` gives is still done.
- **The host stops a part's rounds as it begins to close**, and closes its queues once it has (and where it failed
  to open). A person part's likewise.
- **Moved**: the library's linked notes (a paced round and a looking one), the devices' notebooks (their rest after
  failed rounds, 0287, kept in the round: a clock's round rests, news still starts one), and the queues of
  annotations, coding, compile, library, search (the saved searches and the index), links (which still logs and
  tells after each) and the code feature's shared outputs (given the part's queue).
- **A request waits for a part being migrated**: 1c made a part only once what it keeps was migrated, and a request
  meanwhile found no route (search's, at a start after its kept files went). The host now waits for the part.
- **Left as it is**: the devices' PDF links (0251), which keep a clock of their own across hosts (`use(world)`, a
  backoff told by the device, the pace shared through `pace.json`: 0287). They are a person's, not a part's; a round
  of `every` does not fit them until a person part's rounds are shared between the hosts that run it.

Step 1c, as built, reads §4 so:

- **`id` stays in the data**, as the manifest's `brings` names it. `open` is `workspace`; the session is a
  `WorkspacePart` (routes, services, contributions, `close`), the person's a `PersonPart` (routes, `close`).
  `FeatureContext` is `WorkspaceContext`.
- **The base context** (`BaseContext`) is `id`, `log`, `cacheDir`, `kept`, `budget`, `onBudget`, `onMemoryLow`,
  `notice`, `tell` and `service`. The workspace's adds `settings` and `onSettings` (the `settings` event's place),
  `contributions` and `onContributions`, and the workspace's own; the person's adds `shownType`. A person part's
  notice opens Kuraa, as it is of no workspace.
- **`kept(name)`** is one file by a name (lowercase words, up to two folders), read and written whole, as text or as
  JSON: for a workspace part in the workspace's `.git/kuraa/features/<id>/` (where `store` kept its JSON, so what was
  kept stays), for a person part beside the person's keys. `store` is gone. Bytes wait for a part that keeps some.
- **Services are objects in the part** (`WorkspacePart.services`), made with it, its context in their closure, not
  `(ctx) => impl`. One named under another's id is logged and left out.
- **`describe` is a point**, `kuraa.commit-line` 1.0, as `kuraa.send-back` is: asked of the feature whose file a
  commit changed, contributed from its definition. Annotations, Compile and Sets contribute to it.
- **`migrate(from, ctx)` comes with `format`**, a whole number: the host notes the format a workspace part kept at (on
  the device, beside what it keeps), calls `migrate` where it is older, and makes the part once that has finished.
  Search's index uses it (format 2), in place of its own check.
- **`workspaceFormat` is gone**, and `.kuraa/format.json` names the core's alone.
- **`kuraa.host` 5.0**: a manifest whose host module brings features requires it, and one whose page module brings
  features requires `kuraa.feature`; a feature's own file types come with `kuraa.host`. Its members carry no
  `@since`; its minors will be marked `@since host 5.1`.
- **What feature 4 said elsewhere is refused by name**, saying where it went: `open`, `label`, `description`,
  `onByDefault`, `describe`, `services`, `workspaceFormat`.
- **Left to later steps**: a person part's `settings`, and a feature's settings schema, with scope and Settings
  (step 5); `credential(name)` and declared `credentials`, a step of their own, as they open Settings' credentials,
  their sharing and their routes to features (Header art's key stays a kept file meanwhile); contributions and services
  from a person part, which none needs yet.

Step 3a, as built, reads §3's `ctx.window` rows so:

- **A popover and a dialog take options**: a label for screen readers, and for a popover `holding` (a press outside
  leaves it open while something typed is unsaved), `owner` (the button that opened it), `focus`, `role`,
  `className` and `narrow`. A popover's `at` may be a function, so it follows what it is beside (a comment's card,
  the `[[` list).
- **`mount` is told how its transient closed** (`escape`, `away`, `replaced`, `done`), at once as it closes: comments
  rely on it before the next card opens.
- **`choose` is a menu that resolves to the value chosen**, at an optional `at`, else under what has focus. It overlaps
  `menu`; step 4 may drop it, or make it a sheet.
- **Only a popover has a narrow form**, a sheet at the window's foot. Menus stay menus (the System's and the page's fit
  a phone already), and dialogs stay centred.
- **"Six home-made menus" were eight call sites**: two menus (devices' bar), four popovers (devices' PDF link menu,
  links' chooser and `[[` list, comments' cards), one dialog (library's reference choice), and the sidebar's views
  menu, through the deprecated `LayoutContext.menu`.
- **Deprecated until step 4**: `FeatureClientContext.ui`, and `LayoutContext.menu`.

Step 4c, as built, reads §1, §3 and §6 so:

- **The editor's points are in `@kuraa/editor/contract`**, a package of types and tokens alone (`packages/editor`),
  their versions in feature-kit's table beside the core's. The host takes `editor.` points as it takes `shell.` ones:
  the core's, provided by no component. `kuraa-component check` reads the package as a kit.
- **`shown.places` is declared beside them**, under its own name: the views of shown files are formats' surfaces, but
  their frame (the places a view names, the layer over it) is the client's, as the editor's is, and editor-kit takes
  from the kernel alone. Format 4.0's record may give it a contract of its own.
- **A contribution is an object, its context the point's own**: `editor.plugins` `{ open(document) }`, giving what it
  does there (`EditorParts`: plugins, margin, the selection's actions, its editor commands, at-cursor); `shown.places`
  `{ open(file) }`, its selection's actions and `stop`; `editor.footer` `{ line(document) }`; `kuraa.file-marks`
  `{ mark(path) }`; a part over or under the title `{ id, shows?, mount(el, document) }`. Each document is today's
  context less the base: the room's state is the contributing feature's, one for all its contributions.
- **`editor.footer` is the ⋯ menu's foot**, as `documentFooter` was (a word count, the Words panel), not a foot drawn
  on the page.
- **`FeatureEditor.over` is not in `editor.plugins`**: the over-editor layer took it (3b). The editor still reads it
  from a feature 4 page half's editor, deprecated.
- **A part over the title chooses images by `window.chooseImages`**, as every page part may; the band no longer hands
  its parts the editor's dialog.
- **`sidebar.views` is the sidebar's, gathered by the shell** (since [0424](0424-the-sidebar-a-component-its-point-the-shells.md),
  the shell's: `shell.views` in feature-kit): its token and types in `@kuraa/sidebar/contract`, its
  manifest providing it. The shell reads the views of the features whose manifests name it, keeps their keys (each a
  command, `view:<id>`) and gives them to whichever navigation is in place, as 0418 §5 lets a second navigation offer
  the same point. The core reads that one component's contract, its types and token, and nothing else of it. A view's
  `ViewNavigation` keeps five members the base has too (`files`, `order`, `place`, `newFile`, `showFolder`), as
  navigation says them its own way (a new document's row, a move shown at once).
- **`kuraa.file-marks` is feature-kit's** (`KURAA_FILE_MARKS`, `FileMark` in `marks.ts`, with `state`: a word and
  `ok`, `behind` or `trouble`). Navigation's `marks(path)` gives every contribution's, as before. Nothing draws
  `state` yet: the file tree will, with the first component that gives one (devices, the library).
- **Consumers read only points**: the editor, past versions, the title's bands, the menu's foot, shown files, the
  views (and their commands) and file marks. A feature's own contributions count where its manifest names the point,
  in its major; otherwise they are refused, said in the console and in Settings › Components. Feature 4's seven
  members are contributions made from its own context, once for each feature in use (`feature4Editor.ts`), after its
  own.
- **`check` knows a component's own points**: a component's `/contract` may mark its members `@since sidebar.views
  1.0`, and the version is read from the manifest of the package that provides the point.
- **Moved**: Document details' label marks, to `kuraa.file-marks`, while it stays feature 4.
- **Left**: every other page half's members, each moved with its page half; drawing `state`; `@kuraa/editor`
  published, and shared with pages from elsewhere, at step 7 (one bundles it meanwhile: its tokens are compared by id).

Step 3b, as built, reads §2 so:

- **`shell.surfaces` 1.0 is a point of the shell's**, in feature-kit (`SHELL_SURFACES`, feature 4.24), and a manifest
  that contributes to it names it in `requires`: the sidebar, quick open and find are nothing without it. The host
  takes `shell.` points as it takes `kuraa.` ones: offered by the core alone, never provided by a component, and one it
  does not know refused. Settings' "passed over" no longer lists the core's or the shell's points as if a component
  lacked them.
- **A surface's id is its feature's**: the feature's id, or `<feature>.<name>`; one that is not, one given twice or
  taken, one with no label or a place the shell has not, and one whose `offers` its manifest does not provide are
  refused when the feature loads, said in the console and in Settings › Components.
- **`opens` is one command of the feature's, with one binding**: `opens.command` (else the id after the feature's
  part), `keys` a single binding as every command's are, `help`, and `toggle` (on by default: its keys close it while
  open). The sketch's `['Mod-p', 'Shift-Mod-p']` are two things: ⇧⌘P is quick open's own command, which opens the
  surface with `{ commands: true }`. A command that clashes with one of the feature's own is refused.
- **Keys are checked against the one map** (the app's and every feature's), as commands' are: a surface's keys that
  something else has are refused when the feature loads, said in Settings › Components ("⌘P does not do Go to file:
  … has those keys"), and the command stays in the list without them.
- **`mount(el, surface, ctx)`**: the frame is `id`, `arg()`, `onShown`, `close()` and `narrow()`, with `editor` (the
  editor an `over-editor` surface is over) and `navigation` (what a navigation surface lays out with, what
  `LayoutContext` gave). The feature's context comes third until step 4's page part gives it in a closure. There is
  no `focusReturn()`: the frame gives focus back itself. `mount` returns its stop, told how it closed, as 3a's are.
- **`ctx.window.open(surfaceId, arg?, { editor? })` and `close(surfaceId)`** (feature 4.24). `openPanel`,
  `closePanel`, `ClientFeature.layout` and `FeatureEditor.over` are deprecated until step 4 moves their users; the
  shell reads both today's panels and layouts and `shell.surfaces`.
- **The layer**: a `dialog` or `over` surface is drawn by the panel machinery (`surface:<id>`), so it has the dialog's
  focus, Escape and swipe. One at a time in its layer: opening another closes the first as `replaced`, and a dialog
  closes 3a's transients first (one way only: a menu opened over a dialog does not close it). `over-editor` is a
  frame of its own over the editor it was opened from (else the editor with focus, else the document's): one open
  at a time, Escape closing it, focus given to the first field in it and back to the editor. Find's bar is told
  `escape` or `done` (the cursor put back) from `away` (its editor gone, the Source view shown).
- **The navigation region is a slot of surfaces and layouts together**, in feature order, chosen as layouts were
  (`kuraa:layout`, else the first). `onShown` is told when navigation is shown again after being put away, and
  `close()` puts it away. 0180's narrow column for a layout put away is not carried over: a surface in navigation is
  gone while put away, with 0190's button to bring it back, as the sidebar already was.
- **Narrow forms at 0294's widths**: `sheet` at 900 px and below, `drawer`, `full` and `hidden` at 700 px. The
  defaults are `drawer` for navigation, `sheet` for `side` and `beside`, none for the layer. Navigation's `sheet` is
  taken as a drawer; `full` is a drawer the window's width; `hidden` leaves the core's menu in its place. Quick open is
  `full` (the whole window, as a phone's search is), not the sketch's `sheet`. Find's bar has no narrow form: it fits.
- **The frame's role and label are the shell's**: `navigation`, `complementary`, `dialog` or `region` by place, or the
  surface's own `role` (find's is `search`), labelled by its `label`. The sidebar and find's bar no longer set their
  own.
- **Left to step 4**: foot panels and the inspector's column (`side`) stay panels, and the feature example's layout
  stays a layout, until the page half's move takes each with the rest of its feature.

Step 4b, as built, reads §1's shell points and §7 so:

- **Four points beside `shell.surfaces`**, in feature-kit (`shell.ts`): `shell.menus` 1.0 (`SHELL_MENUS`: `group`,
  `commands`, `help`, `documentMenu`, `fileMenu`), `shell.settings` 1.0 (`SHELL_SETTINGS`: one panel a contribution,
  its `place` `workspace` or `you`; `device` is step 5's), `shell.tabs` 1.0 (`SHELL_TABS`: a tab `shows` a `folder` or
  a `page`) and `shell.providers` 1.0 (`SHELL_PROVIDERS`: the six slots, each an optional member of one contribution).
  A manifest whose code contributes to one names it, as with `shell.surfaces`; a contribution its manifest does not
  name, or of another major, is refused, said in the console and in Settings › Components.
- **"Where in the menu bar" is the group**: `helpGroup` is `ShellMenus.group`, the heading on the shortcuts sheet, the
  group in the menu bar (its Tools menu, by group, as before) and in the ⋯ menu. A place of its own in the bar waits
  for a feature that needs one.
- **Each point's context is its own**: a command's `run` is given the open document alone; the ⋯ menu's entries the
  document (`DocumentMenuContext`: path, type, source, view, header); a file's menu its path; a settings panel which
  credential it is drawn below (`beside`); a search its field; a folder's tab the folder, the selection, the views and
  its key, a page's tab its `arg`, each tab with `navigation` (`TabNavigation`: what a navigation view is given beside
  its feature's context, as a surface's frame has navigation's).
- **A slot is still the first in use** (§7, until step 5): the core takes the first feature in use that fills it, and
  where it asked each in turn until one answered (a link, a menu drawn, a folder's text), it still does. A theme editor
  is read from the page halves loaded, in use or not, as before: one contributed as it is (not made from a context),
  its manifest not asked.
- **Feature 4's members are contributions**: `feature4Shell.ts` turns `commands`, `helpGroup`, `help`,
  `documentMenu`, `fileMenu`, `settings`, `folderViews`, `pages`, `popupMenus`, `citing`, `search`, `openLink`,
  `folderText` and `themeEditor` into contributions to these points, closing over the feature's context, made once for
  each feature in use; the shell reads only the points (`shellPoints.ts`). The members stay, `@deprecated` for theirs.
- **A feature 4 page half's contribution that needs its context is made from it**, with `contributeOpened(point,
  (ctx) => …)`, which the page had passed over: made once, from its one context, until `definePage`'s closure takes
  its place. Search is moved so: its group, its search and its saved search's page.
- **Left where they are**: `onMoment` (the base's, a subscription beside `moment`), `restoreKeeps` and
  `ownHeaderFields` (facts about a document's header, read without running anything: the manifest's, as a host part's
  `names` are), and `services` (the page part's own, made in `definePage`'s closure beside its contributions).

Step 4d, as built, reads §3's last rows and 4a's and 4b's leftovers so (the base group: haptics, links, devices, the
library, the inspector, onetext and the sidebar moved):

- **`service('editor.embed')` and `service('shown.view')`** are the core's services to pages, their types and tokens
  in `@kuraa/editor/contract` (`EDITOR_EMBED`, `SHOWN_VIEW`) and their versions in feature-kit's table beside the
  editor's points, each named in `uses` and refused where the host does not offer it. `editor.embed` gives
  `document(element, path, options?)` and `text(element, options)`, today's `mountEditor` and `mountTextEditor`.
  `shown.view` gives `shows(name, mediaType?)` and `mount(element, file, { places? })`: `file` is `{ path }`, or
  `{ bytes, name, mediaType? }`, its kind by the media type where given (the library's PDF from Zotero has a title,
  not a filename). It draws the format's view alone: no `shown.places` contribution acts on it, and nothing is kept of
  where it was left; `places` hears what the view says of its places. Devices' document page keeps importing
  format-pdf's `PdfView`, as it draws an overlay on the page that the format's view does not take.
- **A part's `services`**: `PagePart.services`, each by a name under its feature's id, offered to other parts
  (`service(name)`) while it runs, made in the closure beside its contributions. The library's references and devices'
  two services are so.
- **`onMoment(fn)`** is on the base, beside `moment`: told each moment the core or a component says.
  **`ctx.files.marks(path)`** gives every `kuraa.file-marks` contribution's marks for a file, as navigation has them.
- **`restoreKeeps` and `ownHeaderFields` are the manifest's `header`**: `{ "own": [...], "kept": [...] }`, the field
  names a feature owns (left out of Document settings' fields) and those a restored version keeps. The host reads
  them and tells the page with the feature's status (`FeatureStatus.header`); the page unions them with feature 4's
  members. Links' are its id field and its former name, and bookmarks.
- **A part that draws navigation starts before the host has said**: `definePage(id, fn, { navigation: true })`. Such a
  part is started as feature 4's assumed features were, before the host answers and with no workspace open; once it
  has said, kept where in use and stopped where not, and kept running across a change of workspace where in use in
  both. The sidebar, devices and the library say it (a navigation and two of its views); files and search should, as
  they move.
- **A panel is a surface**: its place `side` the region `beside`, `inspector` the region `side`, `dialog` the layer
  `dialog`. A surface `about: 'document'` is given the open document by its frame (`SurfaceFrame.document`, as the
  reading on what a surface lacked says), offered only while one is open; the ⋯ menu's Show lists the surfaces in `beside`, `side` and `over` with a check mark, as it listed panels. Its command
  is the surface's id after the feature's (`{ command: 'inspector' }`, `{ command: 'linked-from' }`); its test ids
  `feature-panel-<feature>-surface:<id>` and `feature-dialog-<feature>-surface:<id>`, and the inspector's place,
  saved by its panel's id, is forgotten once.
- **`check` asks a page part for no `kuraa.feature`**: the members it shares with feature 4 (the window's primitives,
  a moment, a menu's entry) keep their `@since 4.n`, and a manifest naming `kuraa.page` is taken to have them.
- **A part's contributions tell their readers as they come**, after the readers first looked: a part that starts
  later than the page read its points (the host's answer, a workspace opened) is drawn.
- **Each moved part's contributions**: haptics a function of `onMoment` alone; onetext a folder tab; the sidebar a
  surface in navigation; the inspector a surface and its ⋯ entry; devices its services, settings, view and document
  page; the library its service, citing, settings, view, Quote (`shown.places`), its note and link windows (dialog
  surfaces), its item and file pages and its ⋯ entry; links its inspector sections, `editor.plugins` (given each
  document's `openLink` and `format.editLink`), Link to document…, Linked from (a surface beside the document, asked
  again as it is shown), its settings panel, `openLink` and its styles.
- **Left**: `ctx.files.dragFile` and `dropTarget` (links' drop with ⌥ still reads Pragmatic drag-and-drop's
  `FILE_DRAG`); `state` in file marks from devices and the library (§6); and feature 4's page frame, taken away once
  every group has moved.

Step 5a, as built, reads §10 so:

- **`scope` is in the manifest** (`workspace`, the default; `person`; `device`), in its JSON Schema, and said only by
  a component that brings a feature. The host refuses, saying why, a device's feature with a host half and a person's
  whose host half has `workspace`, `room` or `companions`; as the host starts, and as a component is loaded, so
  `kuraa-component check` says it too.
- **Where each is kept.** A workspace's in its `.kuraa/features.json`, as before. A person's in your settings (0205),
  one setting, `personFeatures`, and in the browser where the hub keeps none of yours; switched in Settings ›
  Components › You. A device's by the hub (`deviceFeatures` in its settings, `GET`/`PUT /hub/api/device-features`)
  where the page is its owner's and it keeps settings, so that the hub's own notices follow the switch; else by the
  browser, which is the device there (a server's page, a host joined, a browser seat: 0384's seats keep no settings of
  their own on the hub). Two owner pages on one computer so share; two browsers of a server do not. One not switched is
  as its `onByDefault` says, for every scope.
- **What a workspace sees of them**: each on, `workspace: true`, its settings none, any entry for it in
  `.kuraa/features.json` not read, and its switch refused (409, saying where it is switched). The status says the
  `scope` and the `onByDefault`. Hiding a feature (`featuresHidden`) is a workspace's features' alone: a person's and
  a device's have a switch of their own. Settings › Components lists them at the host's tier, with where each is
  switched, a person's at yours, and neither at the workspace's.
- **With no workspace open** the page asks the hub how they stand (`GET /hub/api/features`: the features and
  manifests the hub has, nothing read of a workspace; a feature they require that is a workspace's is off), runs those
  on for you or for this device, and keeps them running across a change of workspace. A person's feature from the
  Components folder that is loaded only with a workspace (0196) is not run with none: none is so yet.
- **Settings › This device** is a section of its own, after You: this device's features, each switched there, and
  under each one on its `shell.settings` panel for the place `'device'`, drawn in its row. Notifications' panel moved
  there; its kinds stay yours (`ctx.you`). A marked place below them is for step 5b's choices of slots.
- **Popup menus, haptics, notifications and the menu bar** are device features; none has a host half (haptics' went
  in step 1a). **The theme editor** is a person's feature on `definePage`, its editor a `shell.providers`
  contribution (`themeEditor`), read from the features in use as any provider is; `themeEditorOf` is gone.

Step 7's fakes, as built, read §12 so:

- **An entry of its own, `@kuraa/component-test/fakes`** (the package `@kuraa/component-fakes`), reaching nothing of Node's: a test with a page (a DOM)
  imports it as one without does. It is built alone (`dist/fakes.js`), every package it imports the author's. Its
  declarations wait for `@kuraa/editor` and `@kuraa/sidebar` to be published, whose contracts type the points' fakes.
- **A fake is the context and its record together**: `fakePageContext()` is a `PageContext`, no cast, with what it
  recorded beside its members (`notified`, `opened`, `asked`, `menus`, `transients`, `questions`, `surfaces`, `shown`,
  `moments`) and what the test does to it (`tell`, `setSettings`, `setFiles`, `start(page)`, `stop()`, `listening()`).
  `contributionsOf(part, point)` reads a part's contributions as the point's reader has them.
- **Routes are answered as the host answers them**: the handlers given are a part's routes (`route(def, handler)`, or
  the host part's own), asked through `callRoute`, so what is sent and what comes back are checked by the
  definition's schemas; a reply of bytes is a `Response`.
- **`may` is the manifest's list**, every entry where unsaid: a member needing one left out refuses in the host's and
  the page's words, `notify` by throwing, a change to the files by rejecting.
- **The clock is the test's**: `every`'s rounds run as `advance(ms)` reaches them, or at once by `tick()`, paced by the
  budget as `roundDue` paces them; a nudge runs `soonMs` later whatever the budget; `close(part)` stops them, closes
  the part and then its queues, as the host does.
- **"Events emitted" are the test's to emit** (`host.emit(event, payload)`, each handler awaited). What the part sends
  of its own, its messages to its pages, is captured (`told`), as its commits and notices are.
- **`credential(name)` has no fake**: the base context has none yet (1c left it to the credentials step), nor a person
  part's `settings` (step 5's).
- **The workspace's fake is near two pages, not one**, as `WorkspaceContext` adds some thirty members to the base:
  reading and writing the workspace (eleven), its history and what is edited, companions (four), the device's shelf,
  events and a folder's text. Each is a line in memory, but there are many: the sign §12 names. They could be objects
  of their own, as the page's `files` and `window` are. The page's fake is as long (nineteen members of the base,
  fifteen in `files`, twenty in `window`), but each object reads as a page of its own.
- **A view's navigation (`sidebar.views`) is twenty-eight members**, feature 4's `NavigationContext` kept whole, of
  which a view uses a few (the example: `files`, `open`, `onChange`). Its fake records them alike (`calls`). The
  navigation region's frame (`NavigationRegion`, a layout's context) has none: the test gives one, or null.
- **The editor's view is the editor's own where the test has a page**, else a stand-in that holds the state and applies
  what is dispatched (Kuraa's unit tests run in Node): plugins' views are made only with a page. `fakeRoomState`'s
  anchors are positions, not moved by typing.
- **Not checked by a fake**: what the host checks beyond `may` (a feature's own files, who may change one, a room
  open), and the manifest's `uses` beyond the services given. `startTestHost` checks the host's.
- **Used by** the template's test (its command notifies, its ⋯ line, refused without `notify`), the feature example's
  first tests of its own (its routes, its file menu through its host part, Mark in an open document, its ＋ item), and
  four of Kuraa's own: words (a day's target), quick open (its surface, and ⇧⌘P opening it), coding (a codebook for
  each workspace) and the inspector's host part. Kuraa's own take them from `@kuraa/component-fakes`, a package of
  their own that component-test's `/fakes` re-exports (and builds in when published): component-test reaches the host,
  which reaches every feature, so a feature's tests naming component-test would make a cycle of workspace packages.

This is the first build of
[0418](0418-the-core-the-shell-and-surfaces.md), the model: the core's fundamentals, its hooks, the shell and its
surfaces. 0418 says what is built and why. This record says the contract's members and the steps.

Two drafts came before, both on 5 December:

- the first split `kuraa.feature` by place, but kept one kind that reaches everywhere;
- the second had a shell, surfaces and bundles, before 0418 drew the model under them.

It follows [0403](0403-one-manifest-versioned-points.md), the manifest and its points, which is built. It is the
second of the majors that the component review of 4 December led to (its §2.1, §2.2 and §3.1; "Kuraa component
review — 4 December 2026" in the field notes).

Decided already, on 5 December:

- the majors now, before the kits are published;
- Vue a required peer;
- the kits published as `@kuraa-writer/*` once this is built.

It revises:

- [0087](0087-navigation-is-made-of-components.md): a layout becomes a surface in the navigation region, and views
  become the sidebar's point;
- [0146](0146-components-own-extension-points.md): the core offers points of its own, and a surface may offer a
  point another component's contract declares;
- [0196](0196-components-from-elsewhere.md) §5: what the core gives one component becomes a slot chosen in Settings;
- [0369](0369-what-the-platform-offers.md): the page's own menus are drawn through the platform's pop-up menus.

The owner, of the first draft:

> "Is it possible that the feature component type has gotten to massive? Is there a coherent way to break it into
> parts?"

And:

> "Right now, the two major interface elements are the sidebar and the document editor. Others are definitely
> possible. Should these interface elements be components, and should they define types of components that can
> interface with or modify them? In other words, is "feature" too broad because it is designed to interface with
> anything?"

The owner's account of the model, which led to 0418, is quoted there.

## Why

A feature is defined by having the whole app to reach into. It is not defined by what it plugs into. Everything a
feature can be or use is a member of one point, `kuraa.feature`, now at 4.21. Kuraa's own 37 features show what
follows.

**Most of the kind goes unused by any one feature.**

- 11 host halves are only a name, a description and whether the feature is on by default: composition, files, find,
  haptics, history, menu-bar, notifications, onetext, popup-menus, sidebar and theme-editor. (The first count said
  13, with the two importers, whose host halves contribute import plans.)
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
panel ask for a newer host, if it is rebuilt.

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

### 1. The points

`kuraa.feature` goes. In its place come the core's points, the shell's, and the surfaces'. Each has its own minor and
moves on its own from now on.

| Point | Owner | What it covers | From today's |
|---|---|---|---|
| `kuraa.host` 5.0 | core | A host part (§4): data and parts, the base context, the workspace and person contexts, routes, events, services | `HostFeature`, `FeatureContext`, `PersonContext`, `FeatureSession` |
| `kuraa.page` 5.0 | core | A page part (§3): its base context, `ctx.files`, `ctx.window`, typed routes from the page, `styles` | `ClientFeature`'s frame, `FeatureClientContext` |
| `kuraa.file-marks` 1.0 | core | Facts about files that every surface showing files reads (§6) | `marks` |
| `shell.surfaces` 1.0 | shell | A surface, in a region or in the layer (§2) | `layout`, `panels` (all four placements) |
| `shell.tabs` 1.0 | shell | Surfaces that open in a tab, by what they show: a folder, a page | `folderViews`, `pages` |
| `shell.menus` 1.0 | shell | Commands (with keys, and where in the menu bar), help, the document's menu, a file's menu | `commands`, `helpGroup`, `help`, `documentMenu`, `fileMenu` |
| `shell.settings` 1.0 | shell | Settings panels: workspace, you, **this device** (new) | `settings` |
| `shell.providers` 1.0 | shell | The page's slots, one contribution at a time (§7) | `popupMenus`, `citing`, `search`, `openLink`, `folderText`, `themeEditor` |
| `sidebar.views` 1.0 | sidebar | Ways of seeing the workspace's files in navigation | `views` |
| `editor.plugins` 1.0 | editor | Editor plugins, at-cursor, the margin, bars over the text | `editor`, `FeatureEditorContext` |
| `editor.overTitle` 1.0 | editor | The band over the title, and the row of offers above it | `overTitle` |
| `editor.underTitle` 1.0 | editor | The line under the title | `underTitle` |
| `editor.footer` 1.0 | editor | The document's foot | `documentFooter` |
| `shown.places` 1.0 | views of shown files | What is drawn on places in a shown file (a PDF's passages) | `shown`, `FeatureShownContext` |

Some points stay beside these:

- the core's host points (§5);
- the services that 0403 made points;
- the points components already offer (`files.rows`, `inspector.sections`, `import.sources`, `import.plans`,
  `onetext.seams`, `search.properties`, `annotations.kinds`).

The editor's points are declared in `@kuraa/editor/contract` (types and tokens only), while its code stays in the
client (0418 §3).

A component's manifest names each point it uses. `kuraa-component check` works them out from its code, as it does
today. feature-kit's version goes to 5.0.0 at the release after this, by 0403's rule (a point gone).

### 2. A surface

A surface is a contribution to `shell.surfaces` (0418 §5). The shell places it and keeps the frame. The surface
draws everything inside.

```ts
contribute(SHELL_SURFACES, {
  id: 'quickopen',
  place: { layer: 'dialog' },                   // or { region: 'navigation' | 'side' | 'beside' }, or { layer: 'over-editor' }
  opens: { command: 'quickopen.open', keys: ['Mod-p', 'Shift-Mod-p'] },
  narrow: 'sheet',                              // its form on a small screen: 'drawer' | 'sheet' | 'full' | 'hidden'
  offers: [QUICKOPEN_SOURCES],                  // the points it offers, declared in its /contract
  mount(el, surface) { /* surface: arg(), close(), focusReturn(), onShown */ },
});
```

- **The regions:**
  - `navigation`, a slot (§7): the sidebar today;
  - `side`, the right-hand column: the inspector;
  - `beside`, next to the open document: today's side panels.
- **The layer:**
  - `dialog`: quick open, and today's dialog panels;
  - `over`: over the document's top left, today's `over` panels;
  - `over-editor`: find's bar, today drawn through `FeatureEditor.over`.
- **The shell keeps the frame (0418 §4):**
  - focus, given on opening and returned on closing;
  - one transient surface at a time in a layer, and Escape closing it;
  - the keys, checked against the one map, with clashes refused when the feature loads and shown in Settings;
  - the narrow form, used where the window is narrow (0294's widths);
  - the frame's role and label.
- **Today's panels become surfaces.** A word count's panel and the outline are small surfaces in `beside`. Quick
  open, a panel placed as a dialog, is a transient surface in the layer. `ctx.window.openPanel` becomes
  `ctx.window.open(surfaceId, arg?)`.
- **A surface opened in a tab is a contribution to `shell.tabs`**, as folder views and pages are, with the same
  `mount`. Which surface opens a file of a type is format 4.0's (0418 §7). Until then the shell opens a document in
  the editor and a shown file in its format's view, as it does today.

### 3. A page part: the base, and contributions

A page part is a function of the base context. It returns its contributions, and how to stop:

```ts
export default definePage((ctx) => {
  const counts = wordCounts(ctx);            // state its contributions share lives here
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

- **`definePage` replaces `defineClientFeature`.** Its 25 optional members become contributions to the points in §1.
  `activate` is the function itself.
- **`mount(el, pointContext)` stays the boundary of every drawn contribution.** Each point's context gives only what
  is that point's own: the folder a folder view shows, the editor's view, the surface's frame, the foot's document. It
  does not repeat the base.
- **`styles`** replaces the four copies of `injectStyle`, and the styles that composition and read-aloud keep in the
  core's style.css. A feature's styles are on the page while it is on, and gone when it is turned off.

The base context is identity and what every contribution needs. Three objects carry the rest, each named in `may`
where it writes:

| Today | 5.0 |
|---|---|
| `person`, `people`, `status`, `you.get/set/onChanged`, `saveSettings` | base: `person`, `people`, `status`, `you`, `settings` (get, save, onChanged) |
| `request`, `fetch` | base: `route` (typed, §8); `request` kept for a route given by path |
| `notify`, `ui.notify` | base: `notify` |
| `platform`, `systemSpeech` | base: `platform` (`systemSpeech` goes) |
| `service`, `host.renders/tools/code/documents/publications` | base: `service` (`service('kuraa.documents')`; `host` goes, as 0403 made them points) |
| `budget`, `onBudget`, `moment`, `explain`, `keyLabel`, `onMessage`, `onCredentialsChange`, `contributions`, `onContributions` | base, as they are |
| `files`, `onFilesChange`, `typeOf`, `order`, `folderText`, `elsewhere` | `ctx.files`: `list`, `onChange`, `typeOf`, `order`, `folderText`, `elsewhere` |
| new | `ctx.files.marks(path)`: the facts about a file that all marks give it (§6) |
| `openFile`, `ui.openFile`, `openMatch` | `ctx.files.open(path, at?, { in })` and `ctx.files.openMatch` |
| `moveFile`, `deleteFile`, `newFile`, `place` | `ctx.files.move`, `delete`, `create`, `place`: gated by `may` |
| `filesChanged`, `marksChanged` | `ctx.files.changed()`, `ctx.files.marksChanged()` |
| new | `ctx.files.dragFile(el, path)`, `ctx.files.dropTarget(el, fn)`: file drags without Pragmatic drag-and-drop's in-page data (§2.2 P7) |
| `openPanel(id)`, `closePanel` | `ctx.window.open(surfaceId, arg?)`, `close(surfaceId)` (§2) |
| `showFolder`, `showPage`, `shownPage`, `openSettings` | `ctx.window.showFolder`, `showPage`, `shownPage`, `openSettings` |
| `setPageAlone`, `pageAlone`, `onPageAlone`, `commandList`, `onCommandListChange` | `ctx.window`, as they are |
| `ui.askText`, `ui.askConfirm`, `ui.chooseImages` | `ctx.window.ask`, `confirm`, `chooseImages` |
| new | `ctx.window.menu(at, items)`, `popover(at, mount)`, `dialog(mount)`, `choose(items)`: the System's pop-up menus where offered (0369), haptics with them (§2.2 P2) |
| `mountEditor`, `mountTextEditor` | `service('editor.embed')`: the editor's, an editor inside a contribution |
| new | `service('shown.view')`: a shown file's view by its format, `{ path }` or `{ bytes, name }` (the PDF viewer without importing format-pdf: §2.2 P6) |

### 4. A host part: data, then parts

A feature has a host part only where it has work in the background. Its label, description and whether it is on by
default move to the manifest, beside `scope` (§10). So the host halves that are only a name go.

```ts
export default defineHost({
  // Data: read without running anything.
  types: [...], companions: [...], files: (settings) => [...], names: [...], room: {...}, deviceData: {...},
  settings: schema,          // new: what its settings are, checked
  credentials: [...],        // new: any feature may declare one (today only run components)
  // Parts: made per open workspace, per person.
  workspace(ctx) { return { routes: [...], services: {...}, contributes: [...], close() {} }; },
  person(ctx) { return { routes: [...], services: {...}, contributes: [...], close() {} }; },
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
  - The run components' services (references, devices, voices, runs) stay as they are until their own record
    (0418 §9).
- **`describe`, `workspaceFormat` (declared by nobody) and `folderText` leave the definition.** `folderText` becomes
  a provider (§7). `migrate(from)` takes `workspaceFormat`'s place: what a feature does when its kept files' format
  is older than its own (search's `KEPT_FORMAT` today).

### 5. The core's one-implementor hooks become points

Each hook that a single feature fills today becomes a point on the core's registry (0418 §2). A feature contributes
to it as to any point (`contribute(COMPILE_FOLDER, impl)`). The core asks whichever is chosen (§7), not the first to
answer:

| Point | Today's hook | Filled by |
|---|---|---|
| `kuraa.compile-folder` 1.0 | `FeatureSession.compileFolder` | compile |
| `kuraa.new-document` 1.0 | `newDocument` | links (several may: each adds its fields, in turn) |
| `kuraa.send-back` 1.0 | `sendBack` | annotations |
| `kuraa.draft-text` 1.0 | `draftText` | templates |
| `kuraa.render-links` 1.0 | `renderLinks` | links |
| `kuraa.outside-links` 1.0 | `outsideLinks` | devices, library, links (several: each its own links) |
| `kuraa.folder-text` 1.0 | `folderText` (both halves) | subdocuments, compile, corkboard, files |

Where several fill one today and all are asked (`newDocument`, `outsideLinks`), they still are. Where one answer is
taken, the point is a slot (§7).

### 6. Facts before display: file marks and sync state

0418 §6 makes data before display the default. Two places use it in this major.

**File marks are already facts.** A `FileMark` is a label, an icon, faded or not, a colour, and whether a folder is
one thing. It is not drawn by the feature that gives it.

- They leave the menus they were listed with, and become `kuraa.file-marks`.
- Every surface that shows files reads them through `ctx.files.marks(path)`: the file tree, a folder view, a tab's
  title, a second sidebar. None of them needs to know which feature gave them.
- They gain `state`: `{ word, level: 'ok' | 'behind' | 'trouble' }`. Devices and the library can then say that a
  document is waiting on the tablet or out of step with Zotero, without drawing anything.
- `files.rows` stays the file tree's own, for display that is the tree's alone (nesting a document under another).

**Sync state is a fact already.** The core does the copying, so it knows how each online copy stands, and how the
devices do. Today only the client's warning triangle (`syncTrouble.ts`, 0377) reads it.

- It becomes a service, `kuraa.sync-state` 1.0: up to date, behind, or failing and why, for each device and online
  copy. The triangle reads it, and so may any surface.
- Settings' sync section, built into the client today, stays there until the run components' record moves it into
  the component (0418 §9).

### 7. Slots, chosen in Settings

Some points take one contribution at a time. These are **slots**:

- the navigation region (`shell.surfaces` with `region: 'navigation'`);
- the page's providers: `popupMenus`, `citing`, `search`, `openLink`, `folderText`, `themeEditor`;
- the host's one-answer points: `compileFolder`, `sendBack`, `draftText`, `renderLinks`, `folderText`.

Today it is whichever feature in use comes first. In 5.0, it is the one chosen in Settings › Workspace, or in
Settings › This device for a device's own (navigation, popup menus). Kuraa's own is the default. A slot with one
candidate shows no choice. Choosing between navigation layouts, which 0087 left until there was a second, is this
choice.

### 8. Typed routes, one error shape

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

### 9. `may`, checked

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

### 10. Scope: device, person, workspace

*Since [0592](0592-components-say-where-they-are-relevant.md):* a manifest saying none is a person's (unless its host
half keeps a room or companions), and a person's feature may have a part for the workspace, and settings for one; a
workspace's is one that changes how the workspace is organised.

The manifest says where a feature is switched on (0418 §8):

- `"scope": "workspace"`: the default, as today;
- `"person"`: on for you in every workspace;
- `"device"`: on for this device, in Settings › This device.

A device or person feature needs no host part, and a person feature's host part is `person` alone. Popup menus,
haptics, notifications and the menu bar become device features. Haptics' host half, which only stands in, goes.

### 11. A feature is a bundle

What you switch on stays a **feature**: a manifest with an id, a label, a description, whether it is on by default,
its scope and its `may`. It brings parts, and leaves out any part it doesn't need: a page part, a host part, or both.
Kuraa's own fall into recognisable shapes. These are not separate kinds to learn; each is a feature with the parts
its job needs.

| Shape | Its parts | Kuraa's own |
|---|---|---|
| **Surface** | A page part contributing to `shell.surfaces` or `shell.tabs`, often offering points | sidebar, inspector, quick open, corkboard, one text; the editor (its points now, its code later) |
| **Contribution** | Page only: contributions to a surface's points or the shell's menus | files, find, outline, composition, words |
| **Provider** | A contribution to one slot | popup menus, theme editor, compile, templates, search, library's citing |
| **Background work** | A host part, with a page part only to show what it does | search's index, library, devices, links, annotations; the run components beside them |
| **Device add-on** | `scope: device`, no host part | menu bar, popup menus, haptics, notifications |
| **Extension** | Contributions to another component's point, and little else | import-notion, import-obsidian (import's plans, in their host halves) |

Most of Kuraa's larger features are several shapes at once. Comments are background work (keeping the comments),
contributions to `editor.plugins` and `shown.places` (the marks), a surface beside the document (the list), and menu
items.

### 12. Fakes, for a component's own tests

`@kuraa/component-test` gets a fake for each context. This is the review's §4 step 6, which comes after 5.0 so that
it does not freeze 4.x:

- **`fakeHostContext`**: events emitted, notices and commits captured, the budget settable, the clock fake.
- **`fakePersonContext`.**
- **`fakePageContext`**: files and their marks in memory; `notify`, `window` and `menu` recorded; any `may` refused
  on request.
- **One fake for each point's context**: a surface's frame, a view's folder, a foot's document, the editor's view.
- **`fakePlatform`**: services recorded, each one removable to try "this device lacks it".

Each is a page of code or near it. One that cannot be is a sign its context is still too big. The template's test
uses them, and Kuraa's own components' tests may.

## What stays

- **The `mount(el, ctx)` boundary** of every drawn contribution. Vue is a required peer (the owner, 5 December), so
  feature-ui's components are Vue's. A contribution may still draw with plain DOM inside its `mount`.
- **Contributions to points** (0146, 0403) and the manifest (0403). The manifest gains `label`, `description`,
  `onByDefault`, `scope` and the longer `may` list.
- **Formats** (`kuraa.format`): a document type's editor module and a shown type's view, until format 4.0's record.
- **The run components** (`kuraa.run.*`), until their own record (0418 §9).
- **The person and workspace routes' paths**, and how the page reaches them.

## How it would be built

One major, in steps, each a merge. Nothing is published until the last, so `main` may carry a half-moved contract
between steps. Each feature is moved in the step that changes its part. There is no compatibility layer (merit over
compatibility), except where a step says it reads both frames until its last feature is moved.

Steps 1–2 and step 3 touch different halves, and may be built at once in two worktrees.

1. **The host part and the registry.**
   - The core's hooks on the registry (§5).
   - Data and parts, the base context (with `every`, `nudge`, `serial`, `kept`, `settings`, `credential`), and
     services made per part.
   - Label, description and on-by-default move to the manifest. The name-only host halves go.
   - The other host halves are moved. `kuraa.host` 5.0 goes in the table.
2. **Typed routes.** `defineRoute`, the one error shape, bytes and `signal`. Every route, and every page call to one,
   is moved. The duplicated helpers go.
3. **The shell's frame and the surface contract** (§2).
   - Regions, the layer, focus, the one keyboard map, narrow forms, and `ctx.window`'s primitives (`menu`, `popover`,
     `dialog`, `choose`).
   - Proven on surfaces that are components already: the sidebar (a region), quick open (the layer) and find's bar
     (over the editor).
   - Each of the six home-made menus is moved to the primitives.
4. **The page by points.**
   - `definePage`, the base context and `styles`.
   - The shell's points, the editor's in `@kuraa/editor/contract`, `sidebar.views`, `shown.places`, and
     `kuraa.file-marks` with `state` (§6).
   - Each page half is moved once, to all of them together, one feature per merge. The core reads both frames until
     the last is moved; `kuraa.feature` then leaves the table.
5. **Slots and scope.** The chooser in Settings (§7), Settings › This device, device and person features (§10), and
   sync state as a fact (§6).
6. **`may`, checked** (§9), with the manifests' lists written by script and `check` working them out.
7. **Fakes, template and docs** (§12): the template, the feature example, the wiki's component pages, and the
   manifest's JSON Schema.

## What it costs

- **All of it is touched.** Every feature, in both halves, and the tests that reach into their contexts. Steps 1 and
  4 are the large ones.
- **A half-moved contract on `main`** between steps. Other chats working on a feature meanwhile meet the new shapes
  part way. Each step says in its record which shapes are new.
- **One more idea for authors**: a contribution plugs into a surface's point or the shell's, and must know which. In
  exchange, each point is small enough to explain on a page.
- **A surface turned off leaves its contributors with nowhere to show.** That is already true of the sidebar. Settings
  says which components depend on which surface.
- **The release after step 7 is a whole-app update.**

## Decided: the owner's questions

0418 decides the model. These are this contract's own choices:

1. **The points as listed** (§1): the core's, the shell's (`shell.surfaces`, `shell.tabs`, menus, settings,
   providers) and the surfaces' own (sidebar, editor, views of shown files). *Recommended.*
2. **Panels as surfaces** (§2): today's four placements become regions and layers of `shell.surfaces`, and
   `openPanel` becomes `ctx.window.open`. *Recommended. A panel is something the shell places, so it is a surface.*
3. **Slots chosen in Settings** (§7), including which navigation, or the first in use wins, as today. *Recommended:
   chosen, with Kuraa's own the default.*
4. **Standard Schema for routes** (§8), or zod as a shared module every component gets. *Recommended: Standard
   Schema. No validator is shared, and authors choose their own.*
5. **`scope`** (§10): device and person features, and Settings › This device. *Recommended: yes. It is what popup
   menus and haptics are, and 0384's seats keep a device's settings already.*
6. **The order of the steps**, with steps 1–2 and step 3 built at once. *Recommended.*
