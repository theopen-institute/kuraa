# The desktop app

The desktop app is `apps/tauri` ([decisions 0127](../decisions/0127-a-tauri-shell.md),
[0140](../decisions/0140-the-tauri-app-is-the-desktop-app.md)): the web client in the system's
webview (WKWebView on macOS, WebView2 on Windows, WebKitGTK on Linux), its hub in a Node the app
carries, with the git it carries. Building it needs Rust (`rustup`), and on Linux WebKitGTK's
development files (the Tauri workflow's list):

```sh
pnpm --filter @kuraa-writer/tauri build        # this platform's app and packages, in apps/tauri/src-tauri/target/release/bundle
pnpm --filter @kuraa-writer/tauri build:test   # the app the desktop tests drive
pnpm test:e2e --project tauri           # those tests (KURAA_TAURI_BUILT=1: the app built already)
node apps/tauri/scripts/test-linux.mjs  # the same on Linux, in a Podman container, from any computer
pnpm edge                               # on a Mac: local main's app, built and opened as your own
pnpm edge --attach                      # the same, run in this terminal, with all its output and its pages' consoles
pnpm edge:ios                           # on a Mac: local main's iPhone app, built and installed on your iPhone
```

**`pnpm edge`** runs the app as local `main` has it, as you, in place of the downloaded one (`dev/scripts/edge.mjs`). It
builds `main` in a worktree of its own (`~/Library/Caches/kuraa-edge`, or `KURAA_EDGE_DIR`; the checkout it is run
from is left alone), quits the Kuraa that is running, which saves and commits first, and opens the build. The build
has the downloaded app's bundle id and data (below), never updates itself and is not notarized; its shell is compiled
without the release's whole-program optimizing, and it makes none of the release's downloads (DMG, zip), which keeps
each build shorter. Signed with the
keychain's Developer ID Application certificate (or `KURAA_SIGN_IDENTITY`), as the downloaded app is, it reads that
app's Keychain items without asking; signed ad hoc, the Keychain asks after each build. It says the last release's
version. Quitting it and opening the downloaded app goes back to the release, though data written by newer code may
not read the same there: where the release is older than what the build wrote in `~/.kuraa` (its `format.json` names
something the release does not know, or a key file is of a later form), it opens nothing, says *Update Kuraa to open
your workspaces*, and looks for its update at once
([0644](../decisions/0644-older-kuraa-says-the-data-is-newer.md)). Nothing is damaged: once updated, everything opens.
Never move a key file aside for it, which would make the computer a new device to every workspace. Releases before
0644 cannot say so, and call such a key file damaged: leave it, and let them find their update as usual. `--no-open`
builds it only.

**How long a start took** is in the host's log ([0981](../decisions/0981-a-start-timed-and-the-iphones-host-started-first.md)):
lines beginning `start:` say how long after the app began the host's code had been read, its hub was serving and its
first workspace had opened, and one line says the page's own steps (its code run, drawn, the files shown, the
document's text shown, the editor ready), each from the page beginning to load. On the iPhone they are in the host's
log too (`host.log`, in a report), with when the app asked for its host and when its page was served
([1094](../decisions/1094-the-last-screen-shown-as-the-app-starts.md)), and the app's own log (`log stream --predicate 'subsystem == "org.kuraa.ios"'`) says
when its web view was made and its host started and served.

**`pnpm edge --attach`** runs the build in the terminal instead of opening it: everything the app says is shown there
(the host's log, which it also keeps in `~/Library/Logs/kuraa/kuraa.log`, and the app's own messages), and so is each
page's console (`console.log`, warnings, errors and uncaught errors, each line starting `[page main]`), which otherwise
only the Web Inspector shows (⌥⌘J). Ctrl-C quits the app as Quit does, saving and committing first; a second Ctrl-C
leaves it running without its output. **r** rebuilds: it quits the app the same way, builds local `main` again (as it
is by then, so what was merged meanwhile is in it; a build after the first is quicker) and runs the new build in the
same terminal. A build that fails leaves the app closed and waits: r tries again, Ctrl-C leaves. The pages' consoles reach the terminal because the app is started with
`KURAA_PAGE_CONSOLE=1`, which works for any build run from a terminal (`KURAA_PAGE_CONSOLE=1 Kuraa.app/Contents/MacOS/Kuraa`).

**`pnpm edge:ios`** does the same for the iPhone (`dev/scripts/edge-ios.mjs`): it builds local `main` in a worktree of its
own (`~/Library/Caches/kuraa-edge-ios`, or `KURAA_EDGE_IOS_DIR`), with libgit2 for iOS the first time and after it
changes, then `apps/ios/build.mjs --device`. That signs it for development with your Apple team (the one on the keychain's
Apple Development certificate, or `KURAA_APPLE_TEAM`), installs it on the iPhone paired with this Mac
(`KURAA_IOS_DEVICE` names one, if several) and starts it. It has TestFlight's bundle id and team, so it replaces the
app installed there, keeping its data and Keychain items; installing Kuraa from TestFlight again goes back to the
release. It needs Xcode and Rust's iOS targets (`rustup target add aarch64-apple-ios aarch64-apple-ios-sim`).
`--no-install` builds it only.

It takes flags (on a Mac, `Kuraa.app/Contents/MacOS/Kuraa`; elsewhere the program):

```sh
Kuraa                                   # your workspaces (new ones in ~/Kuraa Workspaces)
Kuraa --workspaces ~/research           # new workspaces in another folder
Kuraa --open ~/research/notes
Kuraa --open ~/research/notes --engine none            # nothing runs code
Kuraa --join http://192.168.1.20:4321 --token <token>   # or --token-file <file>, which no other user can read
```

The app runs a hub inside it, on the loopback address, with a port and token kept from one start to
the next (any free port where its own is taken: [0244](../decisions/0244-kept-in-the-menu-bar.md)): your workspaces,
added from the app (see above), each committing under its folder's git identity. **Open a
folder…** (or `--open`) adds a folder and opens it. If the folder is not a git repository, the app asks
before initialising one. The folder stays usable by other programs while it is open; their
changes appear in the editor. Quitting writes and commits any pending edits.

Joining a shared host or hub runs none of the app's own; the launcher leads back to your workspaces. A `--token` given
on the command line can be read by other users of the computer in its list of processes while the app runs.

**Keep Kuraa in the Menu Bar** (in the Kuraa menu on a Mac; *Keep Kuraa in the System Tray* in File
elsewhere) keeps the app running with its window closed, in the menu bar, the notification area or the
system tray ([0244](../decisions/0244-kept-in-the-menu-bar.md)): closing the window hides it while
your workspaces keep syncing, and Quit quits. The icon's menu opens the window again, opens your
workspaces in your browser (**Open in Browser**: the address, with a code good once and for a minute after its `#`, which the
page trades for the hub's access code as it opens, so that what starts the browser, which other accounts on the computer can
see, holds nothing that lasts ([0976](../decisions/0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md));
the browser then keeps the access code, so a bookmark works after a restart too), and can open Kuraa at login, in the menu bar alone
(`Kuraa --background`). On Linux it needs libayatana-appindicator (the `.deb` and `.rpm` recommend it);
where the desktop shows no tray, opening Kuraa again shows its window.

**A document in a window of its own** (**Open in a new window**) is opened again, where it was, as Kuraa next starts,
unless you closed it ([1137](../decisions/1137-ten-more-open-questions-windows-items-and-scrivener-folders.md)).

**Several people signed in at once** on one computer, each in a window of their own
([0479](../decisions/0479-several-people-signed-in-at-once.md)): the **Accounts** menu's **New Window As** signs in someone kept on this computer, or someone new, whose
window then asks who they are, beside whoever is signed in; nobody is signed out. Each person's workspaces sync
while the app runs, their window closed or not; closing the window of someone new who has not said who they are yet
signs them out, as there is nothing of theirs to keep ([0675](../decisions/0675-someone-new-closed-is-gone.md)). The **Accounts** menu in the menu bar and the
menu bar icon's menu list everyone signed in, each bringing their window forward (Settings › You does not: it is about you, [0690](../decisions/0690-people-on-a-device-not-in-settings.md)); each window has its person's
name in its title and, at the page's top right in the place of ⋯, their monogram in their colour, opening the
document's menu ([0565](../decisions/0565-the-workspace-at-the-top.md), [0568](../decisions/0568-one-line-one-menu-one-button.md)). The **Accounts** menu's **Sign Out** signs out the person of the
window in front alone, at once, their workspaces and keys kept (Settings › You's **Sign out…** asks whether to remove
them; [0554](../decisions/0554-the-accounts-menu.md)), their window saying *Signing out…* while their workspaces are saved and synced; someone new who has not said who they are yet is signed out at once, leaving nothing of theirs for the next someone new, who starts afresh ([0637](../decisions/0637-someone-new-starts-afresh.md)), and asking for someone new again
while they are signed in brings back their window rather than making another. Where memory runs short, the workspaces
of those whose window is not in front stop syncing for a while, and start again as their window comes forward.
Anyone using the computer's login can open everyone's windows and folders: the login is the boundary
between people, and people who must not read each other's work use logins of their own
([0715](../decisions/0715-the-computers-login-is-the-boundary-between-people.md)). Each person's identity, keys, settings, list of workspaces and their workspaces' histories are kept in a
folder of their own (`~/.kuraa/people/<folder>/`, and the same in the app's data), the first person's too, so that
signing out with their workspaces removed, or forgetting someone, takes everything of theirs with them
([0705](../decisions/0705-every-person-in-a-folder-of-their-own.md)). Notifications, search results and links open in their person's window. On a phone, which has no Accounts
menu, nothing offers to switch between people signed in at once or to sign in someone beside you (0690): signing out
in Settings › You, and choosing someone at the welcome, is the way to another person.

**Settings…** is the client's dialog, as in a browser ([above](Using-Kuraa.md#settings)). What stays the
desktop app's own: its native menus, the system's spell checker (with suggestions in the right-click
menu on a Mac), the git it ships, the launcher and joining another host, native save dialogs (a browser
downloads instead), and leaving out the host address and access code, which it manages itself. Its data
is in the system's folder for apps' data (`~/Library/Application Support/kuraa` on a Mac,
`%APPDATA%\kuraa` on Windows, `~/.config/kuraa` on Linux), where the Electron app it replaced kept it.

## Links to Kuraa

The desktop app and the iPhone's open `kuraa:` links from other apps: Shortcuts, a launcher, a script, a web page, a
note in another app ([0391](../decisions/0391-the-platform-for-the-host.md),
[0502](../decisions/0502-links-to-settings-and-documents-by-id.md)). A browser has none. On Windows and Linux the
installer registers them, so a portable AppImage does not open them.

| Link | What it does |
|---|---|
| `kuraa://open?workspace=…&path=…` | Opens a workspace (by its name, or this device's id for it; none named, the one open), and a document in it by its path |
| `kuraa://open?workspace=…&doc=…` | Opens a document by the id in its header, where it has one, wherever it was moved or renamed; `doc=k7f3q2%23the-harbour` at a heading |
| `kuraa://new?workspace=…&folder=…&title=…&text=…` | Makes a new document, and opens it: named from its title as **New file** names one, in the folder named (inside the workspace) |
| `kuraa://add?workspace=…&path=…&text=…` | Adds a paragraph at a document's end |
| `kuraa://command?workspace=…&path=…&id=…` | Runs a command, by `feature:id`, its id or its label |
| `kuraa://settings?section=…` | Opens Settings at `you`, `document`, `workspace`, `host`, `editor`, `notifications`, `connections`, `running-code` or `components` (with `&kind=formats`, `blocks` or `features`, and `&id=` a component) |
| `kuraa://settings?section=you&open=add-device` | Opens **Add a device…**, where you type the words another device shows |
| `kuraa://settings?section=you&open=add-browser&server=…` | Opens **Add a device… › A browser, on a server**, the server's address filled in; a server's sign-in page links here |
| `kuraa://settings?section=you&open=sign-in` | Opens **Sign in here from another device**, where this device shows its words (on a device with no identity yet) |
| `kuraa://settings?section=you&open=save-recovery` | Opens your recovery key's **Save it…**, where it is on this device only |

Values are percent-encoded. Opening a document or Settings is never asked about. Making and adding ask first, naming
what and where, until you tick **Don't ask again on this device** (undone in Settings › Host, which lists it only once ticked); running a
command always asks, as any web page may open such a link ([0702](../decisions/0702-one-holder-and-devices.md)). A
link never carries pairing words or a server's code, nor fills them in: it opens the place where you show or type them
yourself, so a web page cannot sign a device of its own in as you.

**Copy Kuraa link** (the command palette, under the open document) puts a link to the open document on the clipboard:
its workspace by name, which is the same on each of your devices, and the document by its id where it has one, else by
its path.

## Package the desktop app

`pnpm --filter @kuraa-writer/tauri build` makes this platform's downloads, each needing nothing else, not
even git: on a Mac `Kuraa-mac-<arch>.dmg` (and `update-<version>-mac-<arch>.app.tar.gz`, which
installed copies update from); on Windows an NSIS installer; on Linux an AppImage, a `.deb` and an `.rpm`.

The Mac's disk image opens with Kuraa beside a link to the Applications folder, and an arrow from one to the other
([1078](../decisions/1078-app-testing-round-16.md)). Its layout is `apps/tauri/dmg/settings.py` and its picture
`background.svg` there (after changing it, `node apps/tauri/scripts/dmg-background.mjs` makes `background.tiff` again).
It is made by [dmgbuild](https://dmgbuild.readthedocs.io), which the build installs for itself and which needs
`python3` on the Mac.

A release names its files one way ([0852](../decisions/0852-a-releases-files-named-one-way.md),
`apps/tauri/scripts/release-names.mjs`): `Kuraa-<os>-<arch>` for what people download (`mac`,
`windows` or `linux`, then `arm64` or `x64`: `Kuraa-windows-x64-setup.exe`; no version, so the README's links to
the latest release's files stay good: [0855](../decisions/0855-download-links-to-the-latest-release.md)), `update-<version>-…`
for what installed copies update from, `latest.json`, and the servers' `kuraa-server-<version>-linux-<arch>.tar.gz`
with their `.sig`. Below its notes, each release says which
file to download.

Its git is libgit2, built into it ([0281](../decisions/0281-libgit2-carried-by-the-app-and-the-server.md)):
the app brings no git program ([0288](../decisions/0288-the-desktop-app-brings-no-git-program.md)), and
is not built without libgit2. Where the computer has git installed, the app also uses it for what it does
better (serving a workspace to `git clone`, git's own housekeeping, your git sign-in), unless
Settings › Host turns that off. Its Node is nodejs.org's
([0280](../decisions/0280-a-smaller-code-update-and-a-steadier-shell.md)); pandoc and Typst are downloaded the first
time a document is rendered. Kuraa's licence and those of everything the app is built with are in it, in
`host/web/LICENSES.txt` ([0965](../decisions/0965-each-copy-carries-its-licences.md)).

Running R still needs Podman installed; everything else works without it, and Settings says
whether it is ready.

Signing and updates come from the environment, as `apps/tauri/scripts/build.mjs` says:

**macOS.** Build on a Mac. `KURAA_SIGN_IDENTITY` names the *Developer ID Application* certificate in
the keychain it is signed with (make one at developer.apple.com → Certificates; *Apple Development* and
*Apple Distribution* certificates sign only for this Mac and the App Store); without it, it is signed ad
hoc, and runs only on the Mac that built it. It is notarized when Apple's credentials are in the
environment, most simply a keychain profile:

```sh
xcrun notarytool store-credentials kuraa --apple-id <apple id> --team-id <team id>
KURAA_SIGN_IDENTITY="Developer ID Application: …" APPLE_KEYCHAIN_PROFILE=kuraa pnpm --filter @kuraa-writer/tauri build
```

**Windows.** An installer, x64 (it also runs on Arm under emulation), for the person installing it
alone (no administrator), unsigned: Windows SmartScreen warns before its first run. Signing is a
command Tauri runs on each file, given in `KURAA_WINDOWS_SIGN_COMMAND`. Installed over the Electron app
Kuraa was before 0.14, it uninstalls that first (`src-tauri/windows/hooks.nsh`).

**Linux.** x64 and Arm, three ways, each updating itself:

- **`.deb`** (Debian, Ubuntu, Mint, Pop!_OS, …) and **`.rpm`** (Fedora, RHEL and its rebuilds,
  openSUSE, …): installed with the system's own tool (`sudo apt install ./Kuraa-….deb`,
  `sudo dnf install ./Kuraa-….rpm`), with Kuraa in the app menu. An update asks for an
  administrator's password when you choose **Restart now**, not when Kuraa quits.
- **AppImage**, for anything else: `chmod +x` it and run it. Some distributions need FUSE
  (`libfuse2`) for AppImages; the packages do not.

It needs WebKitGTK 4.1 and glibc 2.35 or later (Ubuntu 22.04, Debian 12, Fedora 36 and later); not musl
(Alpine).

The app's icon is the placeholder in `apps/tauri/src-tauri/icons` (`pnpm --filter @kuraa-writer/tauri tauri
icon <a 1024×1024 png>` makes them all).

### Updates

The app updates itself ([decisions 0051](../decisions/0051-the-app-updates-itself.md),
[0127](../decisions/0127-a-tauri-shell.md)): it looks for a newer release a minute after starting and
every four hours (and from **Check for Updates…** in its menu, which stays open and shows the download's
progress, then offers **Restart Now**), downloads it in the background, and puts it in place when it
quits; the page offers **Restart now**. Both offer the release's notes, in the browser
([0143](../decisions/0143-an-updates-release-notes.md)). It also looks at once when a device of a
workspace runs a newer kuraa, as the two do not sync until this one is updated (**Devices** says "newer kuraa" or "older kuraa").

Each look asks GitHub, which sees the computer's address. **Look for updates automatically**, in Settings › This
computer, turns looking off ([0964](../decisions/0964-looking-for-updates-turned-off-and-the-source-linked.md)): the
app then looks only from **Check for Updates…**, which also has Kuraa's catalogue of components read, or when it
cannot start. The same switch stops the daily read of the catalogue, and the look at a component's repository as
the app starts and as Settings › Components opens (its **Check for updates** still asks). Where several people are signed in, the app looks
only if none of them turned it off.

Where it looks is set when it is built, with `KURAA_UPDATES`: `github:<owner>/<repo>` for GitHub
Releases (each release's `latest.json`), or an https URL of a folder holding `latest.json` and the
updates. Its `latest.json` says where the release's notes are: the GitHub release's page, or, for a
folder, the https URL in `KURAA_RELEASE_NOTES` when the manifests are made. It takes only updates
signed with the key whose public half is built in (`TAURI_UPDATER_PUBKEY`; `TAURI_SIGNING_PRIVATE_KEY` signs them). Without `KURAA_UPDATES`, the app
built does not update itself.

**Code-only updates** ([0145](../decisions/0145-code-only-updates.md)): a release whose changes are
all in the host and web client is taken as those alone, about 2 MB instead of the whole app (40 MB on a
Mac). Each release publishes, for each platform, its code (`update-<version>-<platform>.code.tar.br`), a
manifest of it (`.code.json`) signed with the same key (the signature in `latest.json`), and the fingerprint of the
shell it runs on: the Rust program with the signer built into it (so a release that changes what a key signs is a whole-app update: [1049](../decisions/1049-the-signer-is-the-shells.md)),
its pages, Node, git and the native addons (`scripts/shell-fingerprint.mjs`, built into the app). A copy
whose shell has that fingerprint downloads the code into `<data>/code/<version>` and runs it from the next
start, checking it again each time (its manifest's signature, and its files' sizes and times against those it kept as
it hashed them, hashing them again where one differs: [0624](../decisions/0624-the-device-apps-glue-said-once.md));
anything else (a change to the shell, a new Node) is the whole app.
Code that does not start (it stops, or does not answer within two minutes, or its hub has not started five minutes
after it was asked for) is marked bad: the app starts again with its own, and takes that release whole.

Copies of the Electron app (Kuraa before 0.14) no longer update: releases since
[0852](../decisions/0852-a-releases-files-named-one-way.md) carry none of the files electron-updater reads.
