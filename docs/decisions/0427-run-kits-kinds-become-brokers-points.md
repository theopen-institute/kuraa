---
status: done
area: components
changes: [0298, 0326, 0385, 0403, 0417]
---
# 0427 · Run-kit's kinds become their brokers' points

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0428](0428-format-4-a-formats-meaning-the-editors-look.md), [0585](0585-components-listed-by-what-they-are.md), [0811](0811-cloud-voices-on-an-iphone.md), [0841](0841-kuraas-own-components-made-from-their-manifests.md) and [0873](0873-components-with-no-workspace-open-and-podman-off-until-wanted.md).
<!-- /made -->

**Status: decided (2026-12-06); H8a built ("H8a, as built", in §5); References built ("References, as built", in §3); read aloud built ("Read aloud, as built", in §4); the end of run components built ("The end of run components, as built", in §6); Devices built ("Devices, as built", in §4).** The owner took every recommendation (the questions at the end). This is the record that [0426](0426-every-component-sealed.md)'s H8 leaves "to a record
of its own, which decides their members". It builds [0418](0418-the-core-the-shell-and-surfaces.md) §9 (brokers,
providers and consumers) and 0418's "What follows", 5. It changes:

- [0403](0403-one-manifest-versioned-points.md): no services' kit; `kuraa.run.references`, `.devices` and `.voices` go, and so do the
  core's services `kuraa.references`, `kuraa.devices` and `kuraa.voices`;
- [0417](0417-feature-5-shell-and-surfaces.md): "the run components … until their own record";
- [0326](0326-run-4-a-version-for-each-kind.md): a version for each kind;
- [0298](0298-what-the-contracts-gain-so-features-leave-the-core.md): the credential kinds;
- [0385](0385-a-seat-keeps-its-persons-devices.md): where a seat keeps a pairing;
- where the registries of [0177](0177-reference-libraries.md), [0181](0181-devices.md) and [0254](0254-read-aloud-and-voices.md) live.

It decides the design and builds nothing. Its points land in the merges that 0426 §4 sets out (§7 below).

## Why

**Three kinds already have a broker, and it is the core.** The core keeps a registry of the providers, the person's
credentials for them, what the person chose beside each credential, and one service that a single feature consumes:

| Kind | run-kit module | Providers | What the core holds for it (host) | Core service | Consumers today |
|---|---|---|---|---|---|
| reference sources | `references.ts` (368 lines) | references-zotero (references-file, a test's fixture) | `references.ts`, `references-service.ts` (358 lines): keys, copies of libraries, libraries switched off, notes' edits and marks allowed, watching | `kuraa.references` 1.0 | the Library (both parts); Devices' PDF links (0251: a tablet's marks written to Zotero) |
| devices | `devices.ts` (467) | device-remarkable | `devices.ts`, `devices-service.ts` (323): pairings, connections opened once per computer, the pages' write switch, changes told, the PDF a document is sent as | `kuraa.devices` 1.0 | Devices (both parts) |
| voices | `voices.ts` (129) | voice-kokoro, voice-cloud | `voices-service.ts` (156): keys, consent per workspace, downloads, `letGo` on memory short | `kuraa.voices` 1.0 | read aloud |
| syncs | gone (0422) | sync-git | `backups.ts`: the copying | `kuraa.backups` 1.0 | the core |
| code: engines, environments, tools, renderers | `code.ts` (877) | engine-r, env-podman, tool-tinytex, render-pandoc | the runner, environments, tools, renders, runs | `kuraa.runs`, `kuraa.renders`, `kuraa.tools`, `kuraa.code` | the core; code (runs shared, 0319) |
| format services | `formats.ts` (78) | office | `format-services.ts`: `/api/formats/<type>/…` | none | the core, for a shown type's view |

What the core holds for these three is not a fundamental by 0418 §1's test. Two devices need not agree on which
reference library someone cites from, which tablet they pair, or which voice reads to them, and a workspace works
without any of them. The core holds them because the run components came before features could. Beside the 837 lines in
the host, the core also knows these kinds by name:

- three of `credentialed.ts`'s askers, each with its own keeper;
- three of Settings › Components' tabs, with their `beside` panels;
- the person parts' `SERVICES`;
- `memoryShort` calling `letGo` on every voice;
- the runner listing the voices' downloads;
- `components.ts` and the manifest's `brings`, which list each kind.

There are two more reasons:

- **"Run component" is a sort of component.** 0418 §9 makes roles relations, not sorts. Yet a component's `brings` still
  names its sort (`engines`, `references`, `voices`), Settings groups by it, and run-kit's `RunComponent` is a
  shape apart from a feature's.
- **The run components' network is unchecked.** 0417 left it said but not enforced "until their own record". A feature's
  `ctx.fetch` is checked against its `hosts`.

## 1. Who brokers each kind

0418 §9 sets the test: a broker where several components could do a job interchangeably and those who use it should
not care which is on; the core where the job is a fundamental, or where there is one way of doing it.

| Kind | A fundamental? | Interchangeable providers? | Broker |
|---|---|---|---|
| syncs | yes: a destination for the workspace's history, judged by the trust rule (0422) | yes (any git address) | **the core** (`kuraa.backups`, done) |
| engines, environments, tools, renderers | yes: a run's record is shared between devices (0319) and routed to capable ones (0368); a render request is one shape everywhere; the policy an environment enforces is the operator's trust rule (0047) | yes | **the core**, in run-kit |
| format services | yes: what a file is, and what the host does for it, is a format's (0418 §1, §7) | one per shown type | **the core**, in run-kit, until Format 4.0 (§6, Q9) |
| reference sources | no: a library is a convenience for whoever types @ (0177); what two devices agree on is the workspace's own bibliography, which the Library writes | yes (Zotero, a CSL file, Mendeley) | **References**, a feature of its own, the person's (Q2) |
| devices | no: a person's tablet, paired by them | yes (a reMarkable, a Kindle, a Boox) | **Devices** |
| voices | no: what reads aloud to one person | yes (Kokoro, ElevenLabs, Speechify, and the system's voices in the page) | **read aloud** |

**Why References is its own feature, not the Library.** 0418 §9 names it so: "References is a broker … offers its
service to the Library view". The person's libraries are theirs in every workspace, and their keys are a person's
(0418 §8). The Library is a workspace's feature, with a view, citing, notes, links and the bibliography. Devices
consumes the libraries too (0251), and should not need the Library's view switched on in a workspace to write a
tablet's marks to Zotero. A second view of the person's libraries (a citation graph, say) would consume them without
the Library. So References is a person feature with no view. It owns the provider contract and the service, and its
settings panel says which libraries are on. The Library and Devices are its consumers. The Library keeps everything
it does with the libraries: citing, browsing, notes, links and the bibliography.

**Why Devices and read aloud broker for themselves.** Nothing outside them consumes their kinds today. The Library
uses Devices' own page services (`devices.devices`, `devices.pdf-links`), which are a consumer's, not the broker's.
0418 §3 says to build in until a second is wanted: a second consumer of voices or devices would split the broker out,
as References is split here, and the point's name would move with it (Q2).

## 2. What changes for every broker's point

The pattern is 0422's, with the core's place taken by a feature:

- **A provider is a feature**, `scope: "person"`, on by default, with a host part alone. Its person part contributes
  to the broker's point (`PersonPart.contributes`, §5). Its manifest **requires** that point, so it is off while its
  broker is off (0403 step 3b), and Settings says why.
- **The broker is a feature.** Its person part holds what the providers share. It reads the providers' contributions
  (`ctx.contributions`, `onContributions`) and offers one service from its person part (`PersonPart.services`, §5),
  which any part of a feature naming it may ask for, its own workspace part included.
- **The provider contract is declared in the broker's contract module** (`@kuraa-writer/<broker>/contract`). It is
  published and shared as 0426's H3 publishes contracts, in the host's half of the table.
- **A provider's credential is its own** (Q3). It is declared on its `defineHost` as Header art's is (0417's
  credentials step), kept by the core, and read by the provider's own part (`ctx.credential(name)`). The broker never
  holds the secret. Its settings panel draws the core's row for each provider's credential
  (`mountCredential(element, name)`, 0422), so every credential is still typed into the one row Kuraa has.
- **What the person chose beside a credential is the broker's settings for the person** (Q4): libraries switched on,
  notes edited from Kuraa, marks written, a tablet's pages written. They are kept in your settings (0205,
  `features[<broker>]`), so they follow the person to every computer of theirs. Today each computer keeps its own.
