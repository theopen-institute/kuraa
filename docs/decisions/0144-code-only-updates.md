# 0144 · Code-only updates

> Follows [0051](0051-the-app-updates-itself.md) (the app updates itself), which kept updating only the
> app's code "for later, if that is not small enough", [0127](0127-a-tauri-shell.md) (the Tauri app's
> updater) and [0143](0143-an-updates-release-notes.md).

**Status: being built.** The owner, updating to 0.14.1, saw a 40 MB download, where the Electron app's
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

**What the code runs on: the shell's fingerprint.** Everything in the app but that code is the shell: the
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

**A way back.** If code downloaded does not start (the host stops, or does not answer, before it has
said hello), the shell marks it bad (`<data>/code/<version>/bad`), says so in the log, and starts the
code it carries; the next release is offered as usual. A full update leaves code for the old shell
behind; the shell removes code that is not for it, and keeps only the newest code and the one before.

**What stays a full update.** Anything in the shell: a change to the Rust program or its pages, a new
Node (its security releases come about monthly), a new git, new native addons. A copy whose shell is
older than the release's code's always takes the full update. Copies of the Electron app, which read the
`.yml` files, are not touched.

## Built in steps

1. The version out of the shell's bridge; the shell's fingerprint, made at build and built in.
2. The code packages, made and signed in the Release workflow, and `latest.json`'s `code`.
3. The shell: choosing the code at start, checking it, the native addons beside it, the way back.
4. Updating: the version compared, code downloaded and checked, Restart Now.
5. Tests: the fingerprint, the packages, the checks (a tampered file, a wrong signature, a path out of
   the folder, code for another shell), and the app updating its code from a release served on this
   computer.
