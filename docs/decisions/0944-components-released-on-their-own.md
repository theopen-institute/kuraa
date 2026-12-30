---
status: in progress
area: components
changes: [0196, 0221, 0291, 0925]
---
# 0944 · Components released on their own, from a signed catalogue

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0964](0964-looking-for-updates-turned-off-and-the-source-linked.md), [0988](0988-the-catalogue-waits-for-the-budget.md) and [1034](1034-a-components-release-tested-by-its-own.md).
<!-- /made -->

**Status: decided by the owner (2026-12-19), *"Yes, start building this"*; steps 1 and 2 built, 3 and 4 on the desktop.** Asked by the owner: *"My goal would be to allow release cycles that
are separate from the core. Right now, the core is updating very rapidly, but down the road I expect core and
especially contracts to stabilize significantly. Components may have very different cycles, with some staying stable
for months while others iterate rapidly. For many components as well, it's acceptable for different uses to be on
slightly different versions, whereas version parity is important to keep constant within a workspace. This means that
core updates have an operations cost that components don't need to have."* On restarts: *"my real goal is just to
decrease user friction associated with restarting constantly; if it requires rebooting the host behind the scenes,
that's fine, especially if it's fast and seamless."* On the iPhone: *"it'd be nice to give full plugin functionality on
iOS if feasible."* They then set the four kinds below, and asked for this design. Deciding it, they put the wait for
steady contracts aside: *"I'm not too worried about changing contracts, as that can be covered with a new core build
with updated base components."*

## What is there

- **Kuraa's own components are compiled into each build** ([0841](0841-kuraas-own-components-made-from-their-manifests.md)):
  `dev/scripts/own-components.mjs` writes static imports from every manifest into `core/own-components/made/`; the
  page carries every page half, the Node host every host half, the iPhone's Bare host every one whose `runtimes`
  include `bare`. A component's version (all `0.1.0` today) means nothing; the app's version is the only one.
- **Components from elsewhere** ([0196](0196-components-from-elsewhere.md), [0925](0925-your-components-from-a-git-repository-or-a-zip.md))
  are built folders in the host's Components folder, added from a folder, a git repository or a zip file, their source
  kept by the host (`.sources/`), an update staged in `.updates/<id>` and put in place as the host starts
  (`applyUpdates`). Their ids carry their publisher's word (`acme.cards`); Kuraa's own ids, with no dot, are not
  theirs to take, and an id already loaded is refused. Desktop and servers only: the phone's host runs with
  `withoutComponents` and loads nothing from a folder.
- **Points and their versions** ([0403](0403-one-manifest-versioned-points.md),
  [0434](0434-feature-kit-split-by-part-old-majors-served.md), [0808](0808-every-published-contract-held-to-the-last-release.md)):
  a host serves a component when the majors are the same and the component's minor is no newer; old majors are
  served by translation once the kits are published; `pnpm compat` compares every published contract with the last
  release.
- **What a workspace needs a reader to know** ([0208](0208-what-a-kuraa-must-know.md)): `.kuraa/format.json`
  names each thing written that an older Kuraa would misread, a component's begun with its id (`sets:typed-columns`).
  A host meeting a name it does not know pauses saving, edits kept, until it is updated.
- **The desktop's code-only updates** ([0145](0145-code-only-updates.md), [0280](0280-a-smaller-code-update-and-a-steadier-shell.md)):
  a manifest of every file's size and SHA-256, signed with minisign by the updater's key; the archive checked file by
  file against it; kept in `<data>/code/<version>/`, its signature checked again at each start; each start of it a
  *trial* (`hello` within 2 minutes, then 60 s alive), a failed trial marking it `bad` and starting the app again on
  its own code, once.
- **The host restarted behind the window** ([0827](0827-the-host-started-again.md)): a desktop host that ends is
  started again by the shell, keeping its port and access code, and the page reaches it again by itself. Edits are not
  lost meanwhile: each room's document is kept in the page's IndexedDB with what the host last acknowledged (0136), and
  the host journals edits as they arrive (0809). The iPhone's shell has the same (`Host.swift`'s `restart()`, used when
  the app comes back from the background). Neither restarts the host on request, and the desktop chooses its code once
  per app (`code::running`).