- **A provider's network is checked.** Its `fetch` is `ctx.fetch`, against the hosts its manifest and credential
  name. Zotero's client and rmapi-js already take a `fetch` of their own, and so does voice-cloud's `http`.
- **The core keeps what is the core's**: credentials, PDF layout (`ctx.shownType`), downloads (§5), renders and the
  workspace's origin (`kuraa.rendered`, §5).

## 3. References: `references.sources`

**The broker: `@kuraa-writer/references`**, a new package. It is a feature (`references`, *Reference libraries*),
`scope: "person"`, on by default, `runtimes` node and bare. It has a person part and a page part for its settings
panel (`shell.settings`, place `you`). It is sealed from its first commit (0426 §3).

**The provider contract: `references.sources` 1.0**, in `@kuraa-writer/references/contract`. The contribution
comes from the provider's person part:

```ts
contribute(REFERENCE_SOURCES, {
  id: 'zotero', label: 'Zotero', description: '…',
  credential: 'key',                          // its own credential's name, for the broker's panel to draw its row
  account(): Promise<ReferenceAccount | null>,  // whose key it is, and the libraries it reaches; null without one
  open(library: string): ReferenceLibrary,     // a copy kept in its own cacheDir, reached with its own key
  watch?(onChange: (library: string) => void): () => void,
  onAccount(fn: () => void): () => void,       // told as its key is entered, changed or removed
});
```

- **`ReferenceLibrary` and its types move whole**: `ReferenceItem`, `ReferenceFile`, notes, collections, PDF
  annotations and `PdfMarkWrite`, with their members unchanged and their `@since` tags reset.
- **What leaves the shape**: `ReferenceContext` (`cacheDir` and `log` are the provider's own), the `credential`
  argument of `open` and `watch`, and `credential: CredentialDeclaration` in the contribution, which becomes the name
  of one declared on the provider's `defineHost`.

**The service: `references.libraries` 1.0**, offered by References' person part. It is today's `ReferencesService`
less `kept`: `sources`, `opened`, `refresh`, `problem`, `whyNone`, `editsOn`, `library`, `marksOn`, `account`,
`setLibrary`, `watch`. Its consumers:

- the Library's workspace part (searching, citing, browsing, notes, links) and its person part;
- Devices' PDF links (0251).

Both name it in `uses`, not `requires`: without it, the Library says why nothing can be searched, as it does today
without a key. The Library's page service `library.references` stays its own, as a consumer's.

**What References holds**:

- the libraries opened, one set per person, for every workspace;
- each copy's freshness, brought up to date in the background on its `every` and on a watch;
- the problems last met;
- `whyNone`;
- the person's choices per library (`on`, `edits`, `marks`), in its settings;
- searching across every source, in the order they are listed.

**Its provider: references-zotero** becomes a feature (`references-zotero`), `scope: "person"`, `runtimes` node.

- **Manifest**: `requires` `kuraa.host` and `references.sources`; `may` `network`; `hosts` `api.zotero.org` and the
  hosts its files are fetched from.
- **Code**: `defineHost({ credentials: [key], person(ctx) { return { contributes: [contribute(REFERENCE_SOURCES, …)] } } })`.
  Its key comes from `ctx.credential('key')`, and its copies go in `ctx.cacheDir()`.
- **Notes**: it reads and writes them as Pandoc Markdown through the core's `kuraa.formats` (0426 H6), as decided there.
- **references-file** stays a test's fixture (0426 Q11), now References' and in a provider's shape.

**Credentials and settings.**

- **The key** is the person's. It is kept beside their key, never in a seat (0385: no reference library's key there),
  and moved once from `references/zotero` to `features.references-zotero/key` (Q5).
- **The copies of libraries** are caches, fetched again into the provider's cache folder.
- **Libraries switched off, notes' edits and marks allowed** leave the key's file for References' settings.
- **The person's files beside their keys** (`kept`, 0191: a note's text not yet sent, links kept in step) are the
  Library's and Devices' own, through `kept(name, { yours: true })` (§5), moved once.

**The host and the page.** References' person part runs where the host manages its person, and in a seat, where it
finds no sources. On a phone (Bare) it runs too, and finds no sources: Zotero says `node` alone, as today. Its settings
panel replaces the *Reference libraries* tab of Settings › Components and the Library's `beside` panel.

