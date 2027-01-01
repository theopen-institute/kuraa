# Releasing

```sh
node dev/scripts/ci-main.mjs        # first: how CI stands on main (as last pushed), and since which merges it fails
pnpm release --candidate 0.2.0  # candidate/v0.2.0 at main's tip here, pushed: CI tests it
pnpm release 0.2.0              # released on green: at once if it passed, else by GitHub once it does; 0.3.0-beta.1 for a pre-release
pnpm release 0.2.0 --at <commit>  # a commit of origin's main that passed, other than main's tip; --dry-run says what it would do
```

**Main between releases** ([0470](../decisions/0470-ci-between-releases-and-one-way-to-release.md),
[0478](../decisions/0478-ci-on-main-pushed-by-the-owner.md)). Chats merge into `main` here and push nothing; nothing
pushes it after a merge. Push `main` when you want it tested: **Check**, **Tauri**, **Browsers** and **iOS** run on
each push to `main` (and on candidates, and pull requests). A run on `main` is not cancelled by the next push: it goes
on to its end, and the newest push waits. `node dev/scripts/ci-main.mjs` says how each stands there, and for one failing,
the merges between the commit it last passed on and the first it failed on: where to look, before a candidate fails on
it.

Every release goes out from its candidate branch, `candidate/v0.2.0`
([0228](../decisions/0228-against-a-main-that-moves.md),
[0272](../decisions/0272-every-release-from-its-candidate.md)). `pnpm release --candidate 0.2.0` makes
it at `main`'s tip here (`--at` names another commit of `main`), in a worktree of its own
(`.claude/worktrees/candidate-v0.2.0`), and pushes it, saying first how CI stands on `main`. It then pushes `main`
itself, as it is here, where a push after a merge was refused or held, so that GitHub has it: the Release workflow runs as `main` on GitHub has it
([0416](../decisions/0416-a-release-starts-by-pushing-main.md)). Only forward: if GitHub's `main` has commits this
one lacks, it stops (a release this `main` lacks: `pnpm release <its version>` brings it here, for `merge-to-main`),
but for the merge a published release made there, of commits this `main` has (0476), which the push replaces. Check, Tauri and Browsers run on the candidate, in runs of its own; `main`'s, at the same commit, show as
cancelled, leaving the testing to them ([1031](../decisions/1031-a-release-sooner.md)), and only the candidate's count. If something fails, commit the
fix there and push it ([0237](../decisions/0237-a-candidate-fixed-out-of-line.md)). A commit that failed already is not
pushed until its fix is; one that passed all three already (on `main`) needs no candidate: `pnpm release 0.2.0`
releases it.