- **On the iPhone nothing is fetched to run** ([0221](0221-a-host-on-phones.md), [0291](0291-kuraa-on-an-iphone-and-in-testflight.md)):
  `refuseDownloads` on App Store rule 2.5.2. 0221 left open *how App Review treats components' page halves loaded at
  run time*.

## Apple's rules, as they stand

Read 2026-12-19 from the App Review Guidelines. **2.5.2** still forbids an app to *"download, install, or execute code
which introduces or changes features or functionality of the app"*. **4.7** makes an exception: *"Apps may offer
certain software that is not embedded in the binary, specifically HTML5 and JavaScript mini apps and mini games,
streaming games, chatbots, and plug-ins"*, the app answering for all of it, with conditions:

- **4.7.1**: privacy rules followed; *"a method for filtering objectionable material, a mechanism to report content
  and timely responses to concerns"*.
- **4.7.2**: *"Your app may not extend or expose native platform APIs or technologies to the software without prior
  permission from Apple."*
- **4.7.3**: no data or privacy permission shared with one piece of software *"without explicit user consent in each
  instance"*.
- **4.7.4**: *"an index of software and metadata available in your app. It must include universal links that lead to
  all of the software offered in your app."*
- **4.7.5**: software beyond the app's age rating identified and restricted by age.

Obsidian, for comparison, lets its mobile apps install community plugins: plain JavaScript (`main.js`, `manifest.json`,
`styles.css`) from each plugin's GitHub release, run in the app's web view with web APIs only; a plugin that needs
Node or Electron declares `isDesktopOnly`.

## Decided (proposed)

### 1. Four kinds, one way of reaching a device

| Kind | How it reaches a device | Whose word lets it run | On an iPhone |
|---|---|---|---|
| **Kuraa's, carried** | In the app; a newer version from the catalogue takes its place | Kuraa's catalogue key | Yes: the carried copy, or a newer one fetched (§9) |
| **Kuraa's, not carried** | From the catalogue, when it is first turned on | Kuraa's catalogue key | Yes, where it can run there (§9) |
| **Listed** (another's, in Kuraa's catalogue) | From the catalogue, when turned on | Kuraa's key over its archive's hash | Yes, where it can run there (§9) |
| **Your own** (any other) | Added by the host's owner, as 0925 | The host's owner | No |

*Carried* is a property of a build, not of a component: whether the app carries a copy is chosen per component and per
platform (as Mermaid is carried only by the iPhone app today, [0492](0492-smaller-downloads.md)), and changing it
changes no entry in the catalogue. Where a component's source is kept (this repository or another) is the
component's business; the catalogue names only its built archive.

### 2. The catalogue

One JSON file at a fixed address, with a signature beside it, listing every component Kuraa offers and every version
of each still offered:

```jsonc
{
  "catalogue": 1,                       // the form of this file
  "serial": 412,                        // only ever higher; a lower one is refused
  "issued": "2026-12-19T10:00:00Z",
  "expires": "2027-01-18T10:00:00Z",    // past it, nothing new is fetched by it (§4)
  "components": [{
    "id": "khaani",
    "label": "Kuraa Khaani",
    "description": "…",
    "author": { "name": "Kuraa", "url": "https://…" },
    "page": "https://…/components/khaani",   // its page in the index (§9), a universal link
    "versions": [{
      "version": "1.4.0",
      "package": "@kuraa-writer/khaani",
      "manifest": { "id": "khaani", "requires": { "kuraa.host": "6.3", "…": "…" }, "runtimes": ["node", "bare"], "…": "…" },
      "writes": ["khaani:steps"],            // its 0208 names (§7)
      "archive": { "url": "https://…/khaani-1.4.0.zip", "size": 412311, "sha256": "…" },
      "withdrawn": false
    }]
  }]
}
```