*References, as built (6 December).* References, Zotero as its provider, the Library and Devices as its consumers, and
the move, in one merge; the core's `kuraa.references`, its host code (`references.ts`, `references-service.ts`), run-kit's
`references` module and kind (`RUN_KINDS`, `brings.references` in the manifest's schema) and Settings › Components'
*Reference libraries* tab are gone. Checked against the code, where it differs from the above:

- **The contribution has no `credential`.** The core already shows a feature's credentials under its row in
  Settings › Components › You, so References' panel does not draw the provider's key: a source without one says so and
  links there (*Add your key*, `openSettings({ section: 'components', kind: 'features', id })`, the provider's feature
  named in the panel's `sources` reply). Settings › Components read the place it was opened at only as it opened, so a
  link from one panel to another component's did nothing: it now goes to each place asked for while it is open.
  `mountCredential` stays the backups'. `open(library)` is async and gives null
  where the key no longer reaches the library.
- **The service has no `setLibrary`**, and adds `onChoices(fn)`. The panel writes the choices whole (`POST choices`),
  and keeps them in your settings (References' `libraries`, so on every computer of yours) with `ctx.you`; References
  keeps them on this computer too (`kept('choices')`), for a host that keeps no settings of yours and for what the move
  brings; your settings win where they say. `onChoices` tells as the choices, the sources or a key change: the
  Library's person part tells its pages then, in place of the core's word.
- **The Library and Devices name `references.libraries` in `uses`.** The Library's settings panel (`LibrarySettings.vue`,
  the `beside` panel) and its routes for switching libraries are gone; its empty view links to References' panel. Its
  links to notes are `kept('links', { yours: true })`; its drafts of notes are its person part's, for every workspace,
  as its own service (`library.drafts`, in its `provides`). References' service is there only once the person's parts
  have started (`onContributions`), which may be after a workspace part has: the Library asks for it as each round goes,
  and Devices starts its PDF links on `onContributions`. The Library is not sealed: its changes are its use of
  references alone, 0428 step 2 being built beside it.
- **Zotero** is `references-zotero`, scope person, `runtimes` node, requiring `kuraa.host` 5.0 and `references.sources`
  1.0 and using `kuraa.formats` 1.0. Its key is its credential `key`, which declares `api.zotero.org`; its manifest's
  `hosts` are `stream.zotero.org` and `*.amazonaws.com`, where Zotero's file storage redirects (not checked against
  Zotero's service as it is now), and it says `may: network`. The stream is a WebSocket, which `ctx.fetch` does not
  carry, so the host's check of hosts does not see it. A feature's credential keeps only its account's name, so Zotero
  keeps the account its key reaches (its libraries) with `kept('account')`, by the key's mark (its SHA-256's first 24
  hex digits), and uses it while Zotero cannot be reached. As it runs under Node only it is not in
  `@kuraa-writer/features`: `@kuraa-writer/run-components` gives `nodeFeatures` and `nodeManifests`, which the desktop
  app, `pnpm host`, the server and the browser tests pass. Seats do not get them: References runs in a seat, finds no
  source and says that Zotero is reached on a computer of yours.
- **H6.** The host's service is `formats` (`FORMATS_SERVICE`, `HostFormatsService.type(id)`, `formats-service.ts`),
  the point `kuraa.formats` 1.0 that the page's service already is, for workspace and person parts alike. H6 writes
  `ctx.service('kuraa.formats')`; on the host a dotted name is read as a feature's service since H8a, so a part asks
  for `ctx.service(FORMATS_SERVICE)`. `@kuraa-writer/format-pandoc/contract` is published and shared (host) holding
  `readCitation`, `citeKey`, `CITATION_KEY` and their types. 0428 §7 does not change H6: it adds `createPandocType`
  and the rest to that contract and gives it a version (`pandoc.extension` 1.0) in its step 3. Until then the contract
  has no version, and Zotero's manifest names none. Zotero is sealed (no `"unsealed"`), and so is References from its
  first commit.
- **references-file** is a provider too (`references-file`, its credential `file`), the host's tests' fixture, in no
  list.
- **The move** (`references-moved.ts`) runs once, as a host that manages its person starts their parts. The key goes from
  `references/zotero` to `features.references-zotero/key`, `fromStore` kept. Where your settings' store had it sealed
  for your other computers, it is sealed again under its new name and the old one is taken out. Its account goes to
  `features/references-zotero/account.json`. The libraries switched off and those written to go to
  `features/references/choices.json`, References' `kept('choices')`, not your settings: the panel puts them there as
  you next change one. The links and drafts go to `features/library/`, and the copies to Zotero's cache folder. Nothing
  is moved over what is there already.

## 4. Devices: `devices.kinds`; read aloud: `read-aloud.voices`

### Devices

**The broker: the Devices feature.** Its person part already runs for the person, in seats too (0385).

**The provider contract: `devices.kinds` 1.0**, in `@kuraa-writer/devices/contract`. It takes the name 0403
foresaw. The contribution comes from the provider's person part:

```ts
contribute(DEVICE_KINDS, {
  id: 'remarkable', label: 'reMarkable', description: '…',
  credential: 'pairing',
  account(): Promise<DeviceAccount | null>,
  open(): DeviceConnection | null,              // with its own pairing; null where it is not paired
  onAccount(fn: () => void): () => void,
});
```

- **`DeviceConnection` and its abilities move whole**: send, marks, captures, library, pages, `changes`.
- **`DeviceContext` goes.** `cacheDir` and `log` are the provider's own, and `pdfText` is the core's
  `ctx.shownType(name).layout`, which a person part already has.
- **`run.devices` 1.1's `makeFolder`** is in 1.0 of the new point.

**The service: `devices.connections` 1.0**, from Devices' person part: `devices`, `paired`, `writes`, `setWrites`,
`connection`, `onChange`. Its consumer today is Devices' own workspace part. Two members are the core's and leave:

- `rendered(path)`, the PDF a document is sent as, and `workspace()`, a PDF's origin, become the core's
  `kuraa.rendered` (§5), as rendering is the core's;
- `kept` becomes Devices' own (§5).

**What Devices holds**: connections opened once per person, a device's changes fanned out to every workspace, and the
write switch (its settings).

**Its provider: device-remarkable** becomes a feature, `scope: "person"`, `runtimes` node.

- **Manifest**: `requires` `devices.kinds`; `hosts` the cloud's.
- **Code**: its pause shared across hosts (0287, `pace.json`) stays in its cache folder, now its own
  (`ctx.cacheDir()`), and rmapi-js is given `ctx.fetch`.
- **The pairing** declares `seat: true` (§5), so a seat keeps it as 0385 does. It is moved once from
  `devices/remarkable` to `features.device-remarkable/pairing`, in a seat's folder too. Without that move, the person
  pairs again with a new one-time code.

*Devices, as built (6 December).* Devices the broker, device-remarkable its provider, both sealed (0426 §3, with H9:
0426's "H9, as built"), and the last run kind gone. Checked against the code, and where it differs from the above:

- **The contract** is `packages/devices/src/kinds.ts`, given by `@kuraa-writer/devices/contract`, which the host now
  shares as the page does (`shared-modules.json`): `DEVICE_KINDS` (`devices.kinds` 1.0), `DeviceConnections` and
  `DEVICE_CONNECTIONS` (`devices.connections` 1.0), and `run.devices` 1.1's types moved whole (`@since` tags
  dropped, all 1.0 now). Four differences:
  - `open()` returns a promise: the provider reads its pairing with `ctx.credential`, which is asynchronous, as
    References' `open` does.
  - There is no `credential` member: the pairing is the provider's own credential, which Devices never names, as in
    References and read aloud. Devices lists each device with the feature that gives it (`DeviceListed.feature`), and
    its panel links there (Settings › Components › You, the provider's row, where the pairing is entered).
  - run-kit's pages ability, `DevicePages`, is `DeviceDocumentPages`: Devices' contract already has a `DevicePages`
    (a document's pages as the page reads them).
  - The marks made on a page (`DeviceHighlight`, `DeviceInk`, `InkPlace`) and `SentComment` are feature-kit's
    (`pdf-marks.ts`, in `kuraa.host` 5.0, which no release has carried), given again by Devices' contract: References'
    contract writes a library's PDF with them too (`PdfMarkWrite`), and the two contracts cannot take them from each
    other (Devices depends on References, and each is shared on one side the other is not).
- **The broker** (`broker.ts`, in Devices' person part) reads the kinds contributed, opens each device once for the
  person and every workspace, forgets a connection as its provider says its account changed, fans each change out,
  and gives a device without `pages.edit`, `library.makeFolder` and `library.trash` while changing it from Kuraa is off.
  The switch is kept on this computer (`kept('writes')`, where the move puts the old one) and carried to every computer
  of the person's by Devices' setting for them (`writes`, `{ <device>: true | false }`): Devices' panel writes both,
  and where the setting says of a device, what is kept follows it as the part starts and as the setting changes. (A
  setting that won outright, as first built, left a switch made by the route alone, on this computer, overruled.)
- **What the core kept** is Devices' own: `kept('pdf-links')`, the notebooks linked `kept('links', { yours: true })`,
  and `kept('writes')`. The PDF a document is sent as, and the workspace an origin names, are `kuraa.rendered`'s.
- **device-remarkable** is a person's feature (`scope: "person"`, `runtimes` node, `onByDefault`), requiring
  `kuraa.host` 5.0 and `devices.kinds` 1.0, `may` network. Its person part contributes the kind; `remarkableDevice`
  stays for its tests and the browser tests. The cloud's hosts (`webapp-prod.cloud.remarkable.engineering`,
  `*.remarkable.com`) are its pairing's `hosts`, not the manifest's: a credential's hosts are the feature's too
  (network.ts), so one list says both. Its requests go through `ctx.fetch` (what checks the pairing, the credential
  context's), paced as one; the socket that tells of syncs is rmapi-js's own, which no `fetch` sees. `pace.json`,
  `cloud.json` and `origins.json` are in `ctx.cacheDir()`: the computer's cache (`features/device-remarkable`), shared
  by every Kuraa on it, or a seat's own; the last two are deleted as the pairing is. The pairing says `seat: true`.
- **The account keeps what it says of itself**: `CredentialAccount.limits` (feature-kit, unreleased 5.0), kept beside a
  credential (`plainKeeper`), so a reMarkable account not on Connect is still said in its row and in Devices.
- **The move** (`packages/host/src/devices-moved.ts`), as the person's parts start, beside their key and in a seat's
  folder: the pairing to `features.device-remarkable/pairing` (sealed again under its new name where the person's
  other computers had it), its `writes` to `features/devices/writes.json`, `devices/links/` and `devices/pdf-links.json`
  (or the older `pdf-links.json`) to `features/devices/`, and `devices/cache/remarkable/` to the provider's cache.
  Never over what is there; what could not be moved stays, said in the log.
- **Gone**: run-kit's `./devices`, `RunComponent`, `defineRunComponent` and `kuraa.run.devices` (refused by name in a
  manifest, saying where devices went); the core's `kuraa.devices` service; the host's `devices.ts`, `devices-service.ts`,
  `loadDevices`, `RunProviders.devices` and `.acknowledgments` (a feature says its own); the loader's run components
  (`LoadedComponents.run`, `isRun`, `RUN_KINDS`; `run.components` is the names given with `--component` alone);
  `BRINGS.devices` and `ComponentInfo.brings` `'device'`; the `devices` credential kind; and Settings › Components'
  Devices section, with `ComponentKind` `'devices'` (feature-kit's client, `kuraa.page` 5.0, unreleased). `shell.settings`'
  `beside` is left in its point, which nothing now uses. run-components gives `deviceKinds` (in `nodeFeatures`), and a
  server's seats have them where they keep their people's credentials.
- **Sealed**: both lose their `"unsealed"` mark. Devices' classes start with `devices-` (`device-doc…` is
  `devices-document…`, `device-…` `devices-…`, the bar menu, ink, page ink, page text and PDF link classes prefixed, the
  view's root `devices-view`), its eight `<style>` blocks are `styles.css`, returned as its page part's `styles`, and
  it imports only shared modules. `component-classes.test.ts` listed no exception for either.
- **The tablet trial is the owner's**: the browser tests run a provider of their own and rmapi-js's test cloud; no
  real tablet has been paired, moved or written to from this build.

### Read aloud

**The broker: read aloud.** It already holds what was said (`kept-passages.ts`, 0298) and merges the system's voices,
which are the page's (`platform.speech`).

**The provider contract: `read-aloud.voices` 1.0**, in `@kuraa-writer/read-aloud/contract`:

```ts
contribute(VOICES, {
  id: 'kokoro', label: 'Kokoro', description: '…', version: 'kokoro-82m-v1.0',
  sendsTo?: 'ElevenLabs', privacy?: '…',
  credential?: 'key', account?(): Promise<{ name: string } | null>,
  downloads?: ['kokoro-model', …],              // the ids of what it declared it fetches (§5)
  unusable?(): Promise<string | null>,
  voices(): VoiceInfo[] | Promise<VoiceInfo[]>,
  say(voice: string, text: string, o?: { signal?: AbortSignal; around?: { before: string; after: string } }): Promise<SaidPassage>,
});
```

What leaves the shape:

- the `credential` argument of `voices` and `say`;
- `downloads` as objects: a provider declares them on its `defineHost`, and the core lists and fetches them;
- `letGo`, as each provider's part hears memory short on its own (`onMemoryLow`), and the core's `memoryShort` names
  no voice.

**The service: `read-aloud.speech` 1.0**, from read aloud's person part: `sources`, `voices`, `say`, `version`,
`fetch`, `consent`. These are today's `VoicesService`, with `consent` given the workspace it is for. Its consumer is
read aloud's own workspace part, whose routes the player asks, as today.

**What read aloud holds**:

- consent per workspace, per source that sends text away (`kept`, by the workspace's id);
- the sources' states, with their downloads read from the core;
- refusing to `say` before consent;
- the passages kept.

**Its providers**:

- **voice-kokoro**: a feature, `runtimes` node. Its model and runtime are declared downloads, fetched by the core, so
  its own `fetch` of the model goes.
- **voice-cloud**: a feature with two contributions (ElevenLabs, Speechify), each credential its own
  (`features.voice-cloud/elevenlabs`, `/speechify`), moved once from `voices/<id>`.

**The host and the page.** On a server, read aloud's person part has no person, so there are no host voices, as today.
On a phone, Kokoro and the cloud say `node`, so the player reads with the system's voices, as today.

*Read aloud, as built (6 December).* Read aloud the broker, Kokoro (`voice-kokoro`) and Cloud voices (`voice-cloud`)
its providers, and the move, in one merge; the core's `kuraa.voices` (`VOICES_SERVICE`), its host code
(`voices-service.ts`), the `voices` credential kind, run-kit's `voices` module and kind (`kuraa.run.voices`, `RUN_KINDS`,
`brings.voices`) and Settings › Components' *Voices* tab are gone. All three are sealed (no `"unsealed"`): read aloud's
look is its own `styles.css` under the `read-aloud-` prefix (the page's stylesheet had its `.ra-` rules). Checked
against the code, where it differs from the above:

- **The contribution has no `credential`**, as References' has none: a source that needs a key has `account()`, null
  without one, and the key is shown and entered in the provider's row under Settings › Components › You. Cloud voices
  has one credential per service, named by it (`elevenlabs`, `speechify`), each labelled with its service (*API key for
  ElevenLabs*), since two rows both saying *Your API key* could not be told apart. Its `hosts` are the services' own,
  on each credential.
- **`downloads` are the provider's `GivenDownload`s, not ids.** `ctx.download(id)` gives a feature its own downloads
  alone, so read aloud could not read another's by id: the provider passes `ctx.download(id)` for each, and read aloud
  reads `state()` and calls `fetch()`. `DownloadState` gained `bytes` (the download's `downloadBytes`), for the
  player's *Kokoro voices: download (200 MB)*. Kokoro's own code still does the fetching, as `Download.fetch`: the core calls it when
  read aloud or Settings asks. It fetches with the global `fetch`, which the host's check of hosts does not see (as
  Zotero's stream); its manifest's `hosts` (`huggingface.co`, `*.hf.co`, `github.com`, `*.githubusercontent.com`) say
  where, not checked against those services' redirects as they are now.
- **`say` resolves to the passage or `{ failed, status? }`**, not a rejection. A contribution is guarded: a function
  that throws is taken as saying nothing, its error in the log only, so *ElevenLabs did not accept your key* or *not on
  this computer yet* would have reached the player as nothing. The contract gives `saying(fn)` (a provider's `say`,
  its throw turned into words and status) and `passageOf(r)` (the other way); read aloud refuses with the provider's
  words and status, and a `say` that gives nothing as *could not say this passage* (502). `voices()` or `account()`
  giving nothing is read as none.
- **Consent is held by read aloud's person part, not by `kept(name, { yours: true })` in its workspace part.** Its
  service's `say`, `sources` and `consent` take the workspace, by its first commit (`kuraa.rendered`'s `workspace()`,
  so the same in every copy), and it is kept as `kept('consent/<the first commit's SHA-256, 24 hex digits>')`: the
  names the core kept it by, so the move renames a folder. The workspace part refuses the consent route before the
  workspace has a commit.
- **The system's voices stay the page's.** No provider wraps `platform.speech`: the player reads with them beside the
  host's, and with them alone where read aloud's person part finds no provider (a phone, a seat, a server).
- **Kokoro and Cloud voices run under Node only** (`runtimes` node), so they join Zotero in
  `@kuraa-writer/run-components`' `nodeFeatures` and `nodeManifests`, not `@kuraa-writer/features`. Seats do not get
  them. Kokoro's part lets go of its model on `onMemoryLow`, and the core's memory-short path names no voice.
- **The move** (`voices-moved.ts`) runs once, after References', as a host that manages its person starts their parts:
  each key from `voices/<service>` to `features.voice-cloud/<service>` (`fromStore` kept; sealed again under its new
  name where your settings' store shared it, the old name taken out, its travel carried), the consents from
  `voices/consent/` to `features/read-aloud/consent/`, and the old cache folder removed. Nothing is moved over what is
  there.

## 5. What the core adds first (H8a)

These are the hooks the brokers stand on. They make one merge, in step 1 beside H1–H4, and nothing moves in it.

| Hook | Where | For |
|---|---|---|
| **`PersonPart.contributes` and `PersonPart.services`**: a person part contributes to points and offers services, as a workspace part does; any part of a feature naming the service may ask for it, its own included | `kuraa.host` 5.1 | every broker and provider |
| **A credential kept in a seat**: `seat: true` on a feature's credential, kept in the seat's own folder where the server lets seats keep credentials (today's `--no-seat-devices`, renamed `--no-seat-credentials`), the subpanel saying that the server can read it (0181) | `kuraa.host` 5.1 | device-remarkable |
| **Downloads declared**: `downloads` on `defineHost` (run-kit's `RendererDownload`, moved to feature-kit), listed with the tools and fetched once per computer as renderers' are; a part reads one's state and starts it (`ctx.download(id)`) | `kuraa.host` 5.1 | voice-kokoro |
| **Kept beside the person's keys for one workspace**: `kept(name, { yours: true })` in a workspace part, as the core's services' `kept(name, { workspace: true })` was (the seat's folder in a seat; null where the host keeps nobody's) | `kuraa.host` 5.1 | the Library's and Devices' links, read aloud's consent |
| **`kuraa.rendered` 1.0**: `pdf(path)` (the latest render as a PDF, its title, the workspace's name and its origin) and `workspace()` (the workspace's first commit) | a host service of the core's | Devices |

*H8a, as built (6 December).* Nothing moved: no provider, broker or person's data. Checked against the code:

- **The version is `kuraa.host` 5.0, not 5.1.** No release has carried 5.0 (v0.23.2's table still says `kuraa.feature`
  4.21), so the additions join it, as 0426 has an addition to `kuraa.page` join 5.0 while none has. They carry no
  `@since`, and a manifest saying `kuraa.host` 5.0 has them all (component-test's `acme-broker` fixture checks it).
  `kuraa.rendered` 1.0 is a new entry in feature-kit's `POINTS`.
- **A person part's contributions and services** (`PersonPart.contributes`, `.services`; `person-parts.ts`). A broker
  reads them with `PersonContext.contributions(point)`, its manifest providing the point, as a workspace part does, and
  `onContributions`, told once every person part has started and again as they close. A workspace part's
  `contributions` and the core's own points (`toCore`) count them too. `ctx.service(name)` finds a person part's service
  from any part of a feature naming it, its own included: in a workspace part after the workspace parts' (whatever the
  workspace has on: the person part runs for the person), in a person part beside the core's. Before, a person part
  could ask for the core's services alone: a dotted name was read as `kuraa.<name>`. A service by a name not under the
  feature's id is logged and left out, as a workspace part's is. A person part now starts only where the features it
  requires are loaded (`onForPerson`), so a provider is off while its broker is.
- **`seat: true`** is on `FeatureCredential` (a feature's credential, not run-kit's kinds). In a seat, `askers` lists
  the features' credentials that say it, kept in the seat's folder (`<seat>/features.<id>/<name>.json`), and
  `keepsHere` gives them to the feature's parts there. The host's option `seatDevices` is `seatCredentials`, the
  server's `devices` is `credentials`, and the flag is `--no-seat-credentials`. `--no-seat-devices` is still taken, as
  servers update themselves (0284) and one started with it would otherwise not start. The subpanel needed nothing new:
  in a seat `GET /api/credentials` says `onServer`, and `CredentialRow` says that the server can read every credential
  it shows there. `mountCredential` stays the backups' until the brokers' panels use it.
- **Downloads.** The declaration is feature-kit's `Download` (`downloads.ts`, with `DOWNLOAD_ID`, `DownloadState`,
  `GivenDownload`); run-kit's `RendererDownload` is an alias of it until run-kit 5.0. A feature's downloads are listed
  with the tools while it is loaded, on or off, and `ctx.download(id)` gives `state()` and `fetch()`, which joins a
  download under way. Ids are one namespace for the computer, as the voices' were: the first declared is listed. A
  download's own `fetch` is the component's code, unchecked as a renderer's is.
- **`kept(name, { yours: true })`** is a `WorkspaceContext` overload: `<person folder>/features/<id>/<name>/<the
  workspace's folder, hashed>.json`, laid out as the core's `kept(name, { workspace: true })` (`devices/<name>/…`), so
  the move of Devices' and the Library's files is a folder's rename. Null where `personFolderOf` is.
- **`kuraa.rendered`** is `rendered-service.ts`, on every host, a server's too, as rendering is. A person part gets null.
  The core's `devices` service's `rendered` and `workspace` call it until Devices moves.
- **`may`**: none of these is gated, as 0427 gates none. `MAY` and Kuraa's manifests' `may` are unchanged, and so are
  the JSON Schemas: the manifest names no points, and `seat` and `downloads` are checked by the host's `FeatureShape` as
  a host half loads, which `checkComponent` runs.
- **component-test**: `kuraa.rendered` is one of the host's services that `check` says a manifest names unused. The
  fakes are in their own section of `component-fakes/src/host.ts`: `fakePersonContext`'s `contributions` and
  `setContributions`, `downloads` on both fakes (fetching nothing, recorded in `fetchedDownloads`), `fakeHostContext`'s
  `yours`, and `fakeRendered`.

## 6. What becomes of run-kit, and of "run component"

**Leaving run-kit**:

- `references.ts`, `devices.ts` and `voices.ts`, to their brokers' contracts;
- `REFERENCES_SERVICE`, `DEVICES_SERVICE`, `VOICES_SERVICE`, and the core's `kuraa.references`, `kuraa.devices` and
  `kuraa.voices` from feature-kit's table;
- `RunComponent`, `defineRunComponent`, `RUN_KINDS`, `RUN_KIND_OF`, `RunKind`, `RUN_API_VERSION` and
  `RUN_API_MINOR` (Q7);
- the credentials' re-export, which is feature-kit's;
- `RendererDownload`, to feature-kit (§5).

**What it is afterwards: `@kuraa-writer/run-kit` 5.0.0**, the kit for **running programs** (Q8). Everything left in it
runs one: engines, environments, tools, renderers, runs, a format service's LibreOffice, and the Node helpers
(`/node`). The name fits it better than before. Its `POINTS`:

| Point | Contributed by | Was |
|---|---|---|
| `kuraa.run.engines` 1.0 | engine-r | `kuraa.run.code` 1.0, with `RunComponent.engines` |
| `kuraa.run.environments` 1.0 | env-podman | the same, `.environments` |
| `kuraa.run.tools` 1.0 | tool-tinytex | the same, `.tools` |
| `kuraa.run.renderers` 1.0 | render-pandoc (with its page programs, 0426 H7) | the same, `.renderers` |
| `kuraa.run.formats` 1.0 | office | unchanged, `.formats` |

The four code points share their processes, policies and packages, so a change to what they share raises all four,
and a change to one alone raises only it. This is finer than 0326's one version and no looser. 5.0.0 is set by
`pnpm release` from the table (0403 step 7), as points went. It replaces both majors 0403 and 0418 foresaw: **the
separate run 5.0, and the services' kit**, which is not made, because each service went to its broker.

**The code providers become features too** (Q7). engine-r, env-podman, tool-tinytex, render-pandoc and office's host
half each become `defineHost({ contributes: [contribute(ENGINES, r)] })`, `scope: "device"`, as sync-git became one
with data alone. The core is their broker and calls them with the contexts it makes, as now.

- **What may run code is still the operator's**: the programs that start a host still pass which of them it has
  (`standardRunComponents` joins `standardFeatures`), and a server's flags leave some out.
- **`brings`** lists `features` alone, beside data (formats, blocks, themes and languages, by their own fields).
- **What goes from the loader and from Settings**: `loadRunComponents`, `components.ts`'s kinds, the manifest's
  `engines` … `voices` and `formatServices`, and the kinds' tabs. Settings › Components lists every component by its
  scope, and each says what it contributes to.

**"Run component" goes as a word.**

- **The code** says *feature* for every component with a host or page part (`brings.features`), as the manifest
  does. It says *provider* only for the relation (contributing to a provider contract), and *kind* not at all
  (`RunKind`, the askers' `kind`).
- **The wiki** says *component*, named by what it does for whom: "a reference library for References", "a device for
  Devices", "a voice for Read aloud", "an engine for running code". Four pages change: *Making components*,
  *Running a host* (`--component`), *Running R code* and *Development*'s table, along with the pages on reference
  libraries, devices and read aloud where they say *Settings › Components › Reference libraries*.

**Format services** stay `kuraa.run.formats`, the core's, until Format 4.0 says whether a format's host half joins
`kuraa.format` in editor-kit (Q9). Office already brings both a format and a format service.

### The end of run components, as built

§7's fifth merge, on branch `worktree-427-end`, after References and read aloud and before Devices. What it holds:

- **The four code providers are features.** engine-r, env-podman, tool-tinytex and render-pandoc each export
  `defineHost({ id, contributes: [contribute(ENGINES, r)], acknowledges })`, its manifest `"scope": "device"`,
  `"onByDefault": true`, `"brings": { "features": [its id] }`, requiring `kuraa.host` 5.0 and its point at 1.0, with a
  `label` and a `description` now that it brings a feature (0426 let them have none); feature-kit a peer, as for every
  feature. The lint's FEATURES list has them, so they are held to a feature's imports.
- **run-kit's `POINTS`** are `kuraa.run.engines`, `.environments`, `.tools` and `.renderers` 1.0, each an
  `extensionPoint` (`ENGINES`, `ENVIRONMENTS`, `TOOLS`, `RENDERERS`), and `kuraa.run.devices` 1.1 (below).
  `kuraa.run.code` is gone: a manifest that names it in `requires` or `uses`, or brings `engines` … `renderers`, is
  refused saying where they went. `RUN_KINDS`, `RUN_KIND_OF`, `RunKind`, `RUN_API_VERSION`, `RUN_API_MINOR`, the
  credentials' re-export and `RendererDownload` (feature-kit's `Download` in its place everywhere) went. The code
  module's `@since` tags name the four points.
- **The core is their broker** (`packages/host/src/run-providers.ts`, in place of `components.ts`): `runProviders`
  reads the four points from the features loaded, only where the feature's manifest names the point (requires or
  uses) at a major this host serves; a contribution to a point it does not name is passed over, said in the log. Two
  features giving the same id (the engine `r`) stop the host, saying which; each is checked as a run component's was.
  It keeps which feature gave each (`featureOf`), for Settings.
- **What may run code stays the operator's.** The programs that start a host pass them as features
  (`@kuraa-writer/run-components`' `codeFeatures`, and `nodeFeatures` with Zotero and the voices: the CLI, the desktop
  app, the server; `standardRunComponents` is gone), and which languages are on is still `--engine` and `--env` (a
  server's `runCode` options; a seat none). A seat is given `codeFeatures` with no engine on, for its renderers
  (Pandoc), as its run components gave them before; a phone (host-bare) render-pandoc alone, the others needing Node.
- **`brings`** names `features`, `formats`, `blocks`, and `devices` (the bridge), themes, styles and languages being
  data by their own fields; `engines` … `renderers` went from the manifest's schema. What a feature contributes to running code is claimed as
  its own (an id loaded once, a renderer's described formats its publisher's), not named in `brings`.
- **Settings › Components**: the Languages, Environments and Tools parts went (`ComponentKind` is `formats`,
  `blocks`, `features`, `devices`). The Host tab lists every feature by where it is switched (*For a workspace*, *For
  each person*, *For each device*), each saying what it contributes: its languages (on or not on this host), its
  environments (in use, not sandboxed, not available), its renderers, what it adds to (0146), and its tools and
  downloads with their state and Download or Remove (`ComponentTool.vue`). A format's download (LibreOffice) is in the
  format's row. The owner's *Run code in documents* switch and the choice of environment are above the features
  where any gives a language. The catalog says each engine's, environment's and renderer's feature, and each tool its
  component (`ToolInfo.component`).
- **"Run component" went as a word** from the code and the wiki but where it names the devices' bridge: *feature* for
  the component, *provider* for the relation, *device* where a credential's or an acknowledgment's owner was "a run
  component". The wiki's *Making components* (a section, *Running code: a device's feature*), *Running a host*
  (`--component`), *Running R code*, *Development*'s table (render-pandoc's row added) and *Using Kuraa* (Kokoro's
  download in its row) changed; the component template's README too.

**Where the code differed from this record:**

- **Office was already its format's own.** 0428 step 3 made office's service a member of its format and removed
  `kuraa.run.formats` (run-kit 5.0.0), so §6's row for it, "office's host half" becoming a feature, and *Format
  services* above are out of date: office was not touched here.
- **run-kit was 5.0.0 already**, set by hand in 0428 step 3. `node scripts/kit-versions.mjs` says it stays 5.0.0
  (since v0.23.2: the four points added, `kuraa.run.code` and the services' points gone, `kuraa.run.devices` as it was).
- **A device's feature had no host part** (0417 §10: `scopeProblem` refused one). It may now have one that only
  contributes (`contributes`) and says what it rests on (`acknowledges`); anything more is refused, saying so.
- **The device's switch is honoured.** Each provider is a device's feature, so it is read only where it is on for the
  device (Settings › This device, the hub's settings; a host started alone, by `onByDefault`), and turning one on or
  off there reconfigures every open workspace (the hub's `setDeviceFeature`). The record said nothing of it.
- **`run.components` stays**, for what is named by path or package (`--component`: loaded with its manifest, so a
  feature that runs code from elsewhere arrives as a feature) and for the devices' bridge.

**Left for the Devices merge** (0427 §7, 4), the smallest bridge that keeps device-remarkable a run component, each
marked in the code as going then:

- run-kit: `RunComponent` (now `name`, `devices`, `acknowledges` alone) and `defineRunComponent`, `./devices` and
  `kuraa.run.devices` 1.1;
- `@kuraa-writer/run-components`' `standardDevices`, passed in `run.components` by the CLI, the desktop app, the server
  and the seats (only with seat credentials);
- the host's `loadDevices` (refusing a run component that brings anything but devices, saying where it went),
  `RunProviders.devices` and `.acknowledgments`;
- the loader's run components (`LoadedComponents.run`, `isRun`, `RUN_KINDS = ['devices']`, a run component's claims),
  `BRINGS.devices` in the manifest's schema, `ComponentInfo.brings`' `device`;
- the credentials' `devices` kind (credentialed.ts) and Settings › Components › You's Devices part.

**Tests**, through the gate one at a time: the host's for components, running, the runner, packages, own components,
render formats, devices, component packages, shared modules, rendering, drawings, imports, tools, feature credentials
and an outside component; the four providers', run-kit's, run-components' and component-test's (sealed and outside
among them); the browser specs `pnpm e2e-for` names but for the specs' shared setup (which names all 81), 39 of them
in the web engine, components, components-folder, component-client, component-format, block-renderers and run among
them; and `pnpm test:integration` once. All passed but what fails on `main` too (`apps/tauri/test/release.test.ts`,
and host-bare's `bare.test.ts`, whose build needs git-native's addon, not built in a fresh worktree); preferences.spec
timed out once under load (the machine at 18 on 12 cores) and passed alone. Podman was down on this computer, so what
runs R in it (run.spec's, render.spec's, runner.test's, packages.test's) was skipped; the desktop app's spec
(tauri.spec, `pref-run` read in Settings › Components › Host) was not run.

## 7. The order

0426 §4 puts each broker's point in the merge that seals its broker. Kuraa's own providers move **in their broker's
merge** (Q10), so no adapter is needed. A provider sealed earlier (voice-cloud and voice-kokoro in step 2,
device-remarkable and references-zotero in step 3) stays a sealed run component until then, contributing to
`kuraa.run.*`. Its seal holds across the move, as the seal test runs on a feature as on anything.

1. **H8a** (§5), in step 1, beside H1–H4.
2. **References, first**, as its own merge, after references-zotero is sealed with H6 in step 3. Its broker is new,
   so it is sealed from birth, and it reads nothing of the editor, so it need not wait for 0423. The merge holds:
   - the package;
   - Zotero moved;
   - the core's `references` code gone;
   - the Library's and Devices' calls changed to `references.libraries` (both still unsealed, a few lines each);
   - the key and the kept files moved.
3. **Read aloud**, in step 5's read-aloud merge, with voice-kokoro and voice-cloud: `read-aloud.voices`. It is the
   smallest of the three in the host (156 lines), with one consumer and no seat.
4. **Devices, last**, in step 5's devices merge after H9, with device-remarkable: `devices.kinds`, `kuraa.rendered`
   used, and the pairing moved in seats too.
5. **The end of run components**, a merge after step 3, once render-pandoc has H7. It holds:
   - the code providers and office's format service as features;
   - run-kit's points as in §6;
   - `defineRunComponent`, `standardRunComponents` and the loader gone;
   - the wiki.

   It may go before or after 4: it touches no broker's point.

## What it costs

- **Merges.** Three are added to 0426's sixty: H8a, References and the end of run components. Read aloud's and
  Devices' merges in step 5 grow, each by a provider or two.
- **Code that moves.**
  - Out of the host: 837 lines, three askers, two `SERVICES`, a branch of `memoryShort` and the runner's voices.
  - From run-kit to three contracts: 964 lines.
  - In Settings: three tabs and the `beside` panels, replaced by three brokers' panels.
- **Tests move with the code.** `references.test`, `devices.test`, `voices-service.test` and `voices-routes.test`
  move from the host to their brokers' packages, on the fakes (`fakePersonContext` gains `contributes`, `services`
  and a download). The settings specs that open the kinds' tabs open the brokers' panels.
- **Person's data moved once**:
  - four credential names (on the computer, in the system's key store, 0391, and in a seat's folder);
  - the choices kept beside the keys, into your settings;
  - the files kept beside the keys, into the Library's and Devices' own.

  Zotero's copies are fetched again, which is slow once for a large library.
- **`PROTOCOL` is unchanged.** Your settings gain three features' entries.

## Risks

- **The phone.** The brokers run on Bare and the providers say `node`, as today. So a phone has no Zotero, tablet or
  Kokoro, and has the system's voices. As features with `ctx.fetch`, Zotero's and the cloud voices' providers could
  later say `bare` without asking anything more of the core. References must say `bare` from its first commit.
- **Credentials.**
  - **The sealed copies on the person's other computers (0206) are kept by name.** A computer on an older Kuraa does
    not know the new names, and keeps using its own copy until it updates and moves its own.
  - **A key typed on an older computer** after another computer moved goes under the old name, and is moved when that
    computer updates.
  - **A provider's credential in a seat is new for features** (`seat: true`), and 0385's warning that the server can
    read it must reach the subpanel as before.
- **The Library's reach.** The Library no longer opens libraries itself. It asks References, which runs only where the
  host manages its person, as `kuraa.references` was given today. Switching References off stops citing from libraries
  everywhere for that person, and the Library says so (`whyNone`). Switching the Library off in a workspace no longer
  stops Devices from writing a tablet's marks to Zotero.
- **A provider used by two brokers.** Kokoro is already a provider twice: to read aloud's voices, and of downloads to
  the core. Later, Zotero could be a source of results for the workspace's search (0418 §9). The credential is the
  provider's, so both relations share it without either broker seeing the secret, and its person part runs once.
- **Person parts asking each other.** Devices' PDF links ask References' service from a person part. The host makes a
  person part's services when asked, as it makes the core's, after every person part has started. A service asked of a
  feature that is off is null, and `onContributions` tells as it comes.
- **A library's own `fetch`.** A provider whose library calls the global `fetch` escapes the check. `check` says so
  (0417), and Kokoro's model fetch, the one known case, goes to the core's downloads.

## Questions for the owner

1. **The brokers**: voices read aloud's, devices Devices', reference libraries a References feature's; code and format
   services the core's, in run-kit; syncs the core's (0422). *Recommended: it is 0418 §9's list, with each reason in
   §1.* *Settled by [0427](0427-run-kits-kinds-become-brokers-points.md).*
2. **References apart from the Library**: a person's feature with no view, owning `references.sources` and offering
   `references.libraries`, with the Library and Devices its consumers. The other way: the Library itself the broker
   (`library.sources`), one package fewer, but a workspace's feature holding the person's libraries, with Devices
   needing the Library on. *Recommended: apart. It is 0418's own example, and a second view could then use the
   libraries without Kuraa's.* *Settled by [0427](0427-run-kits-kinds-become-brokers-points.md).*
3. **Whose credential**: the provider's own, declared on its `defineHost`, read by its part, never seen by the broker.
   The other way: declared in the contribution and kept by the core under the broker's point (as 0422's backup kinds
   are), handed to the broker to pass on. *Recommended: the provider's. A third party's provider then trusts no broker
   with its key, and one provider serves two brokers with one key.* *Settled by [0427](0427-run-kits-kinds-become-brokers-points.md).*
4. **The choices beside a key** (libraries on, notes edited, marks written, a tablet's pages written) moved into the
   broker's settings for the person, following them to every computer. Or kept on each computer, as now.
   *Recommended: your settings. They are choices, not secrets, and 0422 moved backups' the same way.* *Settled by [0427](0427-run-kits-kinds-become-brokers-points.md).*
5. **Moved once, or entered again**: the four credentials and the kept files moved as each computer updates, or
   entered again (merit over compatibility). *Recommended: moved. A reMarkable otherwise needs a new one-time code, and
   a note not yet sent would be lost. Library copies are caches and are fetched again.* *Settled by [0427](0427-run-kits-kinds-become-brokers-points.md).*
6. **Providers as person features** that require their broker's point, so they are off with it. *Recommended: yes. It
   is what sync-git is.* *Settled by [0427](0427-run-kits-kinds-become-brokers-points.md).*
7. **The code providers as features too**, contributing to run-kit's points, with `defineRunComponent`, `RunComponent`
   and the manifest's kinds gone, in one merge after step 3. Or kept in their shape, with only the word changed.
   *Recommended: features. Then one shape for every component with a host half, `brings` lists no sorts, and their
   network is checked.* *Settled by [0427](0427-run-kits-kinds-become-brokers-points.md).*
8. **run-kit afterwards**: named `run-kit`, at 5.0.0, the kit for running programs, its points split into the four code
   points and `kuraa.run.formats`. No services' kit. Or renamed `code-kit`. *Recommended: keep the name. All that is
   left runs a program.* *Settled by [0427](0427-run-kits-kinds-become-brokers-points.md).*
9. **Format services** left as `kuraa.run.formats` until Format 4.0 decides whether they join `kuraa.format`. *Format 4.0 decided it ([0428](0428-format-4-a-formats-meaning-the-editors-look.md)): each format's own host member of `kuraa.format` 4.0; `kuraa.run.formats` leaves run-kit.*
   *Recommended: yes. Moving them twice costs more than waiting.* *Settled by [0427](0427-run-kits-kinds-become-brokers-points.md).*
10. **The order**: H8a in step 1; References first, as its own merge after references-zotero's seal; read aloud and
    Devices in their step 5 merges; the end of run components after step 3. Each provider moves in its broker's merge,
    with no adapter. *Recommended: no outside component brings a kind, so an adapter would serve nobody.* *Settled by [0427](0427-run-kits-kinds-become-brokers-points.md).*
11. **Downloads declared on `defineHost`** (the core's, listed with the tools), or a point of the core's that providers
    contribute their downloads to. *Recommended: on `defineHost`, as credentials are. A download is a component's need
    of the core, not a job with interchangeable doers.* *Settled by [0427](0427-run-kits-kinds-become-brokers-points.md).*
