# Developing Kuraa

Kuraa is free software under the GNU AGPL, version 3 or later, with a permission for app stores
([LICENSING.md](../../LICENSING.md), [0707](../decisions/0707-kuraa-under-the-agpl.md)); components are AGPL too, for now.
What a contribution is agreed to be is in [CONTRIBUTING.md](../../CONTRIBUTING.md).

Each copy given out (the desktop app, a server's archive, the iPhone app) carries `LICENSES.txt` in its page's folder,
served at `/LICENSES.txt`: Kuraa's licence and those of everything the copy is built with, made as it is built
([0965](../decisions/0965-each-copy-carries-its-licences.md)). After adding a dependency, `node
dev/scripts/third-party-licences.mjs [--for desktop|server|ios|notes-mac|notes-ios]` says what a copy would list, and any licence not known
to go with the AGPL (`--check` fails on one; `pnpm lint` fails on one from npm,
[1150](../decisions/1150-ten-more-open-questions-pictures-codes-and-licences.md)).

## Requirements

- Node 24 or later, and pnpm (`corepack enable pnpm`)
- git, for the tests (they check what the host wrote with git itself); for the host, optional: it uses it, where it is
  installed, for what the program does better (serving `/git`, tidying, remotes with your own sign-in:
  [0248](../decisions/0248-libgit2-the-core-git-beside-it-on-servers.md))
- pandoc, optional: the format oracle tests skip with a warning without it

```sh
pnpm install
```

`pnpm install` also fetches the pandoc (its WebAssembly build) and Typst's fonts that Markdown is
rendered with, once per computer, into your cache folder (`node dev/scripts/fetch-render-tools.mjs`
again if it was offline); Typst's own WebAssembly build is a dependency
([decisions 0107](../decisions/0107-rendering-without-podman.md),
[0113](../decisions/0113-typst-sealed-in-webassembly.md)).

It puts libgit2 in place too, the host's git: the build of es-git with Kuraa's additions that
`core/git-native/build/sources.json` pins, as a release carries it, checked against its checksum
(`node core/git-native/build/use-pin.mjs` again if it was offline;
[0346](../decisions/0346-libgit2-the-hosts-only-git.md)). Where `es-git.patch` has changed since the pin,
build it instead: `node core/git-native/build/build-es-git.mjs` (Rust and a C compiler, about a minute).
Where only `libgit2.patch` has (Kuraa's changes to libgit2 itself), the pin is taken all the same and said:
the module is the same to the host. CI and a release take only one built with it: a new release of it is made
by the "Dependency: libgit2" workflow, with a new `release.tag` in `sources.json`, then pinned
(`node core/git-native/build/release.mjs --pin`; [0832](../decisions/0832-no-step-taken-on-a-guess.md)).

## Develop

```sh
pnpm dev                          # a folder of workspaces: .dev-workspaces/ (git-ignored)
pnpm dev --workspaces ~/research  # another folder of workspaces
pnpm dev --dir ~/research/notes   # one folder, as `pnpm host --dir` serves it
```

To try a feature branch from the main checkout (each is made in a git worktree,
`.claude/worktrees/<name>`), while your own `pnpm dev` and the desktop app go on as they are:

```sh
pnpm try                          # the worktrees to choose from: ↑↓, Enter for pnpm dev, d for the desktop app
pnpm try words                    # its pnpm dev, on a free port (never 5173), with your pnpm dev's workspaces (--open: the browser too)
pnpm try words --own              # its pnpm dev with workspaces of its own (the worktree's .dev-workspaces: a Scratch)
pnpm try words desktop            # its desktop app, with data of its own
```

A name is the worktree's folder or branch, or the start of only one. Its packages are installed
first. Its `pnpm dev` serves your `pnpm dev`'s workspaces, the main checkout's `.dev-workspaces`
(its list and its settings), so a branch is tried on what you work with, and what you do there is
kept. If your `pnpm dev` is serving them at the same time, it says so and goes on (`pnpm try` alone shares a
workspace's folder with another Kuraa: anywhere else the second refuses it, 0618): both hosts save
to them, each taking the other's saves as changes made outside the app, so typing in one document
through both at once can double or drop a little of it (git keeps every version committed).
`--own` gives the branch the worktree's own `.dev-workspaces` instead. Its desktop app keeps its
preferences and workspaces in the worktree (`.try-desktop/`), never with yours.

Like the desktop app, `pnpm dev` serves a folder of workspaces you can add to from the app, with
Settings and **Open a folder…** in the page; its settings are kept in
`.dev-workspaces/settings.json` (beside `--workspaces`, if given, or where `--settings` says). The first time, it starts with a
Scratch workspace.

R chunks run in Podman, as everywhere. `--allow-write` and `--allow-network` let the workspace ask
for those in `.kuraa/run.json`.

On a Mac, `pnpm dev`'s host reads your credentials (a Zotero key, a reMarkable pairing) from the Keychain, where the
desktop app keeps them, and keeps there what you add ([0575](../decisions/0575-pnpm-dev-reads-the-keychain.md)). The
first time, macOS asks whether *node* may use what is stored in "Kuraa": **Always Allow** (it asks again after a Node
update). `KURAA_KEYCHAIN=off pnpm dev` keeps them in files alone, as on Windows and Linux.

`pnpm dev` reads your settings as the desktop app keeps them, and never changes them
([0582](../decisions/0582-pnpm-dev-reads-your-settings.md)): the workspace menu offers your workspaces on your other
computers (the desktop app among them), and Settings › You shows your name, colour and the rest, a change made there
staying in that browser. `KURAA_YOU=on pnpm dev` keeps them instead (with the desktop app closed: one process keeps
them at a time); `KURAA_YOU=off` leaves them alone.

`pnpm dev`'s host runs with no app, so your identity is as a host's with none: it reads the identity of whoever is signed in in
the desktop app's window (`~/.kuraa/people/<folder>/person.json`, by `~/.kuraa/people.json`,
[0705](../decisions/0705-every-person-in-a-folder-of-their-own.md)).
Where the app has moved this device's own keys (its signing key, its box key, your settings keys, your recovery key, each workspace's device key)
into the key store ([0576](../decisions/0576-this-devices-keys-in-the-key-store.md), [0577](../decisions/0577-the-recovery-key-in-the-key-store.md), [0696](../decisions/0696-a-copied-folder-is-not-that-device.md)),
on a Mac it reads them from the Keychain too, and keys it makes stay in files until the app moves them. With
`KURAA_KEYCHAIN=off`, and on Windows and Linux, it cannot read them: signing refuses, saying the key is in the key store.
Your identity's own key, where the app has moved it into the key store ([0454](../decisions/0454-one-place-holds-your-identity.md)),
is never read from here: an act needing it (approving a device, removing one) is done in the app, which holds it (its key
is never pasted or copied, [0702](../decisions/0702-one-holder-and-devices.md)). Node never reads that item from the Keychain, so is never let into it, and only the app reads it, once
you confirm it is you ([0578](../decisions/0578-you-confirm-it-is-you-before-your-identity-signs.md)). Set
`KURAA_PERSON` to a file of its own for an identity kept in that file, its keys beside it, as the tests do: for development only.

Open <http://127.0.0.1:5173>. There is nothing to configure: the dev server puts the host behind
its own address and gives the page the token. Client changes apply in place without a reload;
changes to the host, session, kernel or format packages restart the host, and open editors
reconnect without losing anything typed. Ctrl+C writes and commits pending edits before exiting.

To point the dev client at some other host instead, run `pnpm web:dev` and enter that host's
URL and token in the welcome, or later in **Settings…** (You).

The README's screenshots (`docs/images/`) are taken by `pnpm exec tsx dev/scripts/readme-screenshots.ts`, after
`pnpm --filter @kuraa-writer/web build`, of the sample workspace in `dev/readme-sample/`: the opening of Bronislaw
Malinowski's *Argonauts of the Western Pacific* (1922, in the public domain), in his words, its card summaries from his
own table of contents. Whatever text is shown with the app is a person's, never generated.

## Checks

```sh
pnpm check       # lint (including the package dependency rules, and made files: below), typecheck, unit and host tests
pnpm lint        # ESLint, then node dev/scripts/lint-made.mjs: sizes from the scale, the shared lists, the authors' JSON Schemas,
                 # the manifests' "may" as their scripts make them (0470); each says what writes it again; and the
                 # browser specs' test ids, classes and wording, as the app has them (0472: node dev/scripts/stale-specs.mjs);
                 # and the licences of the packages from npm (1150)
pnpm test:e2e    # browser and desktop tests; run `npx playwright install chromium webkit firefox` once first
pnpm test:e2e --project web       # the browser tests in Chromium only (or --project webkit, --project firefox)

pnpm test:unit                    # the unit tests without the host's network ones (about 20 s)
pnpm test:integration             # those: hosts, servers, real network connections; then the kits' builds, alone
pnpm exec vitest related <files> --run   # the unit tests the files' imports reach
pnpm e2e-for [files]              # the browser specs a change reaches (default: this branch's), and why
pnpm compat                       # the kits against the last release's: what would break an old component
pnpm compat --write               # contracts/compat/declarations/ written from the kits now (commit it with any kit change)
```

**The kits' compatibility** ([0434](../decisions/0434-feature-kit-split-by-part-old-majors-served.md) §7).
`contracts/compat/declarations/` holds each kit's bundled declarations and its points (`kits.json`: `POINTS`, `SERVED`), and those
of every other contract shared with components and published (the type of lines, the editor's and the components'
`/contract`, feature-ui; their points those their manifests provide: [0808](../decisions/0808-every-published-contract-held-to-the-last-release.md)), as
committed with them: a change to a kit's or a contract's declarations or points runs `pnpm compat --write` and commits the folder,
and a conflict in it is resolved by running it again. `pnpm compat` refuses where the folder is not the kits' own, then
compares it with the folder at the last release (the newest tag `v*` that has one; until then the first commit that
has one), by tsc: what the host gives must still fit an old consumer, what components give must still satisfy the new
contract, every point offered must still be served, no type or run-time export may go
([Making components](Making-components.md#what-a-release-refuses) says what it refuses). A kit not yet published only
has its breaks told (`--strict` refuses them too). CI's Check workflow runs it on every push, and `pnpm release` asks it
of the commit it releases against the last release (`--release <last> <commit>`, both as git has them).

**The frozen test components** (§7). `dev/tools/component-test/frozen/<kit>-<major>/` holds, for each kit with points, a
small component built against its current major, its build in `built/` committed and never made again; the test
`dev/tools/component-test/test/frozen.test.ts` runs each against today's host and page. At a point's new major, a new one
is built beside the old (`node dev/tools/component-test/frozen/build.mjs <folder>`, which refuses one built already), and
the old one is kept: it then runs through the translation, and the test says whether it still works.

While working and before a merge, the tests a change reaches (`vitest related`, `pnpm test:integration`
for the host, the server and the peers, and the specs `pnpm e2e-for` names); the whole suite, every
spec in every engine, is GitHub's, on each push to `main` (pushed by hand, and as a release starts), and to a
release's candidate ([0193](../decisions/0193-tests-for-the-change.md),
[0231](../decisions/0231-the-whole-suite-is-ci-s.md), [0470](../decisions/0470-ci-between-releases-and-one-way-to-release.md), [0478](../decisions/0478-ci-on-main-pushed-by-the-owner.md)).
`pnpm test` runs two projects, told apart by what a test file does: *integration*, the files that
start a host or a server or open network connections (most of the time), and *unit*, the rest.

**The network sim** ([0921](../decisions/0921-a-network-sim.md)). The peer tests run every device on one computer, where
a direct connection always works. The sim puts real hosts on networks of their own (home routers, phone hotspots that
change their port for each connection, a carrier's NAT above a home's, an office network with no UDP, a poor line) and
a server with a public address, all made of Linux's network namespaces, with a DHT of the sim's own; then it has one
device join another's workspace by a link, and says whether each scenario did what the design promises, how long it
took, and how the two met (on the local network, directly through the routers, through a relay, over TCP). It runs in a
container: on a Mac, in a Podman machine of its own (`netsim`), which each run makes, starts and removes when it ends,
as its disk grows to some 12 GB; `--keep-machine` leaves it for the next run.

```sh
node dev/netsim/netsim.mjs --list                      # the scenarios
node dev/netsim/netsim.mjs                             # every one (a few minutes), through ~/.claude/bin/test-gate here
node dev/netsim/netsim.mjs two-hotspots-server --times 5   # one, five times: how often, and how long
node dev/netsim/netsim.mjs two-homes --join-by cli     # joined by `kuraa join`, not as the app joins (its hub asked)
node dev/netsim/netsim.mjs same-lan --keep             # left running, to look at (podman --connection netsim-root exec -it kuraa-netsim bash); Ctrl+C ends it
```

The checkout goes in as it is, uncommitted changes too; a run makes the image and installs the Linux dependencies (a
few minutes), as the machine they are kept in goes with it, unless it was kept (`--keep-machine`). The report and each scenario's logs (each device's, the server's, the DHT's) are in
`test-results/netsim/`. Run it for a question about finding, connecting, relays or joining, or to reproduce a report
from the field as a scenario of its own (`dev/netsim/scenarios.ts`), as tests are run. On GitHub, the *CI: Network sim* workflow
runs every scenario on each release candidate, nightly on `main` where it has moved, and by hand (**Run workflow**, with
the scenarios and how many times); its report is the run's summary, its logs the run's artifact. No release waits for it.
A join that failed in the field, or got in only by a way it fell back on, says in its device's log what it tried, as a
block beginning `join report:`, each way with when it began and how it ended
([0996](../decisions/0996-a-joins-wait-and-its-report.md)); a report sent from that device carries the failed ones. Read
it for the scenario to run, or to add.

**The people sim** ([1119](../decisions/1119-people-simulated.md)). A dozen people using Kuraa through its page, about five on at
once, by turns, each in a browser on a host of their own, on the network sim's networks with two servers, for hours: they
write, comment, rename, travel, sleep and crash, join, leave, are taken out and come back. Each evening what must be true
is reckoned (no sentence lost or doubled, every device the same) and an episode played (a second device, a recovery, a
server down); every third day everyone is called in, every device compared, and each looked through for what its person was
never to read. It is no test and no gate: it is left running to
find what no one asked. On a Mac it has a Podman machine of its own (`people`, 7 GB), and keeps the Mac awake meanwhile:

```sh
pnpm --filter @kuraa-writer/web build                  # the page it serves
node dev/people/people.mjs up --hours 8                # begin; --day 20 (minutes in a day), --at-once 5, --meet 3, --seed 1, --only episodes|comings
node dev/people/people.mjs up --older v0.39.8          # all on a release at first, each updating on a day of their own
node dev/people/people.mjs status                      # how it stands, and what was found
node dev/people/people.mjs look Ana                    # her page: a picture, and what it shows
node dev/people/people.mjs take Ana                    # play her yourself (do Ana <act>), then give Ana
node dev/people/people.mjs episode leaves              # an episode, or a coming or going, now
node dev/people/people.mjs rollcall                    # everyone called in and compared now
node dev/people/people.mjs plant lose                  # a fault made on purpose: the watch must find it
node dev/people/people.mjs down                        # end it, and its machine
```

What it finds is in `test-results/people/`: `report.md`, then `findings.jsonl` with pictures in `evidence/`, everyone's
`diary.jsonl` and each program's `logs/`. A finding may be the script's own mistake: look at its picture first.

The browser tests run in Chromium (`web`), WebKit (`webkit`: Safari, and a webview on macOS and
Linux) and Firefox (`firefox`), the same tests in each ([0122](../decisions/0122-every-browser-engine.md)).
GitHub runs them on every push to `main` and to a candidate, and every pull request (the Browsers workflow: each engine's
specs in three jobs, each a third of the files on a runner of its own, `--shard`; the Check workflow's tests likewise in four).
There a test that fails is run once more: one that then passes is reported **flaky** (each failed
attempt an annotation on the run, its trace kept), not passed. `pnpm flaky` lists the tests that failed
or were flaky in the Browsers workflow's last 30 runs (`pnpm flaky 60`: the last 60), most often first
([0188](../decisions/0188-flaky-tests.md)). On this computer a test is never run twice.
Each worktree's run takes ports and a workspace folder of its own, from the worktree's path (`dev/tests/e2e/env.ts`;
the main checkout keeps 4400), so runs in two checkouts never meet. Two runs in one checkout need their own port,
temporary folder and output folder: `KURAA_E2E_PORT=4472 TMPDIR=/private/tmp/k2 pnpm test:e2e --output
/private/tmp/k2/results` (`KURAA_E2E_DEV_PORT` for dev.spec's).

The desktop tests run the app with its windows hidden, so they do not take over the screen;
`KURAA_SHOW_WINDOWS=1 pnpm test:e2e` shows them, to watch. Each says what it is doing as it goes
(`[tauri-test +1.8s] …`, on stderr), and one that fails carries in its report what every app it ran
said and each app's log (`<data>/logs/kuraa.log`), so a failure on GitHub's Windows or Linux runner can
be read from the report (the Tauri workflow keeps `test-results/` a week); `DEBUG=1` streams what the
apps say as they say it.

| Milestone | Test |
| --- | --- |
| M0 | `pnpm check` |
| M1, M6, M7 | `components/format-*/test`: identity, locality, oracle, fixed point, fuzz and totality on the 22-file corpus in [dev/tests/fixtures/corpus](../../dev/tests/fixtures/corpus/); exact round trips and matching for source files in [dev/tests/fixtures/text](../../dev/tests/fixtures/text/) |
| M2–M5, M9 | `core/host/test`: headless clients against a real host and git repo |
| M2 | `dev/tests/e2e/collab.spec.ts`: two browsers type into one paragraph, converge and show each other's cursors |
| — | `dev/tests/e2e/cues.spec.ts`: typed markdown cues format the text, and the file keeps that markdown |
| — | `dev/tests/e2e/citations.spec.ts`, `images.spec.ts`, `tables.spec.ts`, `find.spec.ts`: the citation picker and chips, pasted images, images dropped beside or below the text and files dropped where nothing takes them refused ([0447](../decisions/0447-images-dropped-beside-the-text.md)), tables, find and replace, the outline and going to conflicts |
| — | `dev/tests/e2e/text.spec.ts`: source files are highlighted; Enter, Tab and paste keep indentation and line endings |
| — | `components/format-pdf/test`, `core/host/test/components.test.ts`, `dev/tests/e2e/pdf.spec.ts`: a PDF listed with its type and never read as text, opened from the file list and drawn, its text selectable, the file untouched ([0198](../decisions/0198-pdfs-a-format-shown-as-it-is.md)) |
| — | `contracts/feature-ui/test/pdfText.test.ts`, `core/host/test/annotations.test.ts`, `dev/tests/e2e/pdf-annotations.spec.ts`: a PDF's passages highlighted, commented on and replied to, kept in your own file beside it named by page, quote and place, drawn again from it ([0202](../decisions/0202-highlights-and-comments-on-pdfs.md)) |
| — | `components/format-pandoc/test/quotation.test.ts`, `core/host/test/library-sources.test.ts`, `dev/tests/e2e/pdf-quote.spec.ts`: a passage of a PDF quoted in the document last written in, short in the text and long a block quote, cited by the key its name says or by the reference chosen once and kept ([0215](../decisions/0215-quoting-a-pdf.md)) |
| — | `components/format-image/test`, `core/host/test/writing.test.ts`, `dev/tests/e2e/image-files.spec.ts`: an image listed with its type and opened from the file list, shown whole, at its own size and zoomed; images dropped on a folder, or chosen by its Add images…, added there through the dialog, cleaned and named as they came; a document's image opened from its bar; one dragged onto a document's text with ⌥ shown there; `components/format-pandoc/test/image-layout.test.ts`: written relative to the document ([0209](../decisions/0209-images-a-format-shown-as-they-are.md)) |
| — | `components/format-epub/test`, `dev/tests/e2e/epub-files.spec.ts`: an EPUB listed with its type and opened from the file list, read by its pages and contents, its type larger, scrolled, back where it was left; nothing in it run nor fetched from the web; a locked book and a damaged one said ([0460](../decisions/0460-epubs-a-format-shown-as-it-is.md)); its words found by Search and by ⌘F ([1112](../decisions/1112-ten-more-open-questions-headings-books-and-merging.md)) |
| — | `components/format-webpage/test`, `dev/tests/e2e/web-pages.spec.ts`: a saved web page drawn as a page, its scripts and requests off ([1155](../decisions/1155-twenty-more-open-questions-web-pages-versions-and-first-words.md)) |
| — | `core/host/test/render.test.ts`, `render-podman.test.ts`, `dev/tests/e2e/render.spec.ts`: documents render to HTML, Word and PDF in Podman, from the live text, never into the workspace, previewed without running anything (Podman ones skipped without it) |
| — | `core/host/test/search.test.ts`, `dev/tests/e2e/search.spec.ts`: search finds text in every text file and in what is being typed, and opens the match; `dev/tests/e2e/versions.spec.ts`: past versions compared and restored |
| — | `core/client/test/polish.test.ts`, `components/format-pandoc/test/editor-help.test.ts`, `dev/tests/e2e/polish.spec.ts`: the shortcuts sheet lists what is bound, errors in plain words, the offline banner, the keyboard file tree, dialogs keeping focus |
| — | `core/host/test/runner.test.ts`, `dev/tests/e2e/run.spec.ts`: R chunks run on the host, outputs reach every client, interrupt and restart work, files stay untouched, and code cannot see this computer (skipped without Podman) |
| — | `core/host/test/outputs.test.ts`, `peers.test.ts` (run outputs between devices): outputs published on a signed ref of each device's own, taken by the others (passed on only if signed by the device they came from, the newest kept), shown with where they ran, and cleared everywhere from any device; sent as they happen to devices with the document open, before any publish, believed only from the device that ran them, kept until its commit holds them, and cleared there at once; `link.test.ts`: never sent to a device whose kuraa does not open their channel |
| — | `core/host/test/sessions.test.ts`: one session per room and one leader (0077): a device leaving and coming back (its room warm, or closed) on either key, a commit or an outside edit arriving at a device that does not lead, the leader leaving while others type, a network split and its healing, the last device leaving; and three devices at random (`KURAA_SESSION_SEED`), each ending in one session, every room and file the same, every edit once; `seed.test.ts`: two sessions started apart would show the text twice |
| M8 | `dev/tests/e2e/tauri.spec.ts`: the desktop app opens a folder, edits and commits while other programs edit the folder and `git pull` into it; survives a reload; joins a shared host; the launcher initialises a plain folder and joins a host |
| — | `dev/tests/e2e/dev.spec.ts`: `pnpm dev` serves a working client with nothing to configure, and Ctrl+C commits pending edits |
| — | `core/host/test/settings.test.ts`, `dev/tests/e2e/preferences.spec.ts`: one settings model in the hub (read leniently, saved strictly, flags winning), applied by reopening every workspace at the same address; the owner's features only on loopback; Settings and Open a folder… in the browser, through the folder picker |

## Layout

Kuraa's own packages are in folders by what each is ([0844](../decisions/0844-packages-by-what-they-are.md)):

- **`core/`**: what runs Kuraa, private to it: the kernel, the host, the page (`client`), the sessions, the server, the
  host packed for Bare, libgit2's build, the core's routes, the editor's points and the check of what a block renderer
  draws (`drawing-check`, which the host and the page run on every drawing); and the signer (`core/signer`), the Rust
  program that holds the secret keys apart from the host, which the host, the `kuraa` command and the desktop app start
  or link; and Kuraa's own components as the programs carry them (`core/own-components`), the one package of the
  core that imports them.
- **`contracts/`**: what a component is written against, published and kept compatible (`pnpm compat`): the kits, the
  type of lines (`text-type`) and the shared look (`feature-ui`). A component's own contract (its `/contract`) stays
  with it. Beside them, `contracts/compat/` holds every published contract's declarations as committed with it, what
  the check compares against the last release's.
- **`components/`**: every package with a manifest: the features, the formats, the providers, the English pack.

Beside them: the programs (`apps/`), the docs (`docs/`: the decision records, this wiki, and the scripts run by hand to
answer a question before a decision, kept as its evidence, `docs/spikes/`), and `dev/`, how Kuraa and its components are
made and checked ([0886](../decisions/0886-how-kuraa-is-made-under-dev.md)):

- **`dev/scripts/`**: the repository's own tooling: `pnpm dev`, the release, the checks of the made files, the builds.
- **`dev/tests/`**: what checks Kuraa beyond each package's own tests: the browser specs (`e2e/`), the helpers the
  format tests share, and the fixtures (`fixtures/`: the corpus, the signer's vectors, a platform's ids, and the example
  component from elsewhere, `feature-example`: [0884](../decisions/0884-the-fixtures-among-the-tests.md)).
- **`dev/tools/`**: what a component's author starts from, builds and tests with, never in Kuraa itself: the template
  for a new component (`component-template`), `component-test` (published, with its command `kuraa-component`) and its
  fakes (`component-fakes`, published inside it). `pnpm kits [--out <folder>]` builds and packs every package an
  author installs, as npm would serve them, into `dist/kits/` ([0926](../decisions/0926-the-kits-from-kuraas-source.md)).
- **`dev/patches/`**: pnpm's patches to dependencies (`pnpm patch-commit` writes there).

Package names do not change with their folders (`@kuraa-writer/host` is in `core/host`).

| Package | Role |
| --- | --- |
| `core/kernel` | What two devices must agree on: the document types' contract and registry, merging (lines, words, blocks), a workspace's own files, order, fields, links between documents and what is signed; what built-in elements share under parts of its own (`/imported`, `/linked`, `/icons`, `/readable`, `/acknowledgments`, `/images`: [0630](../decisions/0630-the-kernels-entry-what-two-devices-agree-on.md)). No DOM, no Node, no formats |
| `contracts/run-kit` | The contract for running code: the core's points, a broker's, that features contribute to (`kuraa.run.engines`: languages, `kuraa.run.environments`: where processes run, `kuraa.run.tools`: toolchains downloaded on request, `kuraa.run.renderers`), the policy ([0427](../decisions/0427-run-kits-kinds-become-brokers-points.md)) |
| `components/engine-r` | A device's feature giving an engine: R, running `r` chunks through `evaluate`, and rendering R Markdown and Markdown (rmarkdown, pandoc, Typst) |
| `components/env-podman` | A device's feature giving an environment: a locked-down Podman container |
| `components/tool-tinytex` | A device's feature giving a tool: TinyTeX, for PDFs made with LaTeX, pinned per architecture; reads LaTeX logs for missing packages |
| `components/render-pandoc` | A device's feature giving a renderer: Markdown to HTML, Word, PDF (Typst) and EPUB by pandoc and Typst run as WebAssembly in the host, no environment needed, fetched when first needed; and files imported by pandoc ([0107](../decisions/0107-rendering-without-podman.md)) |
| `components/sync-git` | A person's feature, the personal backup: its git site (a git address and a token per site) for the core's `kuraa.git-sites` point; the host copies to it (`backups.ts`, decision 0422) |
| `components/device-remarkable` | A person's feature, a provider of Devices (`devices.kinds`): reMarkable, through its cloud by rmapi-js, paired by each person with a one-time code (its own credential, kept on their computer or in their server device); documents added only in Kuraa's own folder on the tablet ([0181](../decisions/0181-devices.md), [0427](../decisions/0427-run-kits-kinds-become-brokers-points.md)) |
| `components/references` | A person's feature with no view, the broker of reference libraries: gathers the sources its providers contribute (`references.sources`) and offers the person's libraries, as they switched them in its panel (Settings › Connections, in the Library's card: listed with the Library and switched with it, [0667](../decisions/0667-library-sources-listed-with-the-library.md)), to the Library and Devices (`references.libraries`) ([0427](../decisions/0427-run-kits-kinds-become-brokers-points.md)) |
| `components/references-zotero` | A person's feature, a provider of References: Zotero, by each person's API key (its own credential, kept on their computer), a copy of each library kept up to date by its versions, searched as `@` is typed; what is cited is copied into the workspace's bibliography. Runs under Node only, passed by `@kuraa-writer/own-components/node`' `nodeFeatures`, as its manifest says ([0177](../decisions/0177-reference-libraries.md), [0427](../decisions/0427-run-kits-kinds-become-brokers-points.md), [0841](../decisions/0841-kuraas-own-components-made-from-their-manifests.md)) |
| `components/read-aloud` | Feature: Read aloud, the player and the sentence and word marked as they are said; and, from its person part, the broker of voices: gathers the sources its providers contribute (`read-aloud.voices`), keeps the person's yes for each workspace, and offers them to its workspace part (`read-aloud.speech`) ([0254](../decisions/0254-read-aloud-and-voices.md), [0427](../decisions/0427-run-kits-kinds-become-brokers-points.md)) |
| `components/voice-kokoro` | A person's feature, a provider of read aloud: Kokoro, natural voices that read aloud on this computer, run by ONNX Runtime in the host, pronounced by misaki-js (no espeak), each word timed by the model's own durations; its model the feature's own download, fetched on request. Runs under Node only (`nodeFeatures`) ([0254](../decisions/0254-read-aloud-and-voices.md), [0427](../decisions/0427-run-kits-kinds-become-brokers-points.md)) |
| `components/voice-cloud` | A person's feature, a provider of read aloud: Cloud voices, with the person's own key for each service (its own credentials), ElevenLabs and Speechify, one generic voice source over any service a provider module describes (its key, voices and one request); chunks, retries, audio and the timing of every shape services give turned into word marks done once. Runs under Node only (`nodeFeatures`) ([0254](../decisions/0254-read-aloud-and-voices.md), [0427](../decisions/0427-run-kits-kinds-become-brokers-points.md)) |
| `components/devices` | Feature: Devices, the broker of devices (the kinds its providers contribute, `devices.kinds`, opened once for the person: `devices.connections`), and a navigation view of your paired devices: what was sent from the workspace with its marks, notebooks to bring in, and the device's whole library, a document opened in a tab of its own ([0181](../decisions/0181-devices.md), [0427](../decisions/0427-run-kits-kinds-become-brokers-points.md)) |
| `components/import-notion` | Feature: a Notion export (HTML) imported, built on Import's extension points: pages as documents, databases as document sets, links between pages kept ([0194](../decisions/0194-importing-from-notion.md)) |
| `components/import-obsidian` | Feature: an Obsidian vault (or any folder of Markdown notes) imported as it is, built on Import's extension points: `[[links]]` and embeds made Kuraa's links and images, callouts, highlights and comments pandoc's ([0197](../decisions/0197-importing-from-obsidian.md)) |
| `components/library` | Feature: the Library, a navigation view browsing your reference libraries, as References offers them (collections, an item's details, Cite at the cursor, Open in Zotero), and cited entries that differ from Zotero updated when asked ([0177](../decisions/0177-reference-libraries.md), step 2) |
| `components/inspector` | Feature: the inspector, a column beside the document of sections other components give (`inspector.sections`), and its own: notes, history, the workspace's notes ([0210](../decisions/0210-the-inspector.md)) |
| `contracts/format-kit` | The format contract (`kuraa.format` 4.0, [0428](../decisions/0428-format-4-a-formats-meaning-the-editors-look.md)): the type and a format's page half (`.`), its editor module (`/prosemirror`), a shown type's service in the host (`/host`) |
| `components/format-pandoc` | Pandoc markdown: schema, position-preserving parser, block-preserving serializer; `/editor`: cues, keys, footnotes; its header's fields and words; `/contract` and `/editor-contract`: its extension points, published and shared |
| `components/format-rmarkdown` | R Markdown, built only on format-pandoc's contract; `/editor`: chunk fences |
| `components/format-text` | The Text file type for scripts, data and settings files, one node per line, highlighted by file name |
| `components/format-pdf` | PDF, a shown type: PDFs listed and opened, never edited; `/view`: drawn by pdf.js ([0198](../decisions/0198-pdfs-a-format-shown-as-it-is.md)) |
| `components/format-image` | Images, a shown type: images listed and opened, never edited, their details removed before they are kept (`clean`, [0108](../decisions/0108-images-in-git.md), 0630); `/view`: whole, at their own size and zoomed ([0209](../decisions/0209-images-a-format-shown-as-they-are.md)) |
| `components/format-epub` | EPUB, a shown type: books listed and opened, never edited; `/view`: read a page at a time or scrolled, by their contents, by foliate-js (taken from its author's repository, pinned to a commit), nothing in them run or fetched from the web ([0460](../decisions/0460-epubs-a-format-shown-as-it-is.md)); their text read on the host for Search, its places counted as the view counts them ([1112](../decisions/1112-ten-more-open-questions-headings-books-and-merging.md)) |
| `components/format-webpage` | A saved web page, a shown type: an `.html` file drawn in a sandboxed frame, nothing in it run or fetched ([1155](../decisions/1155-twenty-more-open-questions-web-pages-versions-and-first-words.md)) |
| `components/format-office` | Office documents, a shown type (the component format-office, its type `office`): Word, Excel and PowerPoint files and their OpenDocument kin listed and opened, edited by LibreOffice run in the host and saved back in their own format; `/view`: drawn from LibreOffice's tiles; `build/`: LibreOffice's own WebAssembly build ([0219](../decisions/0219-office-documents.md)) |
| `core/session` | Rooms over Yjs and Hocuspocus, engine-neutral: presence, acknowledgements, room messages, what features keep in rooms ([0627](../decisions/0627-the-session-engine-neutral.md)); with session-prosemirror the only packages that touch Yjs |
| `core/session-prosemirror` | ProseMirror's binding to the session's rooms, the core's one copy of y-prosemirror: documents written into rooms and read back, anchors, the editor's plugins (`/client`), rooms' states for the host (`/server`) |
| `core/host` | Relay, bridge between rooms and files, committer, git peer, merges (`merging.ts`), devices (`peers/`, which the rest takes through `peers/index.ts`), hub of many workspaces (`hub.ts`, its routes and their gates in `hub-routes.ts`), HTTP API, CLI, the core's points for running code read from the features on (`run-providers.ts`) |
| `core/server` | The server role (`kuraa server`, `pnpm server`): a host in workspaces as itself, with its own key and no person ([decision 0099](../decisions/0099-servers.md)); its web side, where people sign in from a browser to server devices of their own (`web.ts`, `serverDevices.ts`, `tls.ts`: [decision 0170](../decisions/0170-signing-in-to-a-server-from-a-browser.md)), each in a process of its own (`serverDeviceProcess.ts`: [0795](../decisions/0795-each-server-device-in-a-process-of-its-own.md)). What a server may do is the host's (`peers/`) |
| `core/client` | The client (Vue), the core's page and shell: panes and their tabs, the menus, history, settings ([decision 0016](../decisions/0016-vue-client.md)) |
| `components/text-editor` | Feature: the editor of text documents, a component of Kuraa's own (its feature `editor`): its document surface (`shell.document-surface`), past versions and the Source view, the bands over and under the title, and `editor.embed`, its points' tokens in `@kuraa-writer/editor/contract`; not sealed yet ([0423](../decisions/0423-the-editor-a-component-its-contract-apart.md)) |
| `apps/web` | Web shell for the client (Vite) |
| `apps/tauri` | The desktop app: a Tauri shell (Rust, `src-tauri`) on the system's webview, the hub in a Node it carries (`src/host.ts`) |
| `apps/kuraa` | The `kuraa` program ([0838](../decisions/0838-the-program-an-app-the-server-a-package.md)): the release's entry, which picks the role (`release.ts`, built by `dev/scripts/build-server.mjs`); the host's command line (`host-cli.ts`, `pnpm host`) and the server's (`cli.ts`, `pnpm server`); their help, and installing and updating a release (`selfupdate.ts`) |
| `dev/tests/fixtures/feature-example` | The example component (marks), kept apart from Kuraa's own as a component from elsewhere would be, and held to every rule theirs are: sealed, its manifest's "may" checked, its versions checked. The host's tests and the browser specs load it (`pnpm test:e2e` only; never shipped) ([0839](../decisions/0839-the-example-component-among-the-fixtures.md)). The tools that go through every package find it by `dev/scripts/package-folders.mjs` |
| `core/own-components` | Kuraa's own components as the programs carry them, made from their manifests and kept in no list ([0841](../decisions/0841-kuraas-own-components-made-from-their-manifests.md)): `pnpm install` writes `made/` (git ignores it; `node dev/scripts/own-components.mjs` makes it again, and lint says when a manifest changed since), whose modules import each component's host and page halves; `src/` sorts them by what each manifest says (a format, by `kuraa.format`; a provider, by the broker's point it requires; where it runs, by `runtimes`) into the groups each program passes. Entries: `.` the manifests alone; `/node` and `/bare` the host halves for each runtime (`standardFeatures`, `standardTypes`, `standardFormatServices`, the providers); `/formats` the formats alone; `/page` the page halves (`standardPages`, `standardFeatureClients`, `standardBlocks`). Their order is made from the manifests too (`src/order.ts`): each says which it comes right after (`after`), and a component others provide to says it is a `broker`; both are Kuraa's own words, read of no component from elsewhere |
| `dev/scripts/dev.ts` | `pnpm dev`: host under `tsx watch`, client under Vite, one origin |