- **Signed by Kuraa's catalogue key**, an Ed25519 key of its own, kept as the updater's key is
  ([0051](0051-the-app-updates-itself.md)), not the updater's key itself: the catalogue can name another's code, and a
  key that can do that should not also be the one that replaces the app. Every build carries the public half, and the
  one that will follow it, so the key can be changed without a release that cannot read the next catalogue. The owner
  makes it once (`pnpm component-release --new-key`): its secret half kept beside the release's other keys
  (`~/.tauri/kuraa-catalogue.key`, not the app's own data in `~/.kuraa`), and given to the workflow *Component* as a
  secret of an environment of its own, `catalogue` (`CATALOGUE_SIGNING_KEY`), as the server's signing key is the
  `release` environment's; the catalogue is signed there,
  not on a computer. Until its public half is in `CATALOGUE_KEYS`, no catalogue is trusted. The host only checks:
  signing is the release's, as a host signs nothing itself (0743). *Reading built (`core/host/src/catalogue.ts`).*
- **Each version's whole manifest is in it**, as built, so a host knows whether it may run a version (its points, its
  runtimes) by reading it as it reads any component's (`manifestProblem`), before fetching anything.
- **The archive is not trusted by where it is.** It is a zip file, as 0925's are, whose size and hash are in the signed
  catalogue, so it may be served from anywhere (a release's assets, npm's registry, a mirror), as Mermaid's lockfile
  hash already makes its npm tarball safe. Its hash is checked before it is unpacked, and it is unpacked as 0925's are
  (`unpackZip`: its paths read as names only, its size bounded). Its bytes depend on its sources alone (its files in
  order, each at one time), so a component built twice from the same commit has one hash. *Built.*
- **Withdrawn** is how a version is taken back: no host fetches it, and a host running it falls back to the version
  before it that it may run, or the carried copy (§4). It is how Kuraa answers a report (4.7.1).
- **Made by the release scripts, never by hand**: a new version of a component, or a new release of the app, makes a
  new catalogue from the last one, its serial one higher.

### 3. A component's own release

- **A component's version is real.** It follows semver against what it does for people and what it writes; its
  `requires` says the points it needs, as now. Its version is set in its `package.json` with the change that needs it,
  on its branch, and merged as any change is: `main` always says the version of each component it holds. Every
  component is at `0.1.0` until its first release on its own.
- **Released by one command, `pnpm component-release <id>`**, on `main`, which takes the version `main` says: it
  refuses a version listed already and a commit on which CI has not passed (as `pnpm release` does), and pushes a tag
  `component/<id>@<version>`. The tag starts the workflow *Component* on GitHub, which builds the component alone (as the
  template builds an outside one, its shared modules left out, then checked as `kuraa-component check` checks one),
  attaches its zip to the tag's GitHub release, reads the catalogue published, makes the next (`nextCatalogue`), signs
  it with `CATALOGUE_SIGNING_KEY` and publishes it on GitHub Pages.