`pnpm release 0.2.0` releases the candidate's tip **on green** ([0452](../decisions/0452-a-release-made-on-green.md),
0470): with the notes written, it checks now what it can (the notes, the libgit2 pin, the version, the kits; and that the libgit2 carried is not behind a security release of its line that a libgit2-sys carries, [0825](../decisions/0825-libgit2-1-9-7.md), which CI's Check warns of between releases too). Where CI
has passed on the tip it releases at once; where something failed it refuses. While CI still runs, it leaves the notes
on the candidate (a git note in `refs/notes/release`) and stops, and GitHub releases it once all three pass, so no
computer need be awake for it. With no candidate, it releases origin's `main` tip (main here, pushed as it starts) if
all three passed on it, else says to make a candidate of it; `--at` names another commit that passed, and `--untested`
takes one as it is (a flaky browser test, say), at once. `--when-green` is as with nothing said, but refuses where there
is no candidate.

The release is a commit on top of the commit tested that sets the app's version (`apps/tauri/package.json`) and the
kits' (below) and nothing else, tagged `v0.2.0`; the two are pushed alone, to `candidate/v0.2.0` and the tag, and it
says what origin's `main` has after the commit released, left for the next. Tauri and Browsers skip that commit
(`dev/scripts/version-only.mjs`): its parent passed them. The candidate branch here is moved to it (or made at it, in its
worktree), and `merge-to-main` there brings the version, and any fix, into `main`.

The **Release: on green** workflow runs each time Check, Tauri or Browsers finishes on a candidate; once all three have
passed on its tip, where a release was asked for, it runs `pnpm release 0.2.0 --on-green`, which makes the release
commit and tag with the notes left and pushes them, as `pnpm release` would here. A fix pushed to the candidate after
the asking is released with them; something that fails holds it until it passes (fixed, or re-run). Its run's log says
what it did. Once it is out, `pnpm release 0.2.0` here brings the candidate's branch to the release, and
`merge-to-main` there brings it into `main`. It pushes with the `RELEASE_PUSH_TOKEN` secret (below): before leaving the
notes, `pnpm release` refuses where GitHub has none, and says when it was set over eleven months ago.

Each copy a release gives out carries `LICENSES.txt`, Kuraa's licence and those of everything it is built with, written
as it is built ([0965](../decisions/0965-each-copy-carries-its-licences.md)). A dependency whose licence is not known to
go with the AGPL stops `pnpm lint` where it is from npm, so it does not reach a merge; one of a Rust crate is listed
all the same and said as a warning on the build's run (*A licence not known to go with the AGPL*): look at it before
the release goes out, and add the licence to the script's list or replace the package.

The kits' packages (`@kuraa-writer/feature-kit`, `format-kit`, `run-kit`) are versioned by their tables of points
([0403](../decisions/0403-one-manifest-versioned-points.md), step 7): a kit whose points changed since the last
release takes its next minor, and its next major where a point's major went up or a point went. `node
dev/scripts/kit-versions.mjs` says what each would be released at. A major is refused until the repository's peer
ranges of the kit take it: set them, and the kit's version, on the candidate. text-type, feature-ui and
component-test carry no point and are versioned by hand. Nothing is published to npm yet: until it is, each release
carries them, packed at its tag (`pnpm kits --release <tag>`: component-test with every platform's pinned libgit2), with
`kits.json` and `kits.txt` (each file's address in the release), added to the draft by the release's `kits` job, which
publish waits for ([0926](../decisions/0926-the-kits-from-kuraas-source.md),
[0928](../decisions/0928-the-kits-in-each-release.md)). An author installs them with
`npm install --save-dev $(curl -fsSL …/releases/download/<tag>/kits.txt)`.

The kits are held to the last release's ([0434](../decisions/0434-feature-kit-split-by-part-old-majors-served.md) §7):
before it makes the release commit, `pnpm release` compares the commit's `contracts/compat/declarations/` with the last
release's (`pnpm compat --release <last> <commit>`), and stops where a change would break a component built against the
last release without the point's major and its translation, saying what and why. A kit not yet published only has its
breaks told. CI's Check workflow runs the same comparison (`pnpm compat`) on every push.

Its notes are written first ([0261](../decisions/0261-release-notes-written-before-releasing.md)). The
first run drafts them into `release-notes/v0.2.0.md` in the main checkout and stops. The draft has a warning
when devices on the last version and this one no longer work together (or, where the protocol changed and
they still sync, says so, for you to say what an older device misses), the decision records added, and
every merge (`node dev/scripts/release-notes.mjs v0.1.0 v0.2.0` shows the draft for any range). Write them for
the people who will install it, delete the draft's first line, and run the same command again: the notes go
in the tag's message, and the Release workflow publishes them, on the release's page and in `latest.json`, so
installed copies show them with the update ([0262](../decisions/0262-release-notes-shown-in-the-app.md)).
For now devices sync only with those of their own protocol: the oldest a device syncs in is its own, kept so by the
owner rather than the one before ([1000](../decisions/1000-what-the-review-of-21-december-found.md), its *Not
decided*), so a release that raises the protocol cuts off every device not yet updated, and what raises it is gathered
into one release.
`--notes <file>` takes notes written already, with no draft. The push runs the **Check** workflow (lint, typecheck and the unit tests)
once, on the release commit; once it passes on a commit with a version tag, the **Release** workflow
(`.github/workflows/release.yml`) publishes it. If Check fails (a flaky test, say), re-running it starts
the release once it passes.

1. **tag**: the commit's version tag, and that it is the app's version.
2. **draft**: a draft GitHub release, with the notes from the tag's message and, below them, which file
   to download (a pre-release for a tag with a `-`: installed apps never update to one).
3. **ahead** and **build**: the desktop app for macOS (Apple silicon and Intel, both built on Apple silicon, signed and notarized), Windows and
   Linux (x64 and Arm), each started once, then added to the draft, named as
   [0852](../decisions/0852-a-releases-files-named-one-way.md) says. It is taken as the workflow *Release: builds
   ahead* built it while CI ran on the candidate, from the same files, waited for where it is still being built; what is
   not there is built then ([1107](../decisions/1107-the-app-built-while-ci-runs.md)). The run's summary says which; **manifests**: what the release
   tells installed copies (`latest.json`, with each update's signature); **server**: the server
   on its own ([above](Servers.md#a-server-that-updates-itself)), signed with the release key.
4. **publish**: once everything is in it, the release is published, and installed apps and servers
   update to it within hours. Then origin's `main` is brought to the release commit
   ([0476](../decisions/0476-a-release-ends-on-main.md)): a fast-forward, as the candidate starts at `main` as
   pushed, or a merge where `main` was pushed again since. A released commit is always on `main`. CI on `main` skips
   the fast-forward as it skipped the commit on the candidate, and tests a merge
   ([0725](../decisions/0725-a-release-on-main-not-tested-again.md)). If a build fails,
   the release stays a draft, and `main` is not moved: fix, and release the next version (or publish the draft by hand).
5. **ios**: once the release is published, the iPhone app is sent to TestFlight
   ([0308](../decisions/0308-testflight-from-the-release.md)), never before: TestFlight gives it to testers as soon as
   Apple has processed it, and servers update only to a published release
   ([0758](../decisions/0758-testflight-after-the-release.md)). A release that stays a draft sends nothing there.

**Kuraa Notes** goes out with it, at the same version, as a release of its own on GitHub, *Kuraa Notes 0.2.0*
(`notes-v0.2.0`), where one of these holds
([0636](../decisions/0636-kuraa-notes-released-with-kuraa.md),
[1038](../decisions/1038-kuraa-notes-released-for-its-own-changes.md)); else Kuraa is released alone:

- its own code changed since its last release: its apps, or its host's own files;
- the copies people have would be cut off: the protocol changed, or workspaces need something they do not know to save;
- its last release is nine weeks old (TestFlight's builds open for 90 days);
- the release's notes have a `## Kuraa Notes` section with something in it.

The last is for a change in the host it shares with Kuraa, which alone does not send it out. `pnpm release` says, as it
drafts the notes and again as it releases, whether Kuraa Notes goes out and why, or lists what changed of what the two
share. Where one of those mends what its people would feel (changes lost, syncing, keys, security), ask the owner whether
Kuraa Notes goes out too, and write the section if so. The workflow's **notes** job decides by the same
(`node dev/scripts/notes-changed.mjs`). Then **notes-draft** makes its draft, never the latest release (installed apps and servers read the
latest); **notes-mac** adds the Mac app to it, signed and notarized, and the appcast installed copies update from,
signed with the updater key ([0872](../decisions/0872-kuraa-notes-for-mac-updates-itself.md)); **notes-ios** sends
the iPhone app to TestFlight once Kuraa's release is published. Kuraa's **publish** publishes Kuraa Notes' release
first, where its Mac app is in it, then puts the newest Kuraa Notes appcast in Kuraa's release as `notes-appcast.xml`,
and publishes that: installed copies of Kuraa Notes for Mac look at `releases/latest/download/notes-appcast.xml`, as
Kuraa's look for `latest.json` ([0887](../decisions/0887-kuraa-notes-appcast-in-kuraas-release.md)). A release that
Kuraa Notes does not go out with carries the last one's appcast forward. So publish waits for **notes-mac** to end, but not
for it to pass: if a Kuraa Notes job fails, Kuraa is released all the same, and Kuraa Notes goes out with the next
release (where only the section sent it out, write it there again). Its notes are the `## Kuraa Notes` section
of the release's notes, which the draft has where its own code changed (the merges that changed it): write it, or delete
it, and Kuraa Notes' release says only which Kuraa it went out with. Kuraa's release leaves that section out.

Every push to `main`, and every pull request, runs the same checks (`.github/workflows/check.yml`), and
the Tauri workflow rehearses the release's build (unsigned, with an updater key made for the run).
The network sim (`.github/workflows/netsim.yml`, [0921](../decisions/0921-a-network-sim.md)) runs on each candidate,
and nightly on `main` where it has moved: devices joining across routers, hotspots and a server. No release waits for
it; a scenario not as promised is a question for the peer layer, its report in the run's summary.

**The policy read again** ([0929](../decisions/0929-the-policy-read-checked.md)). Before a candidate whose changes reach
how the policy is read (`core/host/src/peers/`: who.ts, judging.ts, policyOrder.ts, checkpoints.ts, kel.ts, records.ts),
`pnpm exec tsx dev/scripts/policy-replay.ts --against v0.2.0` (the last release) reads every workspace on this Mac with
both and says where they differ, exiting 1: the owner, who is in, in what role, which operations count, how many
checkpoints the chain holds and how many records wait to be placed. A difference
is one the release means, said in its notes, or a bug. A server's or a phone's workspace: copy its `config` and
`kuraa/shared/records.json` into a folder of their own, and name the folder.

**A component on its own** ([0944](../decisions/0944-components-released-on-their-own.md)). A component of Kuraa's
own can go out between the app's releases. Its version is set in its `package.json` with the change that needs it, and
merged as any change is; once `main` is pushed, `pnpm component-release <id>` pushes the tag `component/<id>@<version>`
(refused where that version is out already). The workflow *Component* tests it by what can fail for it, not by the whole
suite ([1034](../decisions/1034-a-components-release-tested-by-its-own.md)): lint, types and contracts, its own tests and
those every component goes through together, and the component built and run inside the last releases of the app people
have (`pnpm component-tests <id>` lists them; `pnpm component-tests <id> --in 0.37.1` tries it in one here). A flaky test
runs again with `gh run rerun <id> --failed`; one that needs a fix, merged and pushed, takes `pnpm component-release <id>`
again at the same version. Once all have passed it builds it there, puts its zip on GitHub Pages
(`https://theopen-institute.github.io/kuraa/components/`) and the next catalogue beside it, signed. Each week it signs
the catalogue again, so that it does not lapse; a version is withdrawn with
`gh workflow run component.yml -f withdraw="<id> <version>"`. The app's next release carries the new version anyway.
A desktop app reads the catalogue once a day (unless **Look for updates automatically** is off there, 0964), downloads the newer version in the background (not while it saves data or battery, 0988), and runs it from its next
start (Your components' *Restart* starts it at once); a version that cannot be loaded there, or whose host stops within
its first minute, goes back to the one before on that computer, and its page in Settings › Components says so.
`pnpm component-release <id> --dry` builds its zip here, and says its entry, without releasing it.

**Setting up the repository, once:**

- **For components on their own:** `pnpm component-release --new-key` makes the catalogue key (its secret half in
  `~/.tauri/kuraa-catalogue.key`: keep a copy where the updater's key is kept) and says its public half, for
  `CATALOGUE_KEYS` in `core/host/src/catalogue.ts`; **Settings › Environments › New environment** `catalogue`, its
  deployments limited to the branch `main` and the tags `component/*`, with the secret `CATALOGUE_SIGNING_KEY` (`gh
  secret set CATALOGUE_SIGNING_KEY --env catalogue < ~/.tauri/kuraa-catalogue.key`); **Settings › Pages**: deploy from
  the branch `gh-pages`; and the tag ruleset *Component releases*: `component/*` tags made, moved or deleted by the
  repository's admins alone. All done 2026-12-19. A host fetches the catalogue from `KURAA_CATALOGUE_URL` where it is
  set (`off`: not at all, as in the tests).

- **Settings › Environments › New environment** `release`, its deployments limited to the branch `main` and the tags
  `v*` (the release's jobs run on `main`, the default branch; done 2026-12-20; add yourself as a required reviewer to
  approve each release before it is built, if you like). Its secrets and variables:

  | Secret | What |
  |---|---|
  | `MAC_CERTIFICATE_P12` | Your *Developer ID Application* certificate and key, exported from Keychain Access as a `.p12`, base64: `base64 -i cert.p12 \| pbcopy` |
  | `MAC_CERTIFICATE_PASSWORD` | The password it was exported with |
  | `APPLE_API_KEY_P8` | An App Store Connect API key (Users and Access › Integrations › Team Keys, *Developer* access): the `.p8` file's text |
  | `APPLE_API_KEY_ID`, `APPLE_API_ISSUER` | That key's id, and the issuer id shown above the list |
  | `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | The key installed copies take updates signed with, and its password, from `pnpm --filter @kuraa-writer/tauri tauri signer generate -w kuraa-updater.key` (keep a copy: copies built with its public half take only updates signed with it) |
  | `IOS_DISTRIBUTION_P12`, `IOS_DISTRIBUTION_PASSWORD`, `IOS_APP_STORE_PROFILE` | The iPhone app's signing, for TestFlight ([0308](../decisions/0308-testflight-from-the-release.md)): the Apple Distribution certificate as a `.p12`, base64, its password, and the App Store profile for `org.kuraa.ios`, base64 |
  | `NOTES_APP_STORE_PROFILE` | Kuraa Notes' App Store profile for `org.kuraa.notes`, made by hand on developer.apple.com with the same certificate, base64 ([0636](../decisions/0636-kuraa-notes-released-with-kuraa.md)); without it, Kuraa Notes for iPhone is not sent |
  | `NOTES_UPDATER_PRIVATE_KEY` | The key installed copies of Kuraa Notes for Mac take updates signed with ([0872](../decisions/0872-kuraa-notes-for-mac-updates-itself.md)): from Sparkle's `generate_keys`, exported with `-x` (keep a copy); without it, and `NOTES_UPDATER_PUBKEY`, Kuraa Notes is built without its updater |
  | `SERVER_SIGNING_KEY` | The release key that signs the server's archive, from `node dev/scripts/server-signing-key.mjs` (keep a copy: servers built with it take only updates signed with it) |

  | Variable | What |
  |---|---|
  | `TAURI_UPDATER_PUBKEY` | The updater key's public half (`kuraa-updater.key.pub`) |
  | `NOTES_UPDATER_PUBKEY` | Kuraa Notes' updater key's public half, as `generate_keys` prints it |
  | `RELEASE_UNSIGNED` | A platform released unsigned all the same: `win` (or `mac`, or `mac,win`) |

  A release is signed, or not built: a build whose signing secrets are missing fails, and the
  release stays a draft, unless `RELEASE_UNSIGNED` names its platform. Windows is released unsigned
  for now (`win`): SmartScreen warns before the app's first run.
- **Settings › Rules › Rulesets**: the tag ruleset *Releases*, for `v*`: tags made, moved or deleted by the
  repository's admins alone, so no one else can start a release; and the branch ruleset *main*, on the default branch:
  never deleted, never force-pushed, moved only by the repository's admins (a release moves it with
  `RELEASE_PUSH_TOKEN`, yours). Both made 2026-12-20 (security audit of that day, BR-2).
- **Settings › Actions › General**: the workflows' own token read-only by default (each workflow asks for the write
  it needs, job by job), and workflows not allowed to approve pull requests. Done 2026-12-20.
- **Settings › Code security**: secret scanning on, and private vulnerability reporting on (how to report one is in
  `SECURITY.md`); push protection off. Done 2026-12-20.
- **For releases on green: Settings › Secrets and variables › Actions › New repository secret** `RELEASE_PUSH_TOKEN`:
  a fine-grained personal access token of yours (GitHub › Settings › Developer settings › Fine-grained tokens), for this
  repository only, with *Contents: Read and write*. A push made with the workflow's own token would start no workflow
  (so no Check, and no release), and only you may make a `v*` tag; the token's pushes are yours. Without it, a release
  asked for on green fails its run saying so, and `pnpm release` here still releases. What runs with it is `main`'s
  (the workflow checks out `main` for `dev/scripts/release.mjs`; the candidate is only read), and a candidate is released
  on green only where it starts from a commit of `main`.

On macOS, a release must be signed with the same Developer ID as the app installed, or it is not
put in place.
