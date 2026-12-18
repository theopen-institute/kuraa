---
status: done
area: apps
---
# 0145 · Code-only updates

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0280](0280-a-smaller-code-update-and-a-steadier-shell.md), [0296](0296-an-update-catches-up.md), [0624](0624-the-device-apps-glue-said-once.md), [0827](0827-the-host-started-again.md), [0852](0852-a-releases-files-named-one-way.md) and [0893](0893-started-again-in-its-own-dock-tile.md).
<!-- /made -->

> Follows [0051](0051-the-app-updates-itself.md) (the app updates itself), which kept updating only the
> app's code "for later, if that is not small enough", [0127](0127-a-tauri-shell.md) (the Tauri app's
> updater) and [0143](0143-an-updates-release-notes.md).

*Changed by [0280](0280-a-smaller-code-update-and-a-steadier-shell.md): the native addons are the code's, in its
package and loaded from beside the bundle (no more `KURAA_NATIVE_DIR`), and the code is a tar compressed with Brotli
(`.tar.br`).*

**Status: built.** The owner, updating to 0.14.1, saw a 40 MB download, where the Electron app's
updates had been a few: electron-updater fetched only the blocks of its archive that had changed (a code
change in a 134 MB build was 5.5 MB, 0051), and Tauri's updater has no such thing: every update is the
whole signed app. Of the 40 MB (a Mac's, compressed) Node is 21, git 14, the shell 2.7, and the host and
web client, what most releases change, 1.8.

Two other ways were weighed with the owner: Node and git kept outside the app and fetched only when their
versions change (security was not the objection: pinned hashes in the signed app check them as well as a
signature; but they are what the app needs to start at all, and a start would depend on them being there),
and differential updates of the whole app (rebuilding the new app from the files already here; most
general, but its own installing for each platform's kind of package). This is the third: **the signed app
stays whole; a release whose changes are all in the host and web client can be taken as those alone.**

## The plan

**A release's code.** Each release publishes, for each platform, beside its full update, the host as
the app carries it (`kuraa-desktop.mjs` and `web/`: the host folder without its native addons):

- `Kuraa-<version>-code-<target>.tar.gz`, the files;
- `Kuraa-<version>-code-<target>.json`, what is in it: `version`, `shell` (below), and each file's
  path, size and sha256;
- the `.json`'s signature (`.json.sig`), made with the key that signs full updates
  (`TAURI_SIGNING_PRIVATE_KEY`), checked with the public half built into the app, as Tauri's updater
  checks a full update's.

`latest.json` names them, by platform, in a field of its own (`code`, which Tauri's updater ignores):
`{ "darwin-aarch64": { "shell": "…", "manifest": url, "signature": "…", "archive": url }, … }`.

**What the code runs on: the shell's fingerprint.** *Narrowed by [0223](0223-the-shell-is-what-it-is-made-from.md):
the fingerprint takes in what the shell is made from, and nothing of the code. The code's side of its edges and
the staging scripts, below, made every release until 0.19.1 a whole-app update.* Everything in the app but that code is the shell: the
Rust program, the pages and bridges it carries, Node, git, the native addons, and the edges the code
meets it at. Its fingerprint is a sha256, made when the app is built (`shell-fingerprint.mjs`), of
the shell's sources (`src-tauri/` but its build output, the app's own pages and bridges as built, the
build scripts), the Node binary, git as staged, the native addons, and the code's side of each edge
with the shell (`src/host.ts`, whose messages the shell answers, and the bridge's contract,
`packages/client/src/shell.ts` and `apps/web/src/shell.ts`). It is built into the shell
(`KURAA_SHELL`, at compile time) and written into each code package's `.json`. It is
by sources and what is fetched by pinned hashes, not by the programs built, which are not the same
from one build to the next (signing alone changes them). Whatever it leaves out could let new code
run on a shell it does not fit; so it takes in more than may matter (a build script's comment makes a
full update), never less.

For that, the version leaves what the shell carries: the updates window's bridge had it built in
(`__KURAA_VERSION__`), which would change the fingerprint at every release. The shell now gives it to
the window as it starts it.

**Taking an update.** Updating looks as now (a minute after starting, every four hours, Check for
Updates…, a newer device). The version it compares with is the code's running, not the shell's
(the updater's `version_comparator`). If the release has code for this platform whose `shell` is this
shell's fingerprint, it downloads that instead of the app: the `.json`, checked against its signature
and its version against the release's; then the archive, unpacked into
`<data>/code/<version>.partial`, each file checked against the `.json` (its size and sha256; nothing
more, nothing less, no path out of the folder), then renamed `<data>/code/<version>` (`<data>`: the
app's data folder, as the host has it: `KURAA_USER_DATA`, or `kuraa` in the system's place for
apps' data). Otherwise the full update, as now. Downloading, ready, Restart Now and Release Notes are
as for a full update; Restart Now saves everything and starts the app again, with nothing to
install, and on Linux nothing asks for an administrator's password, even when the app was installed
from a package.

**Starting.** The shell runs the newest code in `<data>/code/` that is newer than its own, made for
this shell (`shell` its fingerprint), not marked bad, and whose `.json` still has a good signature and
whose files still match it (checked at each start: about 2 MB to hash); else the code it carries. The
host runs from there; its native addons are still the shell's (`KURAA_NATIVE_DIR`), and the version it
says (`KURAA_APP_VERSION`: to the devices of its workspaces, in the updates window, in About) is the
code's.

**A way back.** If code downloaded does not start (the host stops, or cannot be asked, before it has
said hello), the shell marks it bad (`<data>/code/<version>/bad`), says so in the log, and starts again
with the code it carries. That release's code is not downloaded again: the release is offered as the
whole app, which was built and started once before it was released (else a copy would take the same
code again within a minute, and fail at every other start). A full update leaves code for the old
shell behind; the shell removes code that is not for it, and keeps only the newest code and the one
before.

**What stays a full update.** Anything in the shell: a change to the Rust program or its pages, a new
Node (its security releases come about monthly), a new git, new native addons. A copy whose shell is
older than the release's code's always takes the full update. Copies of the Electron app, which read the
`.yml` files, are not touched.

## Where it is

- `apps/tauri/scripts/shell-fingerprint.mjs`: the fingerprint (what git has under the shell's
  sources, new files too, and what is built and fetched); `build.mjs` builds it in (`KURAA_SHELL`,
  through `build.rs`).
- `apps/tauri/scripts/code-package.mjs`: a release's code, packed and signed (`build.mjs` runs it for
  a release with `TAURI_SIGNING_PRIVATE_KEY`); `updater-manifest.mjs merge` gathers each platform's
  part into `latest.json`'s `code`; the Release workflow adds the files to the draft, and the Tauri
  workflow's rehearsal makes them too.
- `src-tauri/src/code.rs`: choosing the code at start, checking it (`read_manifest`, `check_files`),
  putting code downloaded in place (`install`: file by file, nothing the manifest does not list, no
  more of each than it says), marking it bad. Choosing it never asks where the app's resources are:
  the Mac's menu (About, with the code's version) is built before Tauri can say, and asking crashed
  the app at every start (the first test run found it).
- `src-tauri/src/updates.rs`: the version compared (`version_comparator`), a release's code for this
  shell downloaded (`code_for`, `download_code`), else the whole app; `Ready::Code` asks no password
  and puts nothing in place.
- `stage.mjs`: the host's native addons from `KURAA_NATIVE_DIR` when the shell gives it.

## Tests

`code.rs` (a manifest only with a good signature; paths kept in the folder; code put in place,
chosen, and not for another shell; a changed or added file; an archive with more, other or less than
its manifest; code that did not start, and old code and unfinished downloads removed; with a key made
for the tests, `src-tauri/test-keys/`, whose private half was not kept), `updates.rs` (code taken only
for this shell and platform), `code-update.test.ts` (the fingerprint the same from one build to the
next, changing with each part of the shell and not with the code, the client or the version; a
release's code without the native addons), `updater-manifest.test.ts` (`code` gathered), and in the
real app, `tauri.spec.ts`, with a release served on this computer (`KURAA_TEST_UPDATES` and
`KURAA_TEST_UPDATER_PUBKEY`, in the tests' build alone): Check for Updates… takes the code alone, never
the whole app, and the next start runs it; a file changed since is not run, and goes; code that stops
at once is marked bad, the app starts again by itself with its own, and asked again takes the whole
app, not that code.

Run on a Mac when built; on Windows and Linux they run in the Tauri workflow, as the other desktop tests.

**What their first runs on Windows found.** The signed fixtures had their line endings made CRLF by
the Windows checkout, so their signatures failed (`src-tauri/test-keys/** -text` in `.gitattributes`);
an empty argument (`-p ''`) vanished through the shell the tests run pnpm in there (given as `""`).
And the app handled code that did not start twice: the host stopping and its hello failing both say
so, often together, and each marked the code bad and started the app again, so two copies started, one
then giving way to the other (0136). Handled once now (`not_started`), and the test checks the log says
so once. The test had attached to the copy that went: a connection to an app going is reset on
Windows, and that reset, unheard, failed the test as `read ECONNRESET` with nothing to say where. Every
control connection now goes through one patient `connectControl` (tauri-app.ts), which hears every
error and tries again on a refusal, a reset or no answer; and a desktop test that fails carries, in its
report, what every app it ran said and its log, so a failure on a runner of another platform can be
read from the report alone.