- **Tested against the apps it will run in.** Its tests run against `main` and against the oldest app release still
  in use that serves its `requires` (the catalogue's floor, §4); a version whose tests fail on either is not listed.
  0808's comparison already keeps the points' promise from the other side. *Built in
  [1034](1034-a-components-release-tested-by-its-own.md), in the last releases rather than the oldest.*
- **The app's release carries its own copies at the versions it was tested with**, and lists them in the catalogue as
  it does now in `own-components/made/`. The app's release is then also a release of every carried component whose
  version changed.

### 4. Which version runs

- **The newest version that this host may run**: listed and not withdrawn, its `requires` served by this host, its
  `runtimes` including this host's, not marked bad here; or the carried copy, where the carried copy is newer or
  nothing listed may run. The carried copy is the floor: a device offline, new, or whose catalogue has expired runs
  what it carries, as today.
- **Only Kuraa's catalogue may replace a carried component.** A component of Kuraa's own id (no dot) from anywhere else
  is refused, as now (0196).
- **An expired catalogue keeps what was fetched by it running**, and fetches nothing new until a fresh one is read: an
  old catalogue cannot be replayed to keep a device on a version that was since withdrawn.
- **A component that fails its trial goes back.** Each version's first start is a trial, as 0145's code is: a host
  half that throws as it is loaded, or a host that ends within its first minute with it newly in place, marks that
  version bad on this device, and the host starts again on the version before (or the carried copy), once. Settings
  says so on its page.
- **Turned on, fetched.** A component not carried is fetched as it is first turned on (for the person, the workspace
  or the device), with what it does and may do shown first (§9), and loaded at once, as **Add from a folder…** loads
  one (0196, step 8). Updates for components in use are fetched in the background, paced by the device's budget
  ([0389](0389-saving-battery-and-data.md)), and staged in `.updates/` as 0925's are.

### 5. Put in place by starting the host again behind the window

A new version, staged, takes its place when the host next starts. The host is started again for it, not the app:

- **When nothing is lost by it**: no key pressed for 30 seconds, nothing running (code, a render, a voice), no sync
  under way; or as the window goes to the background, or the app is idle. Never in the middle of a turn of typing.
- **The desktop shell's restart on request**, beside 0827's restart on a crash: the host asked to save and stop, then
  started again on the same port and access code. 0827's restart already brings the page back without loading it
  again. The shell's choice of the app's code stays once per app; a component's version is the host's choice, made as
  it starts, so starting the host again is enough.
- **The page loads again only where a page half changed**, and keeps its tabs and places, as it does after Settings
  changes the language. Where only host halves changed, the page reconnects and nothing is seen but, at most, the
  connection line for a moment.
- **Said once, quietly**: *Updated Khaani to 1.4* in the corner, with what changed one click away. Nothing is asked.
- **Batched**: the catalogue is read at most once a day (and as Settings › Components opens), so a device starts its
  host again for components at most once a day, whatever the number of updates.
- **The iPhone's shell restarts its worklet as it does now**, at the same moments; most naturally as the app comes back
  from the background.
- **A server** starts its host again at the hour its operator sets (by default 04:00 where the server is), or now from
  its page; its members' devices bear the seconds as any break in the connection, as 0477's self-update already does.
- **0925's own components** take the same path: *in use when Kuraa starts again* becomes *in use in a moment*.

Swapping a component inside a running host, without starting it again, is not done (*Later*).

### 6. Who may use which version

A component's manifest says which it is, with a new field `alike`:

- **`"alike": "device"`** (the default): each device runs the version it has. Two people in one workspace may see a
  word count or an outline drawn by different versions; nothing they share differs for it.
- **`"alike": "workspace"`**: what it writes into the workspace, or how it reads it, must be the same for everyone in it
  (a format, the type of lines, shapes, sets' columns, sync). Such a component says what it writes by its 0208 names,
  as it must already, and §7 keeps a workspace's devices together by them.

### 7. A workspace's devices kept together, by names

0208 decided names, not numbers: *"what one version adds is not what another needs"*. That holds here:

- Each catalogue version lists the names it knows (`writes`). A host that meets a name it does not know, in a
  workspace's `.kuraa/format.json`, looks in the catalogue for the component and the version that knows it, fetches it
  and starts its host again with it (§5), before it saves. Saving pauses meanwhile, as 0208 has it, edits kept.
- Where none is listed (an outside component of *Your own* kind, or one an iPhone may not run), it pauses as now, and
  says which component and version the workspace needs: *This workspace needs Acme Cards 2.1, which this device
  lacks.*
- So a workspace's devices are kept on versions that read what is written, not on one version: a device on a newer
  version that writes nothing new holds nobody back.

### 8. Listed components (another's, in Kuraa's catalogue)

- **An entry names its author**, and its versions are listed **by their archive's hash**, signed into Kuraa's catalogue
  after Kuraa has looked at that version. Kuraa answers for each version it lists, as 4.7 asks.
- **Its ids are its publisher's** (`acme.cards`), as for any outside component.
- **Off the iPhone, an author may be listed by their own key instead**: their versions signed by them, the catalogue
  naming the key, not each hash, so their releases need not wait for Kuraa. On the iPhone only hashes Kuraa signed
  count.

### 9. On the iPhone, under rule 4.7

- **The phone's host loads components from a folder**, as the desktop's does, and the iPhone app fetches from the
  catalogue what may run there: a component whose `runtimes` include `bare`, whose host half is JavaScript alone (no
  WebAssembly, which the phone's V8 cannot run; no native part), and whose page half runs in the page's WebKit, as
  every page half does. A component with a native part stays carried, or is not on the phone.
- **Nothing of *Your own* kind**: only what Kuraa's catalogue lists, by hashes Kuraa signed.
- **No native platform service reaches a fetched component** (4.7.2) until Apple says it may: on the phone, a fetched
  component that `requires` or `uses` a point whose provider is the platform's own (notifications, haptics, speech,
  spelling, the files dialog, …) is not fetched, and says so on its page. Carried components keep them.
- **Consent each time** (4.7.3): turning a component on shows what it does and what it may (its `may`, its hosts) before
  anything is fetched; a new version asking for more than the last asks again before it takes the last one's place.
- **The index** (4.7.4): the catalogue *is* the index. Each component has a page on Kuraa's site made from its entry, at
  a universal link the app opens at that component's page in Settings › Components. The same pages serve every
  platform.
- **Reports** (4.7.1): each component's page, in the app and on the site, has **Report a problem**; Kuraa answers by
  fixing, or withdrawing the version (§2).
- **Age** (4.7.5): a component brings no content of its own beyond its words and pictures; Kuraa lists none that need
  a higher rating than the app's.
- **Asked of Apple before it is relied on**: the first build that fetches a component goes to TestFlight's external
  review, with one of Kuraa's own fetched and the review notes saying how §9 meets 4.7. Two things are Apple's to say:
  whether a host half run by the app's own V8 (not WebKit's JavaScript) counts as 4.7's *JavaScript*, and whether 4.7.2
  forbids what the kits give every component. If Apple refuses host halves, page halves alone are fetched there, and a
  component whose host half the phone lacks uses its owner's server or desktop for it (*Not decided*).

### 10. Your own components, unchanged

0925's three ways in stay as they are, on desktops and servers, for anything at all, under the host's owner's word.
They are put in place as §5 says. They are not on the iPhone.

## Steps

1. **A component built alone.** `pnpm component-release <id> --dry` builds one into its zip, as a release would, and
   says its catalogue entry; its hash the same on two builds. The sealed test (`sealed.test.ts`) builds every
   component by the same function, so what it checks is what is released. *Built.*
2. **The catalogue made and read.** Its form and its key; the release scripts make it and publish it; the host reads
   it, checks it, and shows in each component's page the newest version offered. Nothing fetched yet. *Built: its form, its reading, the choice of a version, the release
   command and the workflow *Component* (publishing, renewing each week, withdrawing); the host fetching it at most
   once a day into the Components folder's `.catalogue/`, and a component's page saying *Version 0.2.0 is out* (or *is
   out, for a newer Kuraa*). Inert until the key's public half is in `CATALOGUE_KEYS`.*
3. **The host started again on request** (desktop, iPhone, server), at the moments §5 names, with 0925's updates
   the first to use it. *Built on the desktop, on request: the shell quits its host and starts it again behind the
   window (`restart_host`), the page loading again from it, and Your components' *Restart* uses it, the whole app
   restarted only where a shell cannot. Not yet: at a quiet moment by itself, the iPhone, servers. Untried in a built
   app.*
4. **Kuraa's carried components updated from the catalogue** on desktops and servers: fetched, staged, put in place by
   step 3, a trial on each, withdrawn versions left. The first ones released on their own: those whose pace is set by
   another's service (`import-notion`, `site-ghost`, `references-zotero`, `device-remarkable`), and `khaani`.
   *Built on the desktop and the command line's host (an app's hub, the one with a Components folder): after each
   reading of the catalogue, the version of each carried component it would run is fetched in the background, checked
   against the catalogue (size, hash, package, version, manifest) and kept whole in `.catalogue/components/<id>/<version>/`,
   those neither in use nor the newest taken away. As the hub starts, the newest fetched that the catalogue kept here
   lists, does not withdraw, and that may run here, runs in place of the carried copy where newer: what the carried copy
   brings is taken out of the options and the package loaded as any component is, against the rest. One that cannot be
   loaded is marked bad (`.catalogue/bad.json`); one newly run is on trial in a file of its process's
   (`.catalogue/trials/<pid>.json`), ended by a minute's running or the hub closed as it should be, and one left by a
   process no longer running marks its versions bad as the next hub starts. The page takes a served part of a component
   of Kuraa's own id (which the host lists only where it replaced one) in place of the one built in: its page parts,
   formats and block renderers. A component's page in Settings says the version in use from the catalogue, one
   downloaded for the next start, one that could not be, and one that did not work here. Kuraa's own ids are now claimed
   by their manifests, so one from the Components folder is refused. Not yet: the host started again for it at a quiet
   moment (§5: until then, at the next start or by Your components' Restart); the device's budget (0389) pacing the
   downloads; servers, which have no Components folder; a page part's feature that a newer version no longer gives
   still drawn from the page's own. Untried in a built app, as no catalogue is published yet.*
5. **A component not carried**: one of Kuraa's taken out of the app's build and fetched when turned on.
6. **Workspaces kept together by names** (§6, §7): `alike` in the manifest, `writes` in the catalogue, the fetch on an
   unknown name.
7. **The iPhone** (§9): the phone's host loading components, the index's pages and universal links, consent, Report a
   problem; then a build to TestFlight's external review before it reaches anyone.
8. **Listed components** (§8): an entry of another's, by hash, and later by their key off the iPhone.

None waits for the contracts to settle (the owner's word, above). Where a component's new version needs points a
Kuraa in use lacks, it is refused there, saying it needs a newer Kuraa, and comes with the next release of the app
instead, carried.

## Not decided

- Where the catalogue and the index's pages live: a domain of Kuraa's own (needed for universal links) or GitHub
  Pages under one. *Settled: GitHub Pages (the owner, 2026-12-19); a domain of Kuraa's own in front of it once the
  iPhone needs universal links (step 7).*
- Whether a workspace should, beyond names (§7), also be able to hold its devices on one version of a component (an
  owner's choice for a course, say), and how a device that cannot reach that version is told.
- How a version of another's is looked at before Kuraa lists it, by whom, and how long it may take.
- What the phone does for a component whose host half it may not run: its page half against the person's server's or
  desktop's host half, or nothing.
- Whether a server's operator may keep a catalogue of their own for their members' desktops (never for an iPhone).

## Later

The steps not built yet, and what steps 3 and 4 left, in the order to take them (owner, 2026-12-19: *"Post the rest as
open tasks to continue"*):

- The first real release: Khaani's version raised and merged, `main` pushed and passed, `pnpm component-release
  khaani`; then a desktop seen to fetch it, say so in Settings › Components, and run it after Restart. Until then steps
  1 to 4 are tried only by tests.
- The host started again by itself at a quiet moment (§5): no key pressed for 30 seconds, nothing running, no sync under
  way, or the window in the background; at most once a day; said once, quietly (*Updated Khaani to 1.4*).
- Downloads paced by the device's budget ([0389](0389-saving-battery-and-data.md)): none on a metered connection or low
  battery. *Done in [0988](0988-the-catalogue-waits-for-the-budget.md).*
- A feature a newer version no longer gives: its page part built into the page still drawn; taken out with the rest of
  the component's.
- Servers (§5): a Components folder of their own, the catalogue's versions fetched and chosen as the desktop's are, and
  the host started again at the hour the operator sets (04:00 by default), or now from the server's page.
- Step 5: a component not carried, fetched when it is first turned on, what it does and may do shown first.
- Step 6: workspaces kept together by names (`alike`, `writes`, the fetch on an unknown name).
- Step 8: listed components of others, by hash, then by their own key off the iPhone.
- Step 7: the iPhone under 4.7, then TestFlight's external review.
- A ruleset for the app's own `v*` tags, as `component/*` has (*Component releases*): none is there yet.
  *Done on 20 December 2026: the ruleset for `v*` is on GitHub (the wiki's Releasing).*
- A component replaced inside a running host, without starting it again: the host keeping what each component brought
  (its routes, services, points' providers, rounds, formats), and taking it out. Not worth it while starting the host
  again takes a second. *Known limit.*
- A server starting its host again without its members noticing: a new process taking the listening socket from the old
  before it stops.
- Downloads of a component's changed files only, not its whole archive.
